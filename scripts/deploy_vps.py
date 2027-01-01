"""Deploy Jastiper Tracker ke VPS via paramiko (SSH).

Yang di-deploy:
  /opt/jastiper/artifacts/api-server/dist               -> bundle server (standalone)
  /opt/jastiper/artifacts/jastiper-calendar/dist/public -> frontend
  /opt/jastiper/uploads/                                 -> file unggahan

Sekalian menyiapkan PostgreSQL, systemd service, dan nginx (kalau belum ada).
Mendukung RHEL/ALMA (dnf) dan Debian/Ubuntu (apt).

Pakai:
    python scripts/deploy_vps.py --build          # upload + setup di VPS
    python scripts/deploy_vps.py --build --no-db  # tanpa migrasi data
"""

import argparse
import os
import secrets
import sys
import tarfile
import time

import paramiko

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path.insert(0, HERE)

from vps_ssh import creds, load_key  # noqa: E402

APP_DIR = "/opt/jastiper"
API_DIR = f"{APP_DIR}/artifacts/api-server"
UPLOAD_DIR = f"{APP_DIR}/uploads"
DB_NAME = "jastiper_db"
DB_USER = "jastiper"
DB_PORT = 5432
APP_PORT = 3000
DOMAIN = "jastiptracker.my.id"


# Perintah yang tetap dijalankan saat pratinjau (hanya membaca, tidak mengubah)
READONLY_COMMANDS = {
    "whoami",
    "command -v node",
    "command -v node >/dev/null 2>&1 && node --version || true",
    "command -v psql >/dev/null 2>&1 && echo yes || true",
    "command -v nginx >/dev/null 2>&1 && echo yes || true",
    "command -v dnf || command -v yum || command -v apt-get || true",
    "id nginx >/dev/null 2>&1 && echo nginx || echo www-data",
    "whoami; uname -a; cat /etc/os-release | head -2; df -h / | tail -1",
}


def is_readonly(cmd):
    """Hanya perintah baca-pure yang boleh jalan saat pratinjau."""
    return cmd.strip() in READONLY_COMMANDS


class Remote:
    def __init__(self, dry_run=False):
        self.dry_run = dry_run
        self.secrets = []
        self.user = creds().get("user", "")
        c = creds()
        self.host = c.get("host", "")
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
        _, out = self.run("whoami", check=False, quiet=True)
        self.user = out.strip()

    def run(self, cmd, check=True, quiet=False, timeout=900):
        shown = cmd
        for secret in getattr(self, "secrets", []):
            if secret:
                shown = shown.replace(secret, "***")
        print(f"\n$ {shown}")
        if self.dry_run and not is_readonly(cmd):
            print("   (dry-run: dilewati)")
            return 0, ""
        stdin, stdout, stderr = self.client.exec_command(cmd, timeout=timeout)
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

    def run_sql(self, sql, cmd="sudo runuser -u postgres -- psql"):
        """Jalankan SQL lewat stdin supaya password tidak muncul di command line."""
        print(f"\n$ {cmd}   (SQL dikirim via stdin, nilainya tidak ditampilkan)")
        if self.dry_run:
            return ""
        stdin, stdout, stderr = self.client.exec_command(cmd, timeout=120)
        stdin.write(sql)
        stdin.channel.shutdown_write()
        out = stdout.read().decode("utf-8", "replace")
        err = stderr.read().decode("utf-8", "replace")
        code = stdout.channel.recv_exit_status()
        if out.strip():
            print(out.rstrip())
        if err.strip():
            print(err.rstrip(), file=sys.stderr)
        if code != 0:
            raise SystemExit(f"SQL GAGAL ({code})")
        return out

    def put(self, local, remote):
        print(f"  upload {os.path.basename(local)} -> {remote}")
        if self.dry_run:
            return
        sftp = self.client.open_sftp()
        sftp.put(local, remote)
        sftp.close()

    def put_text(self, text, remote):
        print(f"  tulis file {remote}")
        if self.dry_run:
            return
        sftp = self.client.open_sftp()
        with sftp.open(remote, "w") as f:
            f.write(text)
        sftp.close()

    def close(self):
        if getattr(self, "client", None):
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


