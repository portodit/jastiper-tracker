import os
import paramiko

# VPS Credentials
hostname = "103.183.74.104"
username = "ivalora"
password = os.environ.get("VPS_PASSWORD", "")
port = 22
new_port = "8081"

# Connect to VPS
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())

def run_command(command):
    print(f"Running: {command}")
    stdin, stdout, stderr = client.exec_command(command)
    exit_status = stdout.channel.recv_exit_status()
    if exit_status != 0:
        print(f"Error: {stderr.read().decode()}")
    else:
        print(stdout.read().decode())
    return exit_status

try:
    client.connect(hostname, port=port, username=username, password=password)
    
    # 1. Git Pull & Build
    run_command("cd /home/ivalora/LESAVI-SURAMADU && git fetch origin master && git reset --hard origin/master")
    run_command("cd /home/ivalora/LESAVI-SURAMADU && pnpm install --no-frozen-lockfile")
    run_command("cd /home/ivalora/LESAVI-SURAMADU && node apps/api/build.mjs")
    run_command("cd /home/ivalora/LESAVI-SURAMADU/apps/dashboard && npx vite build --config vite.config.ts")
    run_command("sudo cp -r /home/ivalora/LESAVI-SURAMADU/apps/dashboard/dist/* /var/www/lesavi/")

    # 2. Set Env (Creating a new env for the new port)
    run_command(f"echo 'DATABASE_URL=postgresql://postgres:password@127.0.0.1:5432/lesavi_db\nPORT={new_port}\nNODE_ENV=production' > /home/ivalora/LESAVI-SURAMADU/.env_new")

    # 3. Create Startup Script
    run_command(f"echo '#!/bin/bash\ncd /home/ivalora/LESAVI-SURAMADU\nexport $(cat .env_new | xargs)\nexec node apps/api/dist/index.mjs' > /home/ivalora/LESAVI-SURAMADU/start-api-new.sh")
    run_command("chmod +x /home/ivalora/LESAVI-SURAMADU/start-api-new.sh")

    # 4. PM2 Config
    run_command(f"echo 'module.exports = {{ apps: [{{ name: \"lesavi-new\", script: \"./start-api-new.sh\", cwd: \"/home/ivalora/LESAVI-SURAMADU\", interpreter: \"bash\" }}] }}' > /home/ivalora/LESAVI-SURAMADU/ecosystem-new.config.cjs")

    # 5. Start Service
    run_command("pm2 delete lesavi-new 2>/dev/null || true")
    run_command("pm2 start /home/ivalora/LESAVI-SURAMADU/ecosystem-new.config.cjs")
    run_command("pm2 save")

    print("Deployment to port 8081 completed.")
    
except Exception as e:
    print(f"Error: {e}")
finally:
    client.close()
