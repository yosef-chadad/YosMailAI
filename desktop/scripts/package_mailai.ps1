$ErrorActionPreference = 'Stop'

$desktopRoot = Split-Path $PSScriptRoot -Parent
$repoRoot = Split-Path $desktopRoot -Parent
$buildDir = Join-Path $desktopRoot 'build'
$payloadDir = Join-Path $buildDir 'payload'
$pyRuntime = Join-Path $payloadDir 'python'
$releaseDir = Join-Path $buildDir 'release'
$downloadsDir = Join-Path $repoRoot 'public\downloads'

New-Item -ItemType Directory -Force $buildDir, $payloadDir, $pyRuntime, $releaseDir, $downloadsDir | Out-Null

# 1. Reuse or fetch Python 3.11.9 embeddable amd64
$pyZip = Join-Path $buildDir 'python-3.11.9-embed-amd64.zip'
$cachedTranslatorPy = 'C:\Users\yosi\Documents\Antigravity\פרוייקטים\LiveScreenTranslator\desktop\build\python-3.11.9-embed-amd64.zip'
if (-not (Test-Path $pyZip)) {
    if (Test-Path $cachedTranslatorPy) {
        Copy-Item $cachedTranslatorPy $pyZip -Force
    } else {
        Write-Host 'Downloading Python 3.11.9 embeddable runtime...'
        Invoke-WebRequest 'https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip' -OutFile $pyZip
    }
}
if (-not (Test-Path (Join-Path $pyRuntime 'python.exe'))) {
    Expand-Archive $pyZip -DestinationPath $pyRuntime -Force
}

Set-Content -Encoding ascii (Join-Path $pyRuntime 'python311._pth') "python311.zip`n.`n..`nLib/site-packages`nimport site`n"

$sitePackages = Join-Path $pyRuntime 'Lib\site-packages'
if (-not (Test-Path (Join-Path $sitePackages 'playwright'))) {
    Write-Host 'Installing Playwright runtime into embedded Python...'
    python -m pip install --disable-pip-version-check --only-binary=:all: --python-version 3.11 --platform win_amd64 --target $sitePackages playwright
    if ($LASTEXITCODE -ne 0) { throw 'Playwright pip install failed' }
}

# 2. Copy clean Python modules & icons into payload root
foreach ($f in @('mailai.py', 'bot.py', 'thread_guard.py', 'web_reader.py', 'MailAI.exe.config', 'icon.ico', 'logo.png')) {
    Copy-Item (Join-Path $desktopRoot $f) $payloadDir -Force
}

# 3. Compile MailAI.exe & SetupWizard.exe using .NET 4.8 csc.exe
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { throw "csc.exe not found at $csc" }

Write-Host 'Compiling MailAI.exe...'
& $csc /nologo /target:winexe /platform:x64 /optimize+ `
    "/out:$payloadDir\MailAI.exe" `
    "/win32icon:$desktopRoot\icon.ico" `
    "/win32manifest:$desktopRoot\app.manifest" `
    "/resource:$desktopRoot\icon.ico,icon.ico" `
    "/resource:$desktopRoot\logo.png,logo.png" `
    /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.Security.dll /reference:System.Web.Extensions.dll `
    "$desktopRoot\MailAI.cs" "$desktopRoot\AssemblyInfo.cs"
if ($LASTEXITCODE -ne 0) { throw 'MailAI.cs compilation failed' }

Write-Host 'Compiling SetupWizard.exe...'
& $csc /nologo /target:winexe /platform:x64 /optimize+ `
    "/out:$buildDir\SetupWizard.exe" `
    "/win32icon:$desktopRoot\icon.ico" `
    "/win32manifest:$desktopRoot\app.manifest" `
    "/resource:$desktopRoot\icon.ico,icon.ico" `
    "/resource:$desktopRoot\logo.png,logo.png" `
    /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll `
    "$desktopRoot\SetupWizard.cs"
if ($LASTEXITCODE -ne 0) { throw 'SetupWizard.cs compilation failed' }

# 4. Run Python unit tests, layout smoke tests & isolated Python runtime self-test
Write-Host 'Running MailAI Python unit tests...'
Push-Location $desktopRoot
python -m unittest discover -s . -p 'test_*.py'
if ($LASTEXITCODE -ne 0) { Pop-Location; throw 'Unit tests failed' }
Pop-Location

