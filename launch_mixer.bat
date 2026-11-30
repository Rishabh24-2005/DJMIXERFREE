@echo off
setlocal

set "CHROME_EXE="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    set "CHROME_EXE=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
) else if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
    set "CHROME_EXE=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
) else if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" (
    set "CHROME_EXE=%LocalAppData%\Google\Chrome\Application\chrome.exe"
) else (
    for /f "delims=" %%I in ('where chrome 2^>nul') do (
        set "CHROME_EXE=%%I"
        goto :found_chrome
    )
)

:found_chrome
if not defined CHROME_EXE (
    echo [ERROR] Google Chrome was not found on this PC.
    echo This launcher only supports Google Chrome.
    pause
    exit /b 1
)

echo Starting PULSE DJ Mixer local server...
start "PULSE DJ Mixer Server" /min powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"

timeout /t 1 /nobreak >nul

echo Launching in Google Chrome...
start "" "%CHROME_EXE%" --new-window "http://127.0.0.1:8765/index.html"

endlocal
exit /b 0
