@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
if errorlevel 1 (
  echo Install Node.js 22 or newer from https://nodejs.org/
  pause
  exit /b 1
)
node -e "for (const name of Object.keys(require('./package.json').dependencies)) require('fs').accessSync('node_modules/'+name+'/package.json')" 2>nul
if errorlevel 1 (
  call npm ci --no-fund --no-audit
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node server.js --open
if errorlevel 1 pause
