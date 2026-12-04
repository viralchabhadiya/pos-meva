@echo off
title Sukhameva POS - Sync Server
rem Optional. Only needed for sync between many PCs / mobiles. Needs Node.js (https://nodejs.org, LTS).
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js is not installed.
  echo  Please install it from https://nodejs.org  ^(LTS version^) and run this file again.
  echo.
  pause
  exit /b
)
cd /d "%~dp0server"
node server.js
pause
