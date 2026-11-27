@echo off
title DBD Bot

node -v >nul 2>&1
if %errorlevel% neq 0 (
  echo Error: Node.js not found. Install from https://nodejs.org
  pause
  exit /b 1
)

cd /d "%~dp0\bot"

if exist package.json del package.json

(
echo {
echo  "name": "dbd-bot",
echo  "version": "1.0.0",
echo  "main": "./index.js",
echo  "type": "module",
echo  "dependencies": {
echo  "better-sqlite3": "^13.2.0",
echo  "chalk": "^6.0.1",
echo  "discord.js": "^14.28.1",
echo  "dotenv": "^18.0.10",
echo  "kysely": "^0.29.9",
echo  "mysql2": "^3.24.6",
echo  "zod": "^4.6.7"
echo  }
echo }
) > package.json

echo Installing dependencies...
call npm install

if %errorlevel% neq 0 (
  echo Error: Failed to install dependencies
  pause
  exit /b 1
)

cls
echo Starting bot...
node index.js

if %errorlevel% neq 0 (
  echo.
  echo Error: Bot exited with error code %errorlevel%
  pause
  exit /b %errorlevel%
)