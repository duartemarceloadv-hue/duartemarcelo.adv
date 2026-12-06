# Dê dois cliques ou rode: powershell -ExecutionPolicy Bypass -File copiar.ps1
Set-Location $PSScriptRoot
if (-not (Test-Path node_modules\pg)) { npm install --no-audit --no-fund pg pg-cursor }
node copia-seguranca.mjs
Read-Host "Tecle Enter para fechar"
