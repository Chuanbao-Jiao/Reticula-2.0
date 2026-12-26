@echo off
setlocal
pushd "%~dp0app" || exit /b 1
echo Reticula Studio 2.0 - offline files and calculations
".\py\python.exe" -IB -X utf8 verify.py
if errorlevel 1 goto failed
".\py\python.exe" -IB -X utf8 studio.py --self-test
if errorlevel 1 goto failed
echo All checks passed.
goto done
:failed
echo Check failed. Please extract the complete ZIP to a short local path.
:done
popd
pause
