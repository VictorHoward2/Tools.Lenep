@echo off
cd /d "%~dp0.."
node --env-file=.env.production scripts\db-backup.ts
exit /b %errorlevel%
