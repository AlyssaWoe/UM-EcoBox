@echo off
setlocal
title UM EcoBox
rem One-click launcher: compiles the Java backend, starts it in web mode and
rem opens the GUI in the browser. The Java program is the whole application:
rem it serves the website (ai-studio-app\dist) and every /api call.

cd /d "%~dp0java"

where javac >nul 2>nul
if errorlevel 1 (
  echo [!!] Java JDK not found. Install JDK 17 or newer, then run this again.
  pause
  exit /b 1
)

if not exist out mkdir out
echo [..] Compiling the Java backend...
javac --release 17 -encoding UTF-8 -d out src\ecobox\*.java
if errorlevel 1 (
  echo [!!] Compile failed.
  pause
  exit /b 1
)

if not exist "..\ai-studio-app\dist\index.html" (
  echo [..] The website has not been built yet. Building it once with Node.js...
  where npm >nul 2>nul
  if errorlevel 1 (
    echo [!!] Node.js not found. The Java API still runs; install Node 18+ to build the website.
  ) else (
    pushd ..\ai-studio-app
    call npm install
    if errorlevel 1 (
      echo [!!] npm install failed. Check your internet connection and Node.js installation.
      popd
      pause
      exit /b 1
    )
    call npm run build:java
    if errorlevel 1 (
      echo [!!] Website build failed. Please send the error above for help.
      popd
      pause
      exit /b 1
    )
    popd
  )
)

echo [ok] Starting UM EcoBox. Close this window to stop it.
java -Djava.net.preferIPv6Addresses=true -cp out ecobox.MainApp --web --open
pause
