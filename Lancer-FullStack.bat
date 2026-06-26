@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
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
REM db:dev ecoute sur 5432 par defaut ; on l'aligne sur le port de DATABASE_URL
REM (5433 dans server\.env), sinon l'API ne peut pas joindre la base.
echo Demarrage de la base de donnees (PostgreSQL embarquee, port 5433)...
start "LeadRadar - Base de donnees" cmd /k "cd /d "%~dp0server" && set PG_DEV_PORT=5433&& npm run db:dev"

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

REM --- Frontend lie a l'API ---
REM NEXT_PUBLIC_API_URL est inline au BUILD par Next.js : il faut compiler AVEC
REM la variable, sinon l'interface reste en mode demo (deconnectee de l'API).
set "NEXT_PUBLIC_API_URL=http://localhost:4000"

set "REBUILD=1"
if exist ".next\.api-url" (
  set /p BUILT=<".next\.api-url"
  if "!BUILT!"=="%NEXT_PUBLIC_API_URL%" set "REBUILD=0"
)
if "%REBUILD%"=="1" (
  echo Compilation du frontend (lie a l'API)...
  call npm run build || (echo Echec build frontend & pause & exit /b 1)
  > ".next\.api-url" echo %NEXT_PUBLIC_API_URL%
) else (
  echo Frontend deja compile pour l'API.
)

echo Ouverture du navigateur...
start "" "http://localhost:3000"

echo Demarrage du frontend (full stack) ...
call npm run start

pause
