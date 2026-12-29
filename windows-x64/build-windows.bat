@echo off
chcp 65001 >nul
setlocal

echo ========================================================
echo   بناء تطبيق برق (Barq Downloader) لنظام ويندوز 64-بت
echo ========================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [خطأ] يرجى تثبيت Node.js 20 أو أحدث أولاً من https://nodejs.org
  pause
  exit /b 1
)

echo [1/3] تثبيت الحزم اللازمة...
call npm install
if %errorlevel% neq 0 (
  echo [خطأ] فشل تثبيت الحزم.
  pause
  exit /b 1
)

echo [2/3] تجهيز أيقونة التطبيق...
if not exist "assets\icon.ico" (
  powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "Add-Type -AssemblyName System.Drawing; $b=New-Object System.Drawing.Bitmap 256,256; $g=[System.Drawing.Graphics]::FromImage($b); $g.Clear([System.Drawing.Color]::FromArgb(29,78,216)); $p=New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White); $pts=@([System.Drawing.Point]::new(146,36),[System.Drawing.Point]::new(86,134),[System.Drawing.Point]::new(132,134),[System.Drawing.Point]::new(112,186),[System.Drawing.Point]::new(112,174),[System.Drawing.Point]::new(84,174),[System.Drawing.Point]::new(128,224),[System.Drawing.Point]::new(172,174),[System.Drawing.Point]::new(144,174),[System.Drawing.Point]::new(168,108),[System.Drawing.Point]::new(126,108)); $g.FillPolygon($p,$pts); $b.Save('assets/icon.png',[System.Drawing.Imaging.ImageFormat]::Png); $h=$b.GetHicon(); $i=[System.Drawing.Icon]::FromHandle($h); $fs=[System.IO.File]::OpenWrite('assets/icon.ico'); $i.Save($fs); $fs.Close(); $i.Dispose(); $g.Dispose(); $b.Dispose()"
)

echo [3/3] بناء ملف التثبيت لويندوز 64-بت (NSIS + Portable)...
call npm run build:win
if %errorlevel% neq 0 (
  echo [خطأ] فشل البناء.
  pause
  exit /b 1
)

echo.
echo [تم بنجاح!] ستجد ملفات التثبيت داخل المجلد: release\
start "" "release"
pause
