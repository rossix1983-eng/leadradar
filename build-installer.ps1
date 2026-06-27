# build-installer.ps1
# ---------------------------------------------------------------------------
# Builds LeadRadar and compiles LeadRadar-Setup.exe (Windows installer).
# No external tools required — uses csc.exe from .NET Framework (built-in).
#
# Usage:
#   npm run dist
#   -- OR --
#   pwsh -ExecutionPolicy Bypass -File build-installer.ps1

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Step($msg) {
    Write-Host ""
    Write-Host "======================================================" -ForegroundColor Cyan
    Write-Host "  $msg" -ForegroundColor Cyan
    Write-Host "======================================================" -ForegroundColor Cyan
}

function Run($cmd) {
    Write-Host "> $cmd" -ForegroundColor DarkGray
    Invoke-Expression $cmd
    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) {
        throw "Command failed (exit $LASTEXITCODE): $cmd"
    }
}

# --------------------------------------------------------------------------
Step "Prerequisites"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js not found. Install Node 20+ from https://nodejs.org"
}
Write-Host "Node.js : $(node --version)" -ForegroundColor Green
Write-Host "npm     : $(npm --version)"  -ForegroundColor Green

# --------------------------------------------------------------------------
Step "Backend dependencies"
if (-not (Test-Path "server\node_modules")) {
    Push-Location server
    Run "npm install"
    Pop-Location
}

# --------------------------------------------------------------------------
Step "Compile NestJS backend"
Push-Location server
Run "npx nest build"
Run "npx prisma generate"
Pop-Location

# --------------------------------------------------------------------------
Step "Build Next.js frontend (standalone mode)"
$env:NEXT_PUBLIC_API_URL = "http://localhost:4000"
Run "npm run build"

# --------------------------------------------------------------------------
Step "Copy static assets into .next/standalone"
$standalone = ".next\standalone"
if (Test-Path ".next\static") {
    Copy-Item ".next\static" -Destination "$standalone\.next\static" -Recurse -Force
    Write-Host "  .next/static -> .next/standalone/.next/static" -ForegroundColor Green
}
if (Test-Path "public") {
    Copy-Item "public" -Destination "$standalone\public" -Recurse -Force
    Write-Host "  public/      -> .next/standalone/public/" -ForegroundColor Green
}

# --------------------------------------------------------------------------
# Locate csc.exe (.NET Framework built-in C# compiler). Used to compile both
# the full-stack launcher (LeadRadar.exe) and the installer (LeadRadar-Setup.exe).
# --------------------------------------------------------------------------
$csc = Get-ChildItem "C:\Windows\Microsoft.NET\Framework64" -Filter "csc.exe" -Recurse `
       -ErrorAction SilentlyContinue |
       Sort-Object DirectoryName -Descending | Select-Object -First 1

if (-not $csc) {
    $csc = Get-ChildItem "C:\Windows\Microsoft.NET\Framework" -Filter "csc.exe" -Recurse `
           -ErrorAction SilentlyContinue |
           Sort-Object DirectoryName -Descending | Select-Object -First 1
}

$launcherIcon = if (Test-Path "launcher\leadradar.ico") { "/win32icon:launcher\leadradar.ico" } else { "" }

# --------------------------------------------------------------------------
# Compile LeadRadar.exe (full-stack launcher) from launcher/Launcher.cs.
# This is the app entry point bundled by the installer — rebuild it from source
# here so packaging never ships a stale launcher.
# --------------------------------------------------------------------------
Step "Compile LeadRadar.exe (full-stack launcher)"

if ($csc -and (Test-Path "launcher\Launcher.cs")) {
    Write-Host "  csc.exe : $($csc.FullName)" -ForegroundColor DarkGray
    # /target:winexe -> Windows GUI subsystem: no console window appears when the
    # launcher runs. WinForms/Drawing are referenced for the tray icon + dialogs.
    & $csc.FullName /nologo /target:winexe /platform:x64 /optimize `
        /out:"LeadRadar.exe" `
        $launcherIcon `
        /r:System.dll `
        /r:System.Windows.Forms.dll `
        /r:System.Drawing.dll `
        "launcher\Launcher.cs"

    if (Test-Path "LeadRadar.exe") {
        $kb = [math]::Round((Get-Item "LeadRadar.exe").Length / 1KB, 0)
        Write-Host "  LeadRadar.exe compiled: ${kb} KB" -ForegroundColor Green
    } else {
        throw "LeadRadar.exe compilation failed (launcher/Launcher.cs)."
    }
} else {
    Write-Host "  csc.exe or launcher\Launcher.cs not found — skipping" -ForegroundColor Yellow
}

