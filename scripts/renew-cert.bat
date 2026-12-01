@echo off
cd /d "%~dp0.."
python scripts\obtain-cert.py lenep.svg-2m.com
if errorlevel 1 exit /b 1
call pm2 restart svg-2m
exit /b 0
