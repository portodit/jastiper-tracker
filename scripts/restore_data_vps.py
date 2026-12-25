"""Pindahkan data jastiper_db dari laptop ke VPS lalu restore ke database produksi.

Sekali jalan, database produksi berisi data yang sama dengan lokal:
jastiper, batch, biaya, penjualan, invoice, dan akun admin + officer.

Pakai:
    python scripts/restore_data_vps.py
"""

import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from vps_ssh import connect  # noqa: E402

DUMP = os.path.join(os.path.expanduser("~"), "jastiper_db.dump")
REMOTE = "/opt/jastiper/jastiper_db.dump"
DB_NAME = "jastiper_db"
DB_USER = "jastiper"


def run(client, cmd, check=True):
    print(f"\n$ {cmd}")
    stdin, stdout, stderr = client.exec_command(cmd, timeout=600)
    out = stdout.read().decode("utf-8", "replace")
    err = stderr.read().decode("utf-8", "replace")
    code = stdout.channel.recv_exit_status()
    if out.strip():
        print(out.rstrip())
    if err.strip():
        print(err.rstrip(), file=sys.stderr)
    if check and code != 0:
        raise SystemExit(f"PERINTAH GAGAL ({code})")
    return code, out


def main():
    if not os.path.exists(DUMP):
        raise SystemExit(f"dump tidak ditemukan: {DUMP}")

    client = connect()
    try:
        print("=== upload dump ===")
        sftp = client.open_sftp()
        sftp.put(DUMP, REMOTE)
        sftp.close()
        print(f"  {DUMP} -> {REMOTE}")

        run(client, f"sudo chmod 644 {REMOTE}")
        print("\n=== siapkan database ===")
        run(client, f"sudo runuser -u postgres -- psql -c 'DROP DATABASE IF EXISTS {DB_NAME}'")
        run(client, f"sudo runuser -u postgres -- psql -c 'CREATE DATABASE {DB_NAME} OWNER {DB_USER}'")

        print("\n=== restore ===")
        run(
            client,
            f"sudo runuser -u postgres -- pg_restore -d {DB_NAME} --no-owner --no-privileges {REMOTE}",
            check=False,
        )

        print("\n=== cek isi ===")
        for table in ("users", "jastiper_profiles", "jastiper_batches", "cost_items", "invoices"):
            _, out = run(
                client,
                f"sudo runuser -u postgres -- psql -d {DB_NAME} -tAc 'select count(*) from {table}'",
                check=False,
            )
            print(f"  {table}: {out.strip()}")

        run(client, "sudo systemctl restart jastiper-api")
        time.sleep(3)
        run(client, "curl -s http://127.0.0.1:3000/api/healthz")
        print("\nSelesai. Cek di browser: http://103.55.38.154")
    finally:
        client.close()


if __name__ == "__main__":
    main()
