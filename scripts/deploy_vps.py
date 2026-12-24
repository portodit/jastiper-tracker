"""Deploy Jastiper Tracker ke VPS via paramiko (SSH).

Yang di-deploy:
  /opt/jastiper/artifacts/api-server/dist          -> bundle server (standalone)
  /opt/jastiper/artifacts/jastiper-calendar/dist/public  -> frontend
  /opt/jastiper/uploads/                            -> file unggahan
  /opt/jastiper/artifacts/api-server/.env           -> konfigurasi produksi

Sekalian menyiapkan PostgreSQL, systemd service, dan nginx (kalau belum ada).

Pakai:
    python scripts/deploy_vps.py --build          # upload + setup di VPS
    python scripts/deploy_vps.py --build --no-db  # tanpa migrasi data
"""

import argparse
import os
import posixpath
import secrets
import shutil
import sys
import tarfile
import time

import paramiko

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path.insert(0, HERE)

from vps_ssh import creds, load_key  # noqa: E402

APP_DIR = "/opt/jastiper"
API_DIR = f"{APP_DIR}/artifacts/api-server"
WEB_DIR = f"{APP_DIR}/artifacts/jastiper-calendar"
UPLOAD_DIR = f"{APP_DIR}/uploads"
DB_NAME = "jastiper_db"
DB_USER = "jastiper"
DB_PORT = 5432
APP_PORT = 3000


class Remote:
    def __init__(self):
        c = creds()
        self.client = paramiko.SSHClient()
        self.client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        kwargs = dict(
            hostname=c["host"],
            username=c["user"],
            timeout=30,
            banner_timeout=30,
            auth_timeout=30,
            look_for_keys=False,
            allow_agent=False,
        )
        if c.get("private_key"):
            kwargs["pkey"] = load_key(c["private_key"])
        else:
            kwargs["password"] = c.get("password")
        self.client.connect(**kwargs)

    def run(self, cmd, check=True, quiet=False, timeout=600):
        print(f"\n$ {cmd}")
        stdin, stdout, stderr = self.exec(cmd, timeout)
        out = stdout.read().decode("utf-8", "replace")
        err = stderr.read().decode("utf-8", "replace")
        code = stdout.channel.recv_exit_status()
        if out.strip() and not quiet:
            print(out.rstrip())
        if err.strip() and not quiet:
            print(err.rstrip(), file=sys.stderr)
        if check and code != 0:
            raise SystemExit(f"PERINTAH GAGAL ({code}): {cmd}")
        return code, out

    def exec(self, cmd, timeout=600):
        return self.client.exec_command(cmd, get_pty=False, timeout=timeout)

    def put(self, local, remote):
        print(f"  upload {os.path.basename(local)} -> {remote}")
        sftp = self.client.open_sftp()
        sftp.put(local, remote)
        sftp.close()

    def put_text(self, text, remote):
        sftp = self.client.open_sftp()
        with sftp.open(remote, "w") as f:
            f.write(text)
        sftp.close()

    def close(self):
        self.client.close()


