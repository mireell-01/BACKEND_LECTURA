# Convierte las portadas SVG en imágenes WebP para assets/portadas (usa Edge sin ventana y Python con Pillow).
# Uso: powershell -File scripts/arte/render-portadas.ps1
# Edge escribe avisos en stderr que no son errores.
$ErrorActionPreference = 'Continue'
$raiz = Split-Path (Split-Path $PSScriptRoot)
$tmp = Join-Path $env:TEMP 'lectoaventura-portadas'
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
python (Join-Path $PSScriptRoot 'portadas.py') $tmp
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
Get-ChildItem "$tmp\*.svg" | ForEach-Object {
    $png = $_.FullName -replace '\.svg$', '.png'
    $html = $_.FullName -replace '\.svg$', '.html'
    $svg = Get-Content -Raw -Encoding UTF8 $_.FullName
    $doc = "<!doctype html><html><head><meta charset='utf-8'><style>html,body{margin:0;overflow:hidden}svg{display:block;width:1200px;height:800px}</style></head><body>$svg</body></html>"
    [IO.File]::WriteAllText($html, $doc, (New-Object Text.UTF8Encoding($false)))
    if (Test-Path $png) { Remove-Item $png }
    & $edge --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 '--window-size=1200,800' "--screenshot=$png" ('file:///' + ($html -replace '\\', '/')) 2>$null | Out-Null
    for ($i = 0; $i -lt 30 -and -not (Test-Path $png); $i++) { Start-Sleep -Milliseconds 300 }
}
$destino = Join-Path $raiz 'assets\portadas'
New-Item -ItemType Directory -Force -Path $destino | Out-Null
python -c "import glob,os,sys; from PIL import Image; [Image.open(p).convert('RGB').save(os.path.join(sys.argv[1], os.path.basename(p)[:-4] + '.webp'), 'WEBP', quality=86, method=6) for p in glob.glob(os.path.join(sys.argv[2], '*.png'))]" $destino $tmp
"Portadas listas en $destino"

