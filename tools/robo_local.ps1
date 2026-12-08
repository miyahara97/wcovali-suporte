param([switch]$Configurar)

$base = Join-Path $env:LOCALAPPDATA 'wcovali-robo'
$cred = Join-Path $base 'acesso.xml'
$dados = Join-Path $base 'dados'
$repo = Split-Path $PSScriptRoot
$tarefa = 'WCOVALI robo de coletas'
New-Item -ItemType Directory -Force $base | Out-Null

if ($Configurar) {
    $c = Get-Credential -Message 'Login e senha do iMile (ficam cifrados neste computador)'
    if (-not $c) { exit 1 }
    $c | Export-Clixml $cred
    $acao = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Minimized -File `"$PSCommandPath`""
    $dia = New-ScheduledTaskTrigger -Daily -At '06:55'
    $dia.Repetition = (New-ScheduledTaskTrigger -Once -At '06:55' -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration (New-TimeSpan -Hours 16 -Minutes 31)).Repetition
    $fecho = New-ScheduledTaskTrigger -Daily -At '00:01'
    $regras = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    Register-ScheduledTask -TaskName $tarefa -Action $acao -Trigger $dia, $fecho -Settings $regras -Force | Out-Null
    Write-Host "Agendado: $tarefa"
}

$agora = Get-Date
$fechamento = $agora.Hour -eq 0
if (-not $Configurar -and -not $fechamento) {
    if ($agora.DayOfWeek -eq 'Sunday') { exit 0 }
    if ($agora.DayOfWeek -eq 'Saturday' -and $agora.Hour -ge 20) { exit 0 }
}
if (-not (Test-Path $cred)) { Write-Host 'Rode primeiro com -Configurar'; exit 1 }

Start-Transcript -Path (Join-Path $base 'ultima-execucao.log') | Out-Null
$codigo = 1
try {
    $url = git -C $repo remote get-url origin
    if (Test-Path $dados) { Remove-Item -Recurse -Force $dados }
    git clone -q --depth 1 --branch dados $url $dados
    if ($LASTEXITCODE) { throw 'Nao consegui baixar a branch dados' }
    $anterior = git -C $dados rev-parse HEAD

    $c = Import-Clixml $cred
    $env:IMILE_LOGIN = $c.UserName
    $env:IMILE_SENHA = $c.GetNetworkCredential().Password
    $env:WC_DATA_KEY = (Invoke-RestMethod 'https://miyahara97.github.io/wcovali-suporte/data/aberto.json').chave
    $env:WC_SAIDA = $dados
    $env:WC_PERFIL = Join-Path $base 'chrome'
    $env:WC_VISIVEL = '1'
    $env:WC_GUARDA_LOGIN = Join-Path $base 'login-recusado.json'
    $env:PYTHONIOENCODING = 'utf-8'
    python (Join-Path $PSScriptRoot 'exportar_coleta_nuvem.py') | Out-Host
    $codigo = $LASTEXITCODE

    Remove-Item -Recurse -Force (Join-Path $dados '.git')
    Remove-Item -Force (Join-Path $dados 'login-recusado.json') -ErrorAction SilentlyContinue
    git -C $dados init -q -b dados
    git -C $dados config user.name 'robo-coletas'
    git -C $dados config user.email 'robo-coletas@users.noreply.github.com'
    git -C $dados add -A
    git -C $dados commit -q -m "Coletas $((Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mmZ'))"
    git -C $dados push -q "--force-with-lease=dados:$anterior" $url HEAD:dados
    if ($LASTEXITCODE) { throw 'Nao consegui enviar a branch dados' }
    Write-Host 'Dados enviados; o site publica no proximo :07 ou :37.'
} catch {
    Write-Host "ERRO: $_"
    $codigo = 1
} finally {
    Remove-Item Env:IMILE_SENHA, Env:WC_DATA_KEY -ErrorAction SilentlyContinue
    Stop-Transcript | Out-Null
}
if ($Configurar) { Read-Host 'Terminou. Enter para fechar' }
exit $codigo
