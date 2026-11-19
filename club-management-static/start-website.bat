@echo off
cd /d "%~dp0"
echo Club Assets and Funds
echo Open http://127.0.0.1:8765/login.html
echo Keep this window open. MySQL must be running in XAMPP.
"C:\xampp\php\php.exe" -S 127.0.0.1:8765 -t "%~dp0." "%~dp0router.php"
pause
