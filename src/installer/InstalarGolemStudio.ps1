# Instalador do Golem Studio — criado por Pedrao_PH
# Instala o aplicativo (janela propria, sem navegador) em %USERPROFILE%\GolemStudio
$ErrorActionPreference = 'Stop'
$origem = Join-Path $PSScriptRoot 'payload'
$destino = Join-Path $env:USERPROFILE 'GolemStudio'

Write-Host '=== Golem Studio ===' -ForegroundColor Magenta
Write-Host 'Preparando o seu estudio de live...'

# Node.js (motor) e ffmpeg (transmissao) via winget, se faltarem
foreach ($pacote in @(@{cmd='node';id='OpenJS.NodeJS.LTS';nome='Node.js'}, @{cmd='ffmpeg';id='Gyan.FFmpeg';nome='ffmpeg'})) {
  if (-not (Get-Command $pacote.cmd -ErrorAction SilentlyContinue)) {
    Write-Host ("Instalando " + $pacote.nome + " (gratis)...")
    winget install --id $pacote.id -e --silent --accept-source-agreements --accept-package-agreements
  }
}

# Se uma versao anterior estiver aberta, fecha so o Golem Studio
# (janela e motor dele) para a copia nao travar. Nao mexe no bot nem no TTS.
Get-Process -Name 'GolemStudio' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
try {
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like '*GolemStudio*server.js*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  # Motor antigo pode ter subido como "node server.js" (sem caminho): quem
  # segura a porta 4323 e o motor do Studio. So ele e encerrado (bot e TTS
  # usam outras portas e nao sao tocados).
  Get-NetTCPConnection -LocalPort 4323 -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique |
    ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
} catch {}
Start-Sleep -Milliseconds 500

New-Item -ItemType Directory -Force -Path $destino | Out-Null
Copy-Item (Join-Path $origem '*') $destino -Recurse -Force

# Lancador reserva (so se o aplicativo nao abrir): motor + navegador
$lancador = @"
@echo off
title Golem Studio
cd /d "%USERPROFILE%\GolemStudio"
start "" /min node server.js
timeout /t 2 /nobreak >nul
start "" http://localhost:4323
"@
Set-Content (Join-Path $destino 'Golem Studio (navegador).bat') $lancador -Encoding ASCII

# Atalho na Area de Trabalho apontando para o aplicativo, com icone do Golem
$ws = New-Object -ComObject WScript.Shell
$atalho = $ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Golem Studio.lnk'))
$atalho.TargetPath = Join-Path $destino 'GolemStudio.exe'
$atalho.WorkingDirectory = $destino
$atalho.IconLocation = (Join-Path $destino 'golem.ico') + ',0'
$atalho.Save()

Write-Host ''
Write-Host 'Pronto! Atalho "Golem Studio" criado na Area de Trabalho.' -ForegroundColor Green
Write-Host 'Abrindo o Golem Studio...'
Start-Process (Join-Path $destino 'GolemStudio.exe')
