@echo off
setlocal
pushd "%~dp0app" || exit /b 1
".\py\python.exe" -IB -X utf8 studio.py --console
if errorlevel 1 pause
popd