# --------------------------------------------------------------------------
# METHOD A: Compile LeadRadar-Setup.exe with csc.exe (.NET Framework built-in)
# This always works — no downloads required.
# --------------------------------------------------------------------------
Step "Compile LeadRadar-Setup.exe (built-in C# compiler)"

if ($csc -and (Test-Path "LeadRadarInstaller.cs")) {
    Write-Host "  csc.exe : $($csc.FullName)" -ForegroundColor DarkGray
    $iconArg = if (Test-Path "launcher\leadradar.ico") { "/win32icon:launcher\leadradar.ico" } else { "" }

    & $csc.FullName /nologo /target:exe /platform:x64 /optimize `
        /out:"LeadRadar-Setup.exe" `
        $iconArg `
        /r:System.dll `
        "LeadRadarInstaller.cs"

    if (Test-Path "LeadRadar-Setup.exe") {
        $kb = [math]::Round((Get-Item "LeadRadar-Setup.exe").Length / 1KB, 0)
        Write-Host "  LeadRadar-Setup.exe compiled: ${kb} KB" -ForegroundColor Green
    }
} else {
    Write-Host "  csc.exe or LeadRadarInstaller.cs not found — skipping" -ForegroundColor Yellow
}

# --------------------------------------------------------------------------
# METHOD B (optional): electron-builder NSIS installer
# Requires Electron binary download (~100 MB) — may fail on restricted networks.
# --------------------------------------------------------------------------
$hasElectronBinary = Test-Path "node_modules\electron\dist\electron.exe"
$hasElectronBuilder = Test-Path "node_modules\electron-builder\cli.js"

if ($hasElectronBinary -and $hasElectronBuilder) {
    Step "Packaging with electron-builder (NSIS)"
    New-Item -ItemType Directory -Path "dist-electron" -Force | Out-Null
    try {
        Run "npx electron-builder --win nsis --x64"
        $nsis = Get-ChildItem "dist-electron" -Filter "*.exe" -ErrorAction SilentlyContinue |
                Where-Object { $_.Name -notmatch "blockmap|Helper" } |
                Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if ($nsis) {
            $mb = [math]::Round($nsis.Length / 1MB, 1)
            Write-Host "  NSIS installer: $($nsis.FullName) (${mb} MB)" -ForegroundColor Green
        }
    } catch {
        Write-Host "  electron-builder failed (network?). LeadRadar-Setup.exe is still available." `
                   -ForegroundColor Yellow
    }
}

# --------------------------------------------------------------------------
# METHOD C (optional): Inno Setup
# --------------------------------------------------------------------------
$iscc = @(
    "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
    "${env:ProgramFiles}\Inno Setup 6\ISCC.exe",
    "${env:ProgramFiles(x86)}\Inno Setup 5\ISCC.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($iscc -and (Test-Path "LeadRadar.iss")) {
    Step "Packaging with Inno Setup"
    New-Item -ItemType Directory -Path "dist-setup" -Force | Out-Null
    & $iscc "LeadRadar.iss"
}

# --------------------------------------------------------------------------
Step "Done!"
Write-Host ""

if (Test-Path "LeadRadar-Setup.exe") {
    $kb = [math]::Round((Get-Item "LeadRadar-Setup.exe").Length / 1KB, 0)
    Write-Host "  [PRIMARY] LeadRadar-Setup.exe  (${kb} KB)" -ForegroundColor Green
    Write-Host "    -> Windows installer, no additional tools required." -ForegroundColor DarkGray
    Write-Host "    -> Run from the project root to install to %LOCALAPPDATA%\Programs\LeadRadar\" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "Distribute the entire project folder + LeadRadar-Setup.exe." -ForegroundColor Cyan
Write-Host "The user runs LeadRadar-Setup.exe to install the application." -ForegroundColor Cyan
Write-Host ""
