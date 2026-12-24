import paramiko
import os
import tarfile
import time

# VPS Credentials
hostname = "103.183.74.104"
username = "ivalora"
password = os.environ.get("VPS_PASSWORD", "")
port = 22

# Project Config
project_name = "Jastiper-Tracker"
remote_path = f"/home/ivalora/{project_name}"
api_port = "8082"
db_url = "postgresql://postgres:password@127.0.0.1:5432/lesavi_db" # Using the provided DB for now, might need adjustment if separate DB is intended

def run_command(client, command, sudo=False):
    if sudo:
        command = f"echo '{password}' | sudo -S {command}"
    print(f"Executing: {command}")
    stdin, stdout, stderr = client.exec_command(command)
    exit_status = stdout.channel.recv_exit_status()
    out = stdout.read().decode()
    err = stderr.read().decode()
    if exit_status != 0:
        print(f"Error ({exit_status}): {err}")
    else:
        if out: print(out)
    return exit_status, out, err

def deploy():
    # 1. Create Tarball of local project
    tar_name = "project.tar.gz"
    print(f"Creating tarball {tar_name}...")
    with tarfile.open(tar_name, "w:gz") as tar:
        # Filter out node_modules, .git, .agents, .local, and unwanted artifacts
        def filter_files(tarinfo):
            exclude = ["node_modules", ".git", ".agents", ".local", "dist", "mockup-sandbox"]
            if any(x in tarinfo.name for x in exclude):
                return None
            return tarinfo
        tar.add(".", arcname=os.path.basename(os.getcwd()), filter=filter_files)
        print("Tarball created.")


    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())

    try:
        print(f"Connecting to {hostname}...")
        client.connect(hostname, port=port, username=username, password=password)

        # 2. Upload Tarball
        print("Uploading tarball...")
        sftp = client.open_sftp()
        sftp.put(tar_name, f"/home/ivalora/{tar_name}")
        sftp.close()

        # 3. Extract and Clean up
        run_command(client, f"mkdir -p {remote_path}")
        run_command(client, f"tar -xzf /home/ivalora/{tar_name} -C /home/ivalora/")
        run_command(client, f"rm /home/ivalora/{tar_name}")

        # 4. Install dependencies (PNPM)
        print("Installing dependencies...")
        run_command(client, f"cd {remote_path} && pnpm install --no-frozen-lockfile")

        # 5. Build Project
        print("Building API server...")
        run_command(client, f"cd {remote_path}/artifacts/api-server && pnpm run build")
        
        print("Building Frontend...")
        run_command(client, f"cd {remote_path}/artifacts/jastiper-calendar && pnpm run build")

        # 6. Set Environment Variables
        print("Setting up .env...")
        # Remove old .env if exists to avoid conflicts with dotenv/config
        run_command(client, f"rm -f {remote_path}/.env")
        
        env_content = f"""DATABASE_URL={db_url}
NODE_ENV=production
PORT={api_port}
API_PORT={api_port}
BASE_PATH=/
"""
        run_command(client, f"echo '{env_content}' > {remote_path}/.env")

        # 7. Create Startup Script
        print("Creating startup script...")
        startup_script = f"""#!/bin/bash
cd {remote_path}
export NODE_ENV=production
export PORT={api_port}
export API_PORT={api_port}
node artifacts/api-server/dist/index.mjs
"""
        run_command(client, f"echo '{startup_script}' > {remote_path}/start-jastiper.sh")
        run_command(client, f"chmod +x {remote_path}/start-jastiper.sh")

        # 8. PM2 Setup
        print("Starting with PM2...")
        run_command(client, f"pm2 delete jastiper-tracker 2>/dev/null || true")
        run_command(client, f"pm2 start {remote_path}/start-jastiper.sh --name jastiper-tracker")
        run_command(client, "pm2 save")

        # 9. Verify
        print("Verifying deployment...")
        time.sleep(2)
        _, out, _ = run_command(client, f"curl -s http://localhost:{api_port}/api/healthz")
        if '"status":"ok"' in out:
            print(f"Deployment SUCCESSFUL on port {api_port}")
        else:
            print("Deployment verification FAILED. Check PM2 logs.")

    except Exception as e:
        print(f"An error occurred: {e}")
    finally:
        client.close()
        if os.path.exists(tar_name):
            os.remove(tar_name)

if __name__ == "__main__":
    deploy()
