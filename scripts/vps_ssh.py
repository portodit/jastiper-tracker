"""Helper SSH (paramiko) untuk VPS Jastiper Tracker.

Kredensial dibaca dari scripts/.vps-credentials.json (tidak masuk git).

Pakai:
    python scripts/vps_ssh.py exec "uname -a"
    python scripts/vps_ssh.py put ./local/file /remote/path
    python scripts/vps_ssh.py get /remote/path ./local/file
    python scripts/vps_ssh.py upload-tree ./build-dist /opt/app --exclude node_modules
"""

import json
import os
import posixpath
import sys
import tempfile

import paramiko

HERE = os.path.dirname(os.path.abspath(__file__))
CRED_FILE = os.path.join(HERE, ".vps-credentials.json")
TIMEOUT = 30


def creds():
    """Kredensial dari env (CI) lebih dulu, lalu file .vps-credentials.json."""
    data = {}
    if os.path.exists(CRED_FILE):
        with open(CRED_FILE, encoding="utf-8") as f:
            data = json.load(f)
    for env_key, field in {
        "VPS_HOST": "host",
        "VPS_USER": "user",
        "VPS_PASSWORD": "password",
        "VPS_SSH_KEY": "private_key",
    }.items():
        value = os.environ.get(env_key)
        if value:
            data[field] = value
    if not data.get("host") or not data.get("user"):
        raise SystemExit("kredensial VPS tidak lengkap (butuh host + user)")
    return data


def load_key(text):
    """Simpan private key ke file sementara lalu baca sebagai paramiko key."""
    path = os.path.join(tempfile.gettempdir(), "vps_deploy_key")
    with open(path, "w", encoding="utf-8") as f:
        f.write(text if text.endswith("\n") else text + "\n")
    os.chmod(path, 0o600)
    last = None
    for cls in (paramiko.Ed25519Key, paramiko.ECDSAKey, paramiko.RSAKey):
        try:
            return cls.from_private_key_file(path)
        except Exception as err:  # coba format berikutnya
            last = err
    raise SystemExit(f"private key tidak bisa dibaca: {last}")


def connect():
    c = creds()
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    kwargs = dict(
        hostname=c["host"],
        username=c["user"],
        timeout=TIMEOUT,
        banner_timeout=TIMEOUT,
        auth_timeout=TIMEOUT,
        look_for_keys=False,
        allow_agent=False,
    )
    if c.get("private_key"):
        kwargs["pkey"] = load_key(c["private_key"])
    else:
        kwargs["password"] = c.get("password")
    client.connect(**kwargs)
    return client


def run(client, cmd, check=True, echo=True):
    stdin, stdout, stderr = client.exec_command(cmd, get_pty=True)
    out = stdout.read().decode("utf-8", "replace")
    err = stderr.read().decode("utf-8", "replace")
    code = stdout.channel.recv_exit_status()
    if echo:
        if out:
            print(out, end="")
        if err:
            print(err, end="", file=sys.stderr)
    if check and code != 0:
        raise SystemExit(f"COMMAND GAGAL ({code}): {cmd}")
    return code, out, err


def put(client, local, remote):
    sftp = client.open_sftp()
    parent = posixpath.dirname(remote)
    if parent:
        try:
            sftp.stat(parent)
        except FileNotFoundError:
            run(client, f"mkdir -p {parent}")
    sftp.put(local, remote)
    sftp.close()
    print(f"upload {local} -> {remote}")


def put_dir(client, local, remote, exclude=()):
    sftp = client.open_sftp()
    count = 0
    for root, dirs, files in os.walk(local):
        dirs[:] = [d for d in dirs if d not in exclude]
        rel = os.path.relpath(root, local).replace("\\", "/")
        target = remote if rel == "." else posixpath.join(remote, rel)
        try:
            sftp.stat(target)
        except FileNotFoundError:
            sftp.mkdir(target)
        for f in files:
            sftp.put(os.path.join(root, f), posixpath.join(target, f))
            count += 1
    sftp.close()
    print(f"upload {count} file -> {remote}")


def get(client, remote, local):
    sftp = client.open_sftp()
    sftp.get(remote, local)
    sftp.close()
    print(f"download {remote} -> {local}")


def probe(client, users):
    """Cek username mana yang bisa login (tanpa menebak password)."""
    for user in users:
        t = paramiko.Transport((creds()["host"], 22))
        t.banner_timeout = 20
        t.start_client(timeout=20)
        try:
            t.auth_none(user)
            print(f"{user}: auth-none diterima (tanpa password)")
        except paramiko.BadAuthenticationType as e:
            print(f"{user}: metode yang diizinkan -> {e.allowed_types}")
        except Exception as e:
            print(f"{user}: {type(e).__name__}: {e}")
        finally:
            t.close()


def try_login(users):
    """Coba login password untuk tiap kandidat user (password dari file kredensial)."""
    c = creds()
    for user in users:
        t = paramiko.Transport((c["host"], 22))
        t.banner_timeout = 20
        t.start_client(timeout=20)
        try:
            t.auth_password(user, c["password"])
            print(f"{user}: LOGIN BERHASIL")
            t.close()
            return user
        except Exception as e:
            print(f"{user}: gagal ({type(e).__name__})")
        finally:
            t.close()
    return None


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    action = sys.argv[1]
    if action == "probe":
        users = sys.argv[2].split(",") if len(sys.argv) > 2 else creds().get("users", [])
        probe(None, users)
        return
    if action == "try-login":
        users = sys.argv[2].split(",") if len(sys.argv) > 2 else creds().get("users", [])
        ok = try_login(users)
        if ok:
            cfg = creds()
            cfg["user"] = ok
            with open(CRED_FILE, "w", encoding="utf-8") as f:
                json.dump(cfg, f, indent=2)
            print(f"kredensial ditulis: user={ok}")
        else:
            raise SystemExit("tidak ada user yang bisa login")
        return
    client = connect()
    try:
        if action == "exec":
            cmd = sys.argv[2] if len(sys.argv) > 2 else "uname -a"
            run(client, cmd)
        elif action == "put":
            put(client, sys.argv[2], sys.argv[3])
        elif action == "get":
            get(client, sys.argv[2], sys.argv[3])
        elif action == "upload-tree":
            exclude = tuple(sys.argv[4].split(",")) if len(sys.argv) > 4 else ()
            put_dir(client, sys.argv[2], sys.argv[3], exclude)
        else:
            raise SystemExit(f"aksi tidak dikenal: {action}")
    finally:
        client.close()


if __name__ == "__main__":
    main()
