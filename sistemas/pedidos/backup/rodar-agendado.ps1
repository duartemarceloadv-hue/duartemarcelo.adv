Set-Location $PSScriptRoot
$a = Import-Clixml (Join-Path $env:LOCALAPPDATA "copia-pedidos\acesso.xml")
$env:COPIA_TOKEN = [System.Net.NetworkCredential]::new("", $a.token).Password
"=== $(Get-Date -Format s) ===" | Out-File -Append -Encoding utf8 ultima-copia.log
node copia-seguranca.mjs *>> ultima-copia.log
Remove-Item Env:COPIA_TOKEN
