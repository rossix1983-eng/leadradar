@echo off
chcp 65001 >nul
cd /d "%~dp0"
title LeadRadar - Installation du raccourci

echo Creation du raccourci LeadRadar sur le bureau...

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root = '%~dp0'.TrimEnd('\');" ^
  "$desktop = [Environment]::GetFolderPath('Desktop');" ^
  "$lnk = Join-Path $desktop 'LeadRadar.lnk';" ^
  "$ws = New-Object -ComObject WScript.Shell;" ^
  "$sc = $ws.CreateShortcut($lnk);" ^
  "$sc.TargetPath = Join-Path $root 'LeadRadar.exe';" ^
  "$sc.WorkingDirectory = $root;" ^
  "$sc.IconLocation = (Join-Path $root 'launcher\leadradar.ico') + ',0';" ^
  "$sc.Description = 'Lancer LeadRadar';" ^
  "$sc.Save();" ^
  "Write-Host ('Raccourci cree : ' + $lnk)"

if errorlevel 1 (
  echo.
  echo Echec de la creation du raccourci.
) else (
  echo.
  echo Termine. Un raccourci "LeadRadar" est sur votre bureau.
)
echo.
pause
