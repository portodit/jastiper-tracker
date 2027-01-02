"""Deploy ringan: upload hanya dist api-server + frontend publik, lalu restart service.

Tidak menyentuh database, .env, atau nginx (itu bagian dari deploy_vps.py).

Pakai:
    python scripts/deploy_assets_only.py
"""
import os
import sys
import tarfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path.insert(0, HERE)

from vps_ssh import connect, run, put  # noqa: E402

APP_DIR = "/opt/jastiper"


def make_tarball():
    tar_path = os.path.join(REPO, "jastiper-assets.tar.gz")
    if os.path.exists(tar_path):
        os.remove(tar_path)
    items = [
        (os.path.join(REPO, "artifacts", "api-server", "dist"), "artifacts/api-server/dist"),
        (os.path.join(REPO, "artifacts", "jastiper-calendar", "dist", "public"), "artifacts/jastiper-calendar/dist/public"),
    ]
    for src, _ in items:
        if not os.path.isdir(src):
            raise SystemExit(f"tidak ada: {src} (jalankan build dulu)")
    with tarfile.open(tar_path, "w:gz") as tar:
        for src, arc in items:
            tar.add(src, arcname=arc)
    return tar_path


tar_path = make_tarball()
print("tarball:", tar_path)

client = connect()
try:
    code, out, err = run(client, "df -h / | tail -1", check=False, echo=False)
    print(out.strip())
    put(client, tar_path, f"{APP_DIR}/jastiper-assets.tar.gz")
    run(client, f"sudo tar -xzf {APP_DIR}/jastiper-assets.tar.gz -C {APP_DIR}")
    run(client, f"rm -f {APP_DIR}/jastiper-assets.tar.gz")
    run(client, "sudo systemctl restart jastiper-api", check=False)
    run(client, "systemctl is-active jastiper-api", check=False)
    run(client, "sudo systemctl --no-pager status jastiper-api | head -12", check=False)
finally:
    client.close()
print("deploy selesai")
