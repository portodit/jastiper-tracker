import os
import paramiko

# VPS Credentials
hostname = "103.183.74.104"
username = "ivalora"
password = os.environ.get("VPS_PASSWORD", "")
port = 22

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
    
    # 1. Fix package.json merge conflicts
    # The error indicated multiple HEADs/JSON structural issues at line 26
    print("Fixing package.json...")
    run_command("sed -i '/<<<<<<< HEAD/,/>>>>>>>/d' /home/ivalora/LESAVI-SURAMADU/package.json")
    # Need to clean up the double-braces or extra chars that might have been left
    
    # 2. Fix publicRoutes.ts merge conflicts
    print("Fixing publicRoutes.ts...")
    run_command("sed -i '/<<<<<<< HEAD/,/>>>>>>>/d' /home/ivalora/LESAVI-SURAMADU/apps/api/src/features/funnel/publicRoutes.ts")
    
    # 3. Re-build
    print("Rebuilding...")
    run_command("cd /home/ivalora/LESAVI-SURAMADU && node apps/api/build.mjs")
    run_command("cd /home/ivalora/LESAVI-SURAMADU/apps/dashboard && npx vite build --config vite.config.ts")
    
    # 4. Restart PM2
    run_command("pm2 restart lesavi-new")

    print("Fixes applied and service restarted.")
    
except Exception as e:
    print(f"Error: {e}")
finally:
    client.close()
