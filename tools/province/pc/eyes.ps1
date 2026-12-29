# Starts eyes.py from C:\Baibhav, out of sight. One line to run it:
#   powershell -NoProfile -ExecutionPolicy Bypass -File C:\Baibhav\road\eyes.ps1
# To stop it: New-Item C:\Baibhav\road\stop
$R = 'C:\Baibhav'; New-Item -ItemType Directory -Force "$R\road" | Out-Null
if (Test-Path "$R\road\stop") { Remove-Item "$R\road\stop" }
$py = Get-ChildItem "$R\env" -Recurse -Filter python.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
Start-Process -WindowStyle Hidden -FilePath $py -ArgumentList "`"$PSScriptRoot\eyes.py`" --root $R" -WorkingDirectory "$R\road"
"started with $py, log: $R\road\log.txt"
