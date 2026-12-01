$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) {
  throw "未找到 C# 编译器：$csc"
}

$tmpLogo = Join-Path $env:TEMP "zhantu-logo-gen.exe"
& $csc /nologo /utf8output /out:$tmpLogo /reference:System.Drawing.dll "scripts\LogoGenerator.cs"
& $tmpLogo "assets"
Remove-Item $tmpLogo -Force

& $csc /nologo /utf8output /target:winexe /win32icon:"assets\zhantu.ico" `
  /out:"战图.exe" `
  /reference:System.Drawing.dll /reference:System.Windows.Forms.dll `
  "launcher\ZhantuLauncher.cs"

Write-Host "已生成桌面启动程序：$root\战图.exe"
