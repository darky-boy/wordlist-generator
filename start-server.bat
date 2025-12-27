@echo off
echo Starting Wordlist Generator Local Server...
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Node.js not found. Trying Python instead...
    echo.
    python --version >nul 2>&1
    if %errorlevel% neq 0 (
        echo Python not found either. Please install Node.js or Python.
        echo.
        echo Download Node.js from: https://nodejs.org/
        echo Or install Python from: https://python.org/
        pause
        exit /b 1
    )
    
    echo Using Python HTTP server...
    python -m http.server 8000
) else (
    echo Using Node.js server...
    node server.js
)

pause
