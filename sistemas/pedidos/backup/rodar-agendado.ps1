Set-Location $PSScriptRoot
$a = Import-Clixml (Join-Path $env:LOCALAPPDATA "copia-pedidos-acesso.xml")
$env:COPIA_DB_URL = [System.Net.NetworkCredential]::new("", $a.url).Password
$env:COPIA_CHAVE = [System.Net.NetworkCredential]::new("", $a.chave).Password
node copia-seguranca.mjs *>> (Join-Path $PSScriptRoot "ultima-copia.log")
Remove-Item Env:COPIA_DB_URL, Env:COPIA_CHAVE
