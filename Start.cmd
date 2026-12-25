@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0start-local.ps1" -Open
if errorlevel 1 pause