def pkg_manager(r):
    _, out = r.run("command -v dnf || command -v yum || command -v apt-get || true", check=False, quiet=True)
    if "/dnf" in out:
        return "dnf"
    if "/yum" in out:
        return "yum"
    return "apt"


def pkg_install(r, packages):
    pm = pkg_manager(r)
    if pm == "apt":
        r.run("sudo apt-get update -y")
        r.run(f"sudo apt-get install -y {' '.join(packages)}")
    else:
        r.run(f"sudo {pm} install -y {' '.join(packages)}")


def ensure_node(r):
    _, out = r.run("command -v node >/dev/null 2>&1 && node --version || true", check=False, quiet=True)
    ver = out.strip()
    if ver.startswith("v") and int(ver[1:].split(".")[0]) >= 18:
        print(f"  node sudah ada: {ver}")
        return
    pm = pkg_manager(r)
    if pm == "apt":
        r.run("curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash -")
        r.run("sudo apt-get install -y nodejs")
    else:
        r.run(f"sudo {pm} install -y nodejs")
        _, out = r.run("node --version || true", check=False, quiet=True)
        if not out.strip().startswith("v") or int(out.strip()[1:].split(".")[0]) < 18:
            r.run("curl -fsSL https://rpm.nodesource.com/setup_22.x | sudo bash -")
            r.run(f"sudo {pm} install -y nodejs")
    r.run("node --version")