$tmpData = Join-Path $buildDir 'smoke_data'
$shotDir = Join-Path $buildDir 'layout-screenshots'
New-Item -ItemType Directory -Force $tmpData, $shotDir | Out-Null
$env:MAILAI_DATA = $tmpData
$env:MAILAI_SETUP_STAGE = '1'
$intentB64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('{"activation_mode":"code","trigger_code":"0101","address":"demo.bot@gmail.com","allowed_sender":""}'))
$p = Start-Process (Join-Path $payloadDir 'MailAI.exe') -ArgumentList "--setup $intentB64 --layout-test `"$shotDir`"" -PassThru
if (-not $p.WaitForExit(60000)) { $p.Kill(); throw 'Layout smoke test timed out' }
Get-Content (Join-Path $shotDir 'layout-result.json')
if ($p.ExitCode -ne 0) { throw 'MailAI.exe layout smoke test failed' }

$env:MAILAI_RUNTIME_APP = $payloadDir
& (Join-Path $pyRuntime 'python.exe') (Join-Path $desktopRoot 'runtime-self-test.py')
if ($LASTEXITCODE -ne 0) { throw 'Isolated embedded Python integration check failed' }
Remove-Item Env:MAILAI_DATA, Env:MAILAI_SETUP_STAGE, Env:MAILAI_RUNTIME_APP

# 5. Build self-extracting YosMailAI-Setup.exe: [SetupWizard.exe] + [ZipPayload] + [UInt64 len] + ["LSTPKG01"]
$zipPath = Join-Path $buildDir 'payload_mailai.zip'
$outExe = Join-Path $releaseDir 'YosMailAI-Setup.exe'
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($payloadDir, $zipPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)

$stubBytes = [System.IO.File]::ReadAllBytes((Join-Path $buildDir 'SetupWizard.exe'))
$zipLen = [int64](Get-Item $zipPath).Length
$lenBytes = [BitConverter]::GetBytes($zipLen)
$magic = [System.Text.Encoding]::ASCII.GetBytes('LSTPKG01')

$outStream = [System.IO.File]::Create($outExe)
try {
    $outStream.Write($stubBytes, 0, $stubBytes.Length)
    $zipStream = [System.IO.File]::OpenRead($zipPath)
    try { $zipStream.CopyTo($outStream) } finally { $zipStream.Dispose() }
    $outStream.Write($lenBytes, 0, $lenBytes.Length)
    $outStream.Write($magic, 0, $magic.Length)
} finally {
    $outStream.Dispose()
}
Remove-Item $zipPath -Force

# 6. Split into <= 8MB chunks for fast verified same-origin browser downloads + standalone manifest
Get-ChildItem $downloadsDir -Filter 'MailAI.part*' -ErrorAction SilentlyContinue | Remove-Item -Force
Get-ChildItem $downloadsDir -Filter 'YosMailAI.part*' -ErrorAction SilentlyContinue | Remove-Item -Force

python -c "
import hashlib, json, zlib
from pathlib import Path

exe = Path(r'$outExe')
dl = Path(r'$downloadsDir')
blob = exe.read_bytes()
chunk_size = 8 * 1024 * 1024
parts = []
for idx, at in enumerate(range(0, len(blob), chunk_size), 1):
    chunk = blob[at:at+chunk_size]
    name = f'YosMailAI.part{idx}'
    (dl / name).write_bytes(chunk)
    parts.append({'name': name, 'bytes': len(chunk), 'sha256': hashlib.sha256(chunk).hexdigest()})

manifest = {
    'version': '1.6.0',
    'format': 'sfx-dark-wizard',
    'name': 'YosMailAI-Setup.exe',
    'bytes': len(blob),
    'sha256': hashlib.sha256(blob).hexdigest(),
    'crc32': zlib.crc32(blob) & 0xffffffff,
    'parts': parts,
}
(dl / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
(Path(r'$releaseDir') / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
print('Built YosMailAI-Setup.exe:', len(blob), 'bytes across', len(parts), 'parts')
"
if ($LASTEXITCODE -ne 0) { throw 'Packaging manifest failed' }
