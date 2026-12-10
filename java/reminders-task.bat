@echo off
setlocal
rem Runs once, sends today's reminder emails, then exits.
rem Registered by install-daily-reminders.bat in the project folder.
cd /d "%~dp0"

if not exist out\ecobox\MainApp.class (
  where javac >nul 2>nul
  if not errorlevel 1 (
    if not exist out mkdir out
    javac --release 17 -encoding UTF-8 -d out src\ecobox\*.java
  )
)

echo [%date% %time%] checking reminders >> auto-reminders.log
java -cp out ecobox.MainApp --reminders >> auto-reminders.log 2>&1