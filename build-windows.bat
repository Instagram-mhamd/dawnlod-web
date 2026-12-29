@echo off
chcp 65001 >nul
setlocal

if not exist "%~dp0windows-x64\build-windows.bat" (
  echo [خطأ] لم يتم العثور على المجلد windows-x64
  pause
  exit /b 1
)

pushd "%~dp0windows-x64"
call "%~dp0windows-x64\build-windows.bat"
popd
