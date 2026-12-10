@echo off
setlocal
title UM EcoBox - daily reminder emails
cd /d "%~dp0"

set TASK=UM EcoBox daily reminders
set TARGET=%~dp0java\reminders-task.bat

where java >nul 2>nul
if errorlevel 1 (
  echo [!!] Java not found on PATH. Install JDK 17 or newer first.
  pause
  exit /b 1
)

echo [..] Compiling the Java backend once...
if not exist java\out mkdir java\out
javac --release 17 -encoding UTF-8 -d java\out java\src\ecobox\*.java
if errorlevel 1 (
  echo [!!] Compile failed. Nothing was scheduled.
  pause
  exit /b 1
)

echo [..] Registering the daily task at 09:00...
schtasks /Create /F /SC DAILY /ST 09:00 /TN "%TASK%" /TR "\"%TARGET%\"" >nul
if errorlevel 1 (
  echo [!!] Could not create the task. Right-click this file and choose "Run as administrator", then try again.
  pause
  exit /b 1
)

rem Keep sending even on battery, wake a sleeping laptop, catch up after a
rem missed start, and also try once at every sign-in (one email per day is
rem enforced by reminders_log.txt, so this never double-sends).
powershell -NoProfile -Command "$s = Get-ScheduledTask -TaskName '%TASK%'; $s.Settings.DisallowStartIfOnBatteries = $false; $s.Settings.StopIfGoingOnBatteries = $false; $s.Settings.StartWhenAvailable = $true; $s.Settings.WakeToRun = $true; $s.Triggers = @($s.Triggers) + (New-ScheduledTaskTrigger -AtLogOn); Set-ScheduledTask -TaskName '%TASK%' -Trigger $s.Triggers -Settings $s.Settings" >nul 2>nul

schtasks /Query /TN "%TASK%" /FO LIST | findstr /C:"TaskName" /C:"Next Run Time" /C:"下次运行时间"
echo.
echo [ok] Done. The task runs every day at 09:00.
echo      A sleeping laptop is woken for it, and if the PC was off at 09:00
echo      the send runs at the next sign-in that day instead.
echo      Test it now:   schtasks /Run /TN "%TASK%"
echo      Remove it:     schtasks /Delete /TN "%TASK%" /F
echo      Log file:      java\auto-reminders.log
pause
