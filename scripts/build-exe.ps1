$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) {
  throw "未找到 C# 编译器：$csc"
}

$tmpLogo = Join-Path $env:TEMP "zhantu-logo-gen.exe"
$tmpLeaders = Join-Path $env:TEMP "zhantu-leaders-gen.exe"
& $csc /nologo /utf8output /out:$tmpLogo /reference:System.Drawing.dll "scripts\LogoGenerator.cs"
& $tmpLogo "assets"
& $csc /nologo /utf8output /out:$tmpLeaders /reference:System.Drawing.dll "scripts\LeaderPortraitGenerator.cs"
& $tmpLeaders "assets\leaders"
Remove-Item $tmpLogo,$tmpLeaders -Force

& $csc /nologo /utf8output /target:winexe /platform:x64 /win32icon:"assets\zhantu.ico" `
  /out:"战图.exe" `
  /reference:System.Drawing.dll /reference:System.Windows.Forms.dll `
  /reference:"launcher\lib\Microsoft.Web.WebView2.Core.dll" `
  /reference:"launcher\lib\Microsoft.Web.WebView2.WinForms.dll" `
  "launcher\ZhantuLauncher.cs"

Write-Host "已生成原生全屏游戏程序：$root\战图.exe"
