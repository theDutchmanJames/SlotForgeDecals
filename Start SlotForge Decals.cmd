@echo off
setlocal
cd /d "%~dp0"
set ELECTRON_RUN_AS_NODE=
if not exist "node_modules\electron\dist\electron.exe" (
  echo Dependencies are missing. Install Node.js, then run npm install in this folder.
  pause
  exit /b 1
)
rem The app runs the JavaScript built from the TypeScript files: build it first (Electron's own
rem Node does this, so Node.js doesn't have to be installed separately).
set ELECTRON_RUN_AS_NODE=1
"node_modules\electron\dist\electron.exe" scripts\build-ts.cts
if errorlevel 1 (
  echo The app could not be built. Run npm install in this folder, then try again.
  pause
  exit /b 1
)
set ELECTRON_RUN_AS_NODE=
start "" "node_modules\electron\dist\electron.exe" .
