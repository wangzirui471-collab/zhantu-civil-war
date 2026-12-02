$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) {
  throw "未找到 C# 编译器：$csc"
}

$tmpDir = Join-Path $root ".tmp-build"
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null
$env:TEMP = $tmpDir
$env:TMP = $tmpDir

$tmpIco = Join-Path $tmpDir "zhantu-ico-gen.exe"
$tmpLeaders = Join-Path $tmpDir "zhantu-leaders-gen.exe"

& $csc /nologo /utf8output /out:$tmpIco /reference:System.Drawing.dll "scripts\IcoFromPng.cs"
if (Test-Path "assets\zhantu-logo.png") {
  & $tmpIco "assets\zhantu-logo.png" "assets\zhantu.ico"
} elseif (Test-Path "assets\zhantu-logo-charge.png") {
  Copy-Item "assets\zhantu-logo-charge.png" "assets\zhantu-logo.png" -Force
  & $tmpIco "assets\zhantu-logo.png" "assets\zhantu.ico"
}

& $csc /nologo /utf8output /out:$tmpLeaders /reference:System.Drawing.dll "scripts\LeaderPortraitGenerator.cs"
& $tmpLeaders "assets\leaders"

& $csc /nologo /utf8output /target:winexe /platform:x64 /win32icon:"assets\zhantu.ico" `
  /out:"战图.exe" `
  /reference:System.Drawing.dll /reference:System.Windows.Forms.dll `
  /reference:"launcher\lib\Microsoft.Web.WebView2.Core.dll" `
  /reference:"launcher\lib\Microsoft.Web.WebView2.WinForms.dll" `
  "launcher\ZhantuLauncher.cs"

Remove-Item $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "已生成原生全屏游戏程序：$root\战图.exe"
