@echo off
title Sukhameva POS
rem Opens the POS like an app window. Data is saved inside this PC's browser (Edge/Chrome).
rem ALWAYS start the POS with this file so the same browser (same data) is used.
set "POSFILE=%~dp0app\index.html"
set "POSURL=file:///%POSFILE:\=/%"

reg query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" >nul 2>nul && goto edge
reg query "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" >nul 2>nul && goto edge
reg query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" >nul 2>nul && goto chrome
reg query "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" >nul 2>nul && goto chrome
start "" "%POSFILE%"
goto end

:edge
start "" msedge --app="%POSURL%" --start-maximized
goto end

:chrome
start "" chrome --app="%POSURL%" --start-maximized
goto end

:end
exit