def make_tarball():
    """Kumpulkan dist api-server + frontend publik jadi satu tar.gz."""
    tar_path = os.path.join(REPO, "jastiper-deploy.tar.gz")
    if os.path.exists(tar_path):
        os.remove(tar_path)
    items = [
        (os.path.join(REPO, "artifacts", "api-server", "dist"), "artifacts/api-server/dist"),
        (os.path.join(REPO, "artifacts", "jastiper-calendar", "dist", "public"), "artifacts/jastiper-calendar/dist/public"),
    ]
    with tarfile.open(tar_path, "w:gz") as tar:
        for src, arc in items:
            if not os.path.isdir(src):
                raise SystemExit(f"tidak ada: {src} (jalankan build dulu)")
            tar.add(src, arcname=arc)
    return tar_path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--build", action="store_true", help="upload + setup produksi")
    ap.add_argument("--no-db", action="store_true", help="lewati restore data database")
    ap.add_argument("--skip-upload", action="store_true", help="hanya jalankan setup VPS")
    args = ap.parse_args()

    r = Remote()
    try:
        print("=== info VPS ===")
        r.run("whoami; uname -a; cat /etc/os-release | head -2; df -h / | tail -1")
        r.run("command -v node && node --version || echo 'node: belum ada'")
        r.run("command -v psql && psql --version || echo 'psql: belum ada'")
        r.run("command -v nginx && nginx -v 2>&1 || echo 'nginx: belum ada'")

        if args.build and not args.skip_upload:
            print("\n=== upload ===")
            tar_path = make_tarball()
            r.run(f"mkdir -p {APP_DIR} {UPLOAD_DIR}/documents {UPLOAD_DIR}/invoices")
            r.put(tar_path, f"{APP_DIR}/jastiper-deploy.tar.gz")
            r.run(f"tar -xzf {APP_DIR}/jastiper-deploy.tar.gz -C {APP_DIR} && rm {APP_DIR}/jastiper-deploy.tar.gz")

        print("\n=== node ===")
        _, out = r.run("command -v node && node --version || true", check=False)
        if "node" not in out or int(out.split("v")[-1].split(".")[0]) < 18:
            r.run("curl -fsSL https://deb.nodesource.com/setup_22.x | bash -", timeout=600)
            r.run("apt-get install -y nodejs", timeout=900)
        r.run("node --version")

        print("\n=== postgresql ===")
        _, out = r.run("command -v psql || true", check=False)
        if not out.strip():
            r.run("apt-get update -y", timeout=900)
            r.run("apt-get install -y postgresql postgresql-client", timeout=1200)
        r.run("systemctl enable --now postgresql || service postgresql start")
        r.run("systemctl is-active postgresql || true", check=False)

        db_password = secrets.token_urlsafe(16)
        print("\n=== database ===")
        r.run(
            "runuser -u postgres -- psql -tAc \"SELECT 1 FROM pg_roles WHERE rolname='%s'\"" % DB_USER,
            check=False,
            quiet=True,
        )
        role_exists = "jastiper" in r.run(
            "runuser -u postgres -- psql -tAc \"SELECT rolname FROM pg_roles WHERE rolname='%s'\"" % DB_USER,
            check=False,
            quiet=True,
        )[1]
        if role_exists.strip() != DB_USER:
            r.run(
                "runuser -u postgres -- psql -c \"CREATE ROLE %s LOGIN PASSWORD '%s';\"" % (DB_USER, db_password),
            )
        db_exists = r.run(
            "runuser -u postgres -- psql -tAc \"SELECT datname FROM pg_database WHERE datname='%s'\"" % DB_NAME,
            check=False,
            quiet=True,
        )[1].strip()
        if db_exists != DB_NAME:
            r.run(f"runuser -u postgres -- psql -c \"CREATE DATABASE {DB_NAME} OWNER {DB_USER};\"")

        if not args.no_db:
            dump = os.path.join(os.path.expanduser("~"), "jastiper_db.dump")
            if not os.path.exists(dump):
                dump = os.path.join(REPO, "jastiper_db.dump")
            if os.path.exists(dump):
                print("\n=== restore data ===")
                r.put(dump, f"{APP_DIR}/jastiper_db.dump")
                r.run(f"chmod 644 {APP_DIR}/jastiper_db.dump")
                r.run(
                    "runuser -u postgres -- pg_restore -d %s --no-owner --no-privileges %s/jastiper_db.dump"
                    % (DB_NAME, APP_DIR),
                    check=False,
                )
            else:
                print("  (dump tidak ada, data tidak dimigrasi)")

        print("\n=== .env + service ===")
        session_secret = secrets.token_hex(32)
        env_text = (
            f"DATABASE_URL=postgresql://{DB_USER}:{db_password}@127.0.0.1:{DB_PORT}/{DB_NAME}\n"
            f"PORT={APP_PORT}\n"
            "NODE_ENV=production\n"
            f"SESSION_SECRET={session_secret}\n"
        )
        r.put_text(env_text, f"{API_DIR}/.env")
        r.run(f"chmod 600 {API_DIR}/.env")

        unit = f"""[Unit]
Description=Jastiper Tracker API
After=network.target postgresql.service

[Service]
Type=simple
WorkingDirectory={API_DIR}
ExecStart=/usr/bin/node dist/index.mjs
Restart=always
RestartSec=5
Environment=NODE_ENV=production
StandardOutput=append:/var/log/jastiper-api.log
StandardError=append:/var/log/jastiper-api.err.log

[Install]
WantedBy=multi-user.target
"""
        r.put_text(unit, "/etc/systemd/system/jastiper-api.service")
        r.run("systemctl daemon-reload")
        r.run("systemctl enable jastiper-api")
        r.run("systemctl restart jastiper-api")
        time.sleep(4)
        r.run("systemctl is-active jastiper-api; systemctl --no-pager status jastiper-api | head -12", check=False)
        r.run(f"curl -s http://127.0.0.1:{APP_PORT}/api/healthz || tail -20 /var/log/jastiper-api.err.log", check=False)

        print("\n=== nginx ===")
        _, out = r.run("command -v nginx || true", check=False)
        if not out.strip():
            r.run("apt-get install -y nginx", timeout=900)
        nginx_conf = f"""server {{
    listen 80;
    listen [::]:80;
    server_name _;

    client_max_body_size 50M;

    location / {{
        proxy_pass http://127.0.0.1:{APP_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }}
}}
"""
        r.put_text(nginx_conf, "/etc/nginx/conf.d/jastiper.conf")
        r.run("nginx -t")
        r.run("systemctl enable nginx && systemctl restart nginx")
        r.run(f"curl -s -o /dev/null -w 'nginx http://localhost -> %{{http_code}}\\n' http://127.0.0.1/", check=False)

        print("\n=== selesai ===")
        r.run(f"curl -s http://127.0.0.1:{APP_PORT}/api/healthz; echo", check=False)
    finally:
        r.close()


if __name__ == "__main__":
    main()
