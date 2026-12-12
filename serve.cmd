@echo off
rem Starts a local web server for the builder and opens it in the browser.
rem Browsers block ES modules and JSON from file:// addresses, so a server is needed.
cd /d "%~dp0"
where python >nul 2>nul || (echo Python was not found. Install it, or open the folder with any local web server. & pause & exit /b 1)
start "" http://localhost:8000/
python -m http.server 8000
