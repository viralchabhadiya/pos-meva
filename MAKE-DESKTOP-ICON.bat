@echo off
rem Makes a "Sukhameva POS" icon on the Desktop. Double-click once.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d=[Environment]::GetFolderPath('Desktop'); $s=(New-Object -ComObject WScript.Shell).CreateShortcut($d+'\Sukhameva POS.lnk'); $s.TargetPath='%~dp0START-POS.bat'; $s.WorkingDirectory='%~dp0'; $s.IconLocation='%SystemRoot%\System32\shell32.dll,43'; $s.WindowStyle=7; $s.Save()"
echo.
echo  Done! "Sukhameva POS" icon is now on your Desktop.
echo.
pause
