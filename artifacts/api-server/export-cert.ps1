$cert = Get-ChildItem -Path 'Cert:\CurrentUser\My\2EB6EC078D3DE39BC4CA547F20B6137BECD529F8'
$cert | Export-PfxCertificate -FilePath 'C:\Users\USER\Desktop\Jastiper-Tracker\artifacts\api-server\ssl.pfx' -Password (ConvertTo-SecureString -String 'P@ssw0rd!' -AsPlainText -Force)
Write-Host "PFX exported"
