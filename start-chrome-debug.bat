@echo off
title Academy Manager Live QA Chrome
echo =======================================================
echo  Starting Google Chrome for Live QA Testing...
echo =======================================================

if not exist "C:\ChromeDebug" mkdir "C:\ChromeDebug"

start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --remote-allow-origins=* --user-data-dir="C:\ChromeDebug" --no-first-run --no-default-browser-check http://localhost:3000/login

echo Chrome is launching on your screen...
timeout /t 3 /nobreak >nul

if exist "C:\ChromeDebug\DevToolsActivePort" (
    copy /y "C:\ChromeDebug\DevToolsActivePort" "%LOCALAPPDATA%\Google\Chrome\User Data\DevToolsActivePort" >nul
)

echo.
echo =======================================================
echo  SUCCESS: Google Chrome is now visible on your screen!
echo  Please KEEP THIS CHROME WINDOW OPEN and check chat.
echo =======================================================
echo.
pause
