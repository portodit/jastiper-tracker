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

try:
    print(f"Connecting to {hostname}...")
    client.connect(hostname, port=port, username=username, password=password)
    
    # Run ss to check listening ports
    stdin, stdout, stderr = client.exec_command("ss -tulpn")
    
    print("Listening ports on VPS:")
    output = stdout.read().decode()
    error = stderr.read().decode()
    if output:
        print(output)
    if error:
        print("Stderr:", error)
    
except Exception as e:
    print(f"Error: {e}")
finally:
    client.close()
