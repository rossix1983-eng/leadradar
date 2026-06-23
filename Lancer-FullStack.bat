@echo off
chcp 65001 >nul
cd /d "%~dp0"
title LeadRadar - Full Stack (avec base de donnees)

echo ==================================================
echo        LeadRadar - Lancement FULL STACK
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo ERREUR : Node.js introuvable. Installez Node 20+ depuis https://nodejs.org
  pause
  exit /b 1
)

REM --- Dependances ---
if not exist "node_modules" (
  echo Installation des dependances frontend...
  call npm install || (echo Echec npm install & pause & exit /b 1)
)
if not exist "server\node_modules" (
  echo Installation des dependances backend...
  pushd server
  call npm install || (echo Echec npm install serveur & popd & pause & exit /b 1)
  popd
)

REM --- Base de donnees embarquee (nouvelle fenetre) ---
echo Demarrage de la base de donnees (PostgreSQL embarquee)...
start "LeadRadar - Base de donnees" cmd /k "cd /d "%~dp0server" && npm run db:dev"

echo Attente de la base de donnees (10s)...
timeout /t 10 /nobreak >nul

REM --- Migration + seed a la premiere execution ---
if not exist "server\.setup-done" (
  echo Initialisation de la base de donnees (migration + donnees de demo)...
  pushd server
  call npx prisma migrate deploy
  call npm run seed
  popd
  echo done > "server\.setup-done"
)

REM --- API (nouvelle fenetre) ---
echo Demarrage de l'API sur http://localhost:4000 ...
start "LeadRadar - API" cmd /k "cd /d "%~dp0server" && npm run start"

echo Attente de l'API (8s)...
timeout /t 8 /nobreak >nul

REM --- Frontend pointe vers l'API ---
if not exist ".next" (
  echo Compilation du frontend...
  call npm run build || (echo Echec build frontend & pause & exit /b 1)
)

echo Ouverture du navigateur...
start "" "http://localhost:3000"

echo Demarrage du frontend (full stack) ...
set "NEXT_PUBLIC_API_URL=http://localhost:4000"
call npm run start

pause
