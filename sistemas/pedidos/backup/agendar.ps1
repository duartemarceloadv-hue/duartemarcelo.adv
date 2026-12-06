# Rode UMA vez. Guarda as duas informações criptografadas (só abrem no seu usuário do Windows) e agenda a cópia semanal.
Set-Location $PSScriptRoot
$url = Read-Host "Endereço de conexão do banco (postgresql://...)" -AsSecureString
$chave = Read-Host "Chave service_role" -AsSecureString
@{ url = $url; chave = $chave } | Export-Clixml -Path (Join-Path $env:LOCALAPPDATA "copia-pedidos-acesso.xml")
if (-not (Test-Path node_modules\pg)) { npm install --no-audit --no-fund pg pg-cursor }
$acao = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\rodar-agendado.ps1`""
$gatilho = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 3am
$config = New-ScheduledTaskSettingsSet -StartWhenAvailable -WakeToRun -ExecutionTimeLimit (New-TimeSpan -Hours 3)
Register-ScheduledTask -TaskName "Copia seguranca Pedidos Dr Hair" -Action $acao -Trigger $gatilho -Settings $config -Force | Out-Null
Write-Host "Agendado: todo domingo às 3h (se o PC estiver desligado, roda quando ligar)."
$r = Read-Host "Rodar a primeira cópia agora? (s/n)"
if ($r -eq "s") { & "$PSScriptRoot\rodar-agendado.ps1" }
Read-Host "Tecle Enter para fechar"
