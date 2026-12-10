@echo off
setlocal
rem Console menu + web GUI together (both use the same arrays and .txt files).
rem For the web GUI only, use ..\start-ecobox.bat
cd /d "%~dp0"
if not exist out mkdir out
javac --release 17 -encoding UTF-8 -d out src\ecobox\*.java
if errorlevel 1 (
  echo Compile failed.
  pause
  exit /b 1
)
java -cp out ecobox.MainApp
pause