def ensure_postgres(r):
    _, out = r.run("command -v psql >/dev/null 2>&1 && echo yes || true", check=False, quiet=True)
    if "yes" not in out:
        pm = pkg_manager(r)
        if pm == "apt":
            pkg_install(r, ["postgresql", "postgresql-client"])
        else:
            pkg_install(r, ["postgresql-server", "postgresql-contrib"])
    # Inisialisasi cluster (RHEL butuh initdb eksplisit, Debian sudah jadi saat install)
    r.run(
        "command -v postgresql-setup >/dev/null 2>&1 && "
        "(ls /var/lib/pgsql/data/PG_VERSION >/dev/null 2>&1 || sudo postgresql-setup --initdb) || true",
        check=False,
    )
    r.run("sudo systemctl enable --now postgresql", check=False)
    r.run("sudo systemctl is-active postgresql", check=False)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--build", action="store_true", help="upload + setup produksi")
    ap.add_argument("--no-db", action="store_true", help="lewati pasang schema & data database")
    ap.add_argument("--no-data", action="store_true", help="pasang schema saja, tanpa data")
    ap.add_argument("--skip-upload", action="store_true", help="hanya jalankan setup VPS")
    ap.add_argument("--dry-run", action="store_true", help="tampilkan saja perintah yang akan dijalankan")
    args = ap.parse_args()

    r = Remote(dry_run=args.dry_run)
    try:
        print("=== info VPS ===")
        r.run("whoami; uname -a; cat /etc/os-release | head -2; df -h / | tail -1")

        if args.build and not args.skip_upload:
            print("\n=== upload ===")
            tar_path = make_tarball()
            r.run(f"sudo mkdir -p {APP_DIR} {UPLOAD_DIR}/documents {UPLOAD_DIR}/invoices {APP_DIR}/private/fapiao")
            r.run(f"sudo chown -R {r.user}:{r.user} {APP_DIR}")
            r.put(tar_path, f"{APP_DIR}/jastiper-deploy.tar.gz")
            r.run(f"sudo tar -xzf {APP_DIR}/jastiper-deploy.tar.gz -C {APP_DIR}")
            r.run(f"sudo chown -R {r.user}:{r.user} {APP_DIR} && rm -f {APP_DIR}/jastiper-deploy.tar.gz")

        print("\n=== node ===")
        ensure_node(r)

        print("\n=== postgresql ===")
        ensure_postgres(r)

        # Password DB disimpan di VPS supaya deploy ulang memakai password yang
        # sama (kalau diganti, .env jadi tidak sinkron dengan role di postgres).
        pw_file = f"{APP_DIR}/.db-password"
        _, saved_pw = r.run(f"cat {pw_file} 2>/dev/null || true", check=False, quiet=True)
        db_password = saved_pw.strip() or secrets.token_urlsafe(16)
        r.secrets = [db_password]
        print("\n=== database ===")
        role_exists = r.run(
            "sudo runuser -u postgres -- psql -tAc \"SELECT rolname FROM pg_roles WHERE rolname='%s'\"" % DB_USER,
            check=False,
            quiet=True,
        )[1].strip()
        if role_exists != DB_USER:
            # Password lewat stdin, bukan argumen psql (tidak muncul di log/command line)
            r.run_sql(f"CREATE ROLE {DB_USER} LOGIN PASSWORD '{db_password}';\n")
        # Selalu samakan password role dengan nilai yang dipakai .env. Kalau tidak,
        # role dan .env bisa berbeda diam-diam (login jadi 500 "password authentication failed").
        r.run_sql(f"ALTER ROLE {DB_USER} WITH PASSWORD '{db_password}';\n")
        if not saved_pw.strip():
            r.put_text(db_password + "\n", pw_file)
            r.run(f"sudo chmod 600 {pw_file}")
        # pg_hba bawaan AlmaLinux memakai "ident" untuk 127.0.0.1, sedangkan aplikasi
        # koneksi pakai password -> butuh aturan scram untuk role aplikasi.
        r.run(
            "sudo grep -q 'host %s %s 127.0.0.1/32 scram-sha-256' /var/lib/pgsql/data/pg_hba.conf || "
            "sudo sed -i '1i host %s %s 127.0.0.1/32 scram-sha-256\\n"
            "host %s %s ::1/128 scram-sha-256' /var/lib/pgsql/data/pg_hba.conf" % ((DB_NAME, DB_USER) * 3),
            check=False,
        )
        r.run("sudo runuser -u postgres -- psql -tAc 'select pg_reload_conf()'", check=False)
        db_exists = r.run(
            "sudo runuser -u postgres -- psql -tAc \"SELECT datname FROM pg_database WHERE datname='%s'\"" % DB_NAME,
            check=False,
            quiet=True,
        )[1].strip()
        if db_exists != DB_NAME:
            r.run(f"sudo runuser -u postgres -- psql -c \"CREATE DATABASE {DB_NAME} OWNER {DB_USER};\"")

        if not args.no_db:
            # Schema (tanpa data pelanggan) selalu dipasang supaya tabel siap.
            schema_dump = os.path.join(os.path.expanduser("~"), "jastiper_db_schema.dump")
            if os.path.exists(schema_dump):
                print("\n=== pasang schema ===")
                r.put(schema_dump, f"{APP_DIR}/jastiper_db_schema.dump")
                r.run(f"sudo chmod 644 {APP_DIR}/jastiper_db_schema.dump")
                r.run(
                    "sudo runuser -u postgres -- pg_restore -d %s --no-owner --no-privileges %s/jastiper_db_schema.dump"
                    % (DB_NAME, APP_DIR),
                    check=False,
                )
            dump = os.path.join(os.path.expanduser("~"), "jastiper_db.dump")
            if not os.path.exists(dump):
                dump = os.path.join(REPO, "jastiper_db.dump")
            if os.path.exists(dump) and not args.no_data:
                print("\n=== restore data ===")
                r.put(dump, f"{APP_DIR}/jastiper_db.dump")
                r.run(f"sudo chmod 644 {APP_DIR}/jastiper_db.dump")
                r.run(
                    "sudo runuser -u postgres -- pg_restore -d %s --no-owner --no-privileges %s/jastiper_db.dump"
                    % (DB_NAME, APP_DIR),
                    check=False,
                )
            elif os.path.exists(dump):
                print("  (data tidak dimigrasi: --no-data)")
            else:
                print("  (dump data tidak ada, data tidak dimigrasi)")

        # pg_restore --no-privileges membuat tabel milik postgres tanpa hak untuk role
        # aplikasi -> query di aplikasi gagal "permission denied for table ...".
        print("\n=== grant hak akses database ===")
        r.run_sql(
            f"GRANT USAGE, CREATE ON SCHEMA public TO {DB_USER};\n"
            f"GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {DB_USER};\n"
            f"GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO {DB_USER};\n"
            f"ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {DB_USER};\n"
            f"ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO {DB_USER};\n",
            cmd=f"sudo runuser -u postgres -- psql -d {DB_NAME}",
        )

        print("\n=== .env + service ===")
        # SESSION_SECRET yang sudah dipakai dipertahankan, kalau tidak setiap
        # deploy semua user logout karena token lama tidak lagi valid.
        _, existing_env = r.run(
            f"grep -E '^(SESSION_SECRET|OPENROUTER_API_KEY)=' {API_DIR}/.env 2>/dev/null || true",
            check=False,
            quiet=True,
        )
        existing_secret = ""
        existing_openrouter = ""
        for line in existing_env.splitlines():
            if line.startswith("SESSION_SECRET="):
                existing_secret = line.split("=", 1)[1].strip()
            elif line.startswith("OPENROUTER_API_KEY="):
                existing_openrouter = line.split("=", 1)[1].strip()
        session_secret = existing_secret or secrets.token_hex(32)
        print("  SESSION_SECRET: dipakai ulang" if existing_secret else "  SESSION_SECRET: dibuat baru")
        # Kunci OpenRouter dibutuhkan fitur AI (parse order + asisten beranda).
        # Kalau di VPS sudah ada, dipakai ulang; kalau tidak, ambil dari env CI.
        openrouter_key = existing_openrouter or os.environ.get("OPENROUTER_API_KEY", "").strip()
        if openrouter_key:
            print("  OPENROUTER_API_KEY: tersedia")
        else:
            print("  OPENROUTER_API_KEY: BELUM ADA (fitur AI nonaktif di produksi)")
        env_text = (
            f"DATABASE_URL=postgresql://{DB_USER}:{db_password}@127.0.0.1:{DB_PORT}/{DB_NAME}\n"
            f"PORT={APP_PORT}\n"
            "HOST=127.0.0.1\n"
            "NODE_ENV=production\n"
            f"SESSION_SECRET={session_secret}\n"
        )
        if openrouter_key:
            env_text += f"OPENROUTER_API_KEY={openrouter_key}\n"
        r.put_text(env_text, f"{API_DIR}/.env")
        r.run(f"sudo chmod 600 {API_DIR}/.env")
        r.run(f"sudo chown -R {r.user}:{r.user} {APP_DIR}")

        _, node_path = r.run("command -v node", check=False, quiet=True)
        node_bin = node_path.strip() or "/usr/bin/node"
        unit = f"""[Unit]
Description=Jastiper Tracker API
After=network.target postgresql.service

[Service]
Type=simple
User={r.user}
WorkingDirectory={API_DIR}
ExecStart={node_bin} dist/index.mjs
Restart=always
RestartSec=5
Environment=NODE_ENV=production
StandardOutput=append:/var/log/jastiper-api.log
StandardError=append:/var/log/jastiper-api.err.log

[Install]
WantedBy=multi-user.target
"""
        r.run("sudo touch /var/log/jastiper-api.log /var/log/jastiper-api.err.log")
        r.run(f"sudo chown {r.user}:{r.user} /var/log/jastiper-api.log /var/log/jastiper-api.err.log")
        r.put_text(unit, "/tmp/jastiper-api.service")
        r.run("sudo cp /tmp/jastiper-api.service /etc/systemd/system/jastiper-api.service")
        r.run("sudo systemctl daemon-reload")
        r.run("sudo systemctl enable jastiper-api")
        r.run("sudo systemctl restart jastiper-api")
        time.sleep(5)
        r.run("systemctl is-active jastiper-api", check=False)
        r.run("systemctl --no-pager status jastiper-api | head -12", check=False)
        r.run(f"curl -s http://127.0.0.1:{APP_PORT}/api/healthz || tail -20 /var/log/jastiper-api.err.log", check=False)

        print("\n=== nginx ===")
        _, out = r.run("command -v nginx >/dev/null 2>&1 && echo yes || true", check=False, quiet=True)
        if "yes" not in out:
            pkg_install(r, ["nginx"])
        _, out = r.run("id nginx >/dev/null 2>&1 && echo nginx || echo www-data", check=False, quiet=True)
        nginx_user = out.strip() or "nginx"
        # SELinux: nginx boleh proxy ke port non-standar
        r.run("command -v setsebool >/dev/null 2>&1 && sudo setsebool -P httpd_can_network_connect 1 || true", check=False)
        # Sertifikat Let's Encrypt (dipakai acme.sh, auto-renew) supaya https:// dipercaya browser.
        # Kalau file cert belum ada, pakai self-signed sebagai cadangan.
        r.run("sudo mkdir -p /etc/nginx/ssl", check=False)
        r.run(
            "sudo test -f /etc/nginx/ssl/jastiper.crt || sudo openssl req -x509 -nodes -newkey rsa:2048 "
            "-days 825 -keyout /etc/nginx/ssl/jastiper.key -out /etc/nginx/ssl/jastiper.crt "
            f"-subj '/CN={r.host}/O=Jastiper Tracker' -addext 'subjectAltName=IP:{r.host},DNS:localhost'",
            check=False,
        )
        r.run("sudo chmod 600 /etc/nginx/ssl/jastiper.key; sudo chmod 644 /etc/nginx/ssl/jastiper.crt", check=False)
        # acme.sh (user tracker) harus bisa menulis cert & token challenge
        r.run("sudo chown -R {0}:{0} /etc/nginx/ssl".format(r.user), check=False)
        r.run("sudo mkdir -p /usr/share/nginx/html/.well-known/acme-challenge", check=False)
        r.run("sudo chown -R {0}:{0} /usr/share/nginx/html/.well-known".format(r.user), check=False)
        proxy_location = f"""        location / {{
            proxy_pass http://127.0.0.1:{APP_PORT};
            proxy_http_version 1.1;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }}"""
        acme_location = """        location /.well-known/acme-challenge/ {
            root /usr/share/nginx/html;
            default_type "text/plain";
        }"""
        nginx_conf = f"""user {nginx_user};
worker_processes auto;
error_log /var/log/nginx/error.log;
pid /run/nginx.pid;
events {{ worker_connections 1024; }}
http {{
    include /etc/nginx/mime.types;
    default_type application/octet-stream;
    sendfile on;
    keepalive_timeout 65;
    client_max_body_size 50M;

    server {{
        listen 80 default_server;
        listen [::]:80 default_server;
        server_name {DOMAIN} www.{DOMAIN} _;

{acme_location}

{proxy_location}
    }}

    server {{
        listen 443 ssl;
        listen [::]:443 ssl;
        server_name {DOMAIN} www.{DOMAIN} _;

        ssl_certificate     /etc/nginx/ssl/jastiper.crt;
        ssl_certificate_key /etc/nginx/ssl/jastiper.key;
        ssl_protocols TLSv1.2 TLSv1.3;
        ssl_session_cache shared:SSL:10m;
        ssl_session_timeout 1d;

{acme_location}

{proxy_location}
    }}
}}
"""
        r.run("sudo cp /etc/nginx/nginx.conf /etc/nginx/nginx.conf.bak 2>/dev/null || true")
        r.put_text(nginx_conf, "/tmp/jastiper-nginx.conf")
        r.run("sudo cp /tmp/jastiper-nginx.conf /etc/nginx/nginx.conf")
        r.run("sudo nginx -t")
        r.run("sudo systemctl enable nginx && sudo systemctl restart nginx")
        r.run(f"curl -s -o /dev/null -w 'nginx http://localhost -> %{{http_code}}\\n' http://127.0.0.1/", check=False)

        # Auto-renew sertifikat: acme.sh harus tetap terjadwal dan path cert nginx tetap terdaftar
        _, out = r.run("test -x ~/.acme.sh/acme.sh && echo yes || true", check=False, quiet=True)
        if "yes" in out:
            print("\n=== auto-renew sertifikat ===")
            r.run("~/.acme.sh/acme.sh --install-cronjob >/dev/null 2>&1 || true", check=False)
            r.run(
                "~/.acme.sh/acme.sh --install-cert -d %s --ecc --key-file /etc/nginx/ssl/jastiper.key "
                "--fullchain-file /etc/nginx/ssl/jastiper.crt --reloadcmd 'sudo systemctl reload nginx' || true" % DOMAIN,
                check=False,
            )

        print("\n=== selesai ===")
        r.run(f"curl -s http://127.0.0.1:{APP_PORT}/api/healthz; echo", check=False)
        r.run(f"curl -s -o /dev/null -w 'public http -> %{{http_code}}\\n' http://127.0.0.1/", check=False)
    finally:
        r.close()


if __name__ == "__main__":
    main()
