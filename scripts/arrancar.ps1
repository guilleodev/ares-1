# Arranca ARES-1 entero. Se lanza con doble clic en arrancar.bat.
Set-Location (Split-Path $PSScriptRoot -Parent)

function Stop-ConError($mensaje) { Write-Host "`n$mensaje" -ForegroundColor Red; exit 1 }
function Show-Paso($mensaje) { Write-Host "`n> $mensaje" -ForegroundColor Cyan }

function Get-Ajuste($nombre, $porDefecto) {
    $linea = Get-Content .env -Encoding UTF8 | Where-Object { $_ -match "^\s*$nombre\s*=" } | Select-Object -Last 1
    $valor = if ($linea) { ($linea -split '=', 2)[1].Trim() }
    if ($valor) { $valor } else { $porDefecto }
}

function Set-Ajuste($nombre, $valor) {
    $lineas = @(Get-Content .env -Encoding UTF8 | Where-Object { $_ -notmatch "^\s*$nombre\s*=" }) + "$nombre=$valor"
    [IO.File]::WriteAllLines((Join-Path (Get-Location) '.env'), [string[]]$lineas)
}

function Test-Clave($clave) {
    try {
        Invoke-RestMethod "$webui/api/models" -Headers @{ Authorization = "Bearer $clave" } | Out-Null
        $true
    } catch { $false }
}

Show-Paso 'Comprobando Docker'
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Stop-ConError 'No encuentro Docker. Instala Docker Desktop.' }
docker info *> $null
if ($LASTEXITCODE -ne 0) {
    $escritorio = "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
    if (-not (Test-Path $escritorio)) { Stop-ConError 'Docker no responde. Abre Docker Desktop y vuelve a intentarlo.' }
    Write-Host 'Abriendo Docker Desktop...'
    Start-Process $escritorio
    for ($i = 0; $i -lt 60; $i++) {
        Start-Sleep 3
        docker info *> $null
        if ($LASTEXITCODE -eq 0) { break }
    }
    if ($LASTEXITCODE -ne 0) { Stop-ConError 'Docker Desktop no ha terminado de arrancar. Vuelve a intentarlo.' }
}

if (-not (Test-Path .env)) { Copy-Item .env.example .env }
$puertoWebui = Get-Ajuste 'OPENWEBUI_PORT' '3000'
$webui = "http://localhost:$puertoWebui"
$consola = "http://localhost:$(Get-Ajuste 'APP_PORT' '8080')"

# Otro contenedor ajeno al proyecto ocupando el puerto de Open WebUI
$ocupantes = @(docker ps --filter "publish=$puertoWebui" --format '{{.Names}}' | Where-Object { $_ -notlike 'ares-1-*' })
foreach ($otro in $ocupantes) {
    Write-Host "`nEl contenedor '$otro' está usando el puerto $puertoWebui." -ForegroundColor Yellow
    if ((Read-Host '¿Pararlo y quitar su arranque automático? No se borra nada (s/n)') -ne 's') {
        Stop-ConError "Libera el puerto $puertoWebui o cambia OPENWEBUI_PORT en .env."
    }
    docker update --restart=no $otro | Out-Null
    docker stop $otro | Out-Null
}

# TextGen: si está apagado y se sabe dónde está, se abre con la API y el modelo
function Test-TextGen {
    try { Invoke-RestMethod 'http://127.0.0.1:5000/v1/models' -TimeoutSec 3 | Out-Null; $true } catch { $false }
}
$textgen = Get-Ajuste 'TEXTGEN_DIR' ''
$modelo = Get-Ajuste 'TEXTGEN_MODELO' ''
if ($textgen -and -not (Test-TextGen)) {
    Show-Paso "Abriendo TextGen con $modelo"
    $lanzador = Join-Path $textgen 'textgen.bat'
    if (-not (Test-Path $lanzador)) { Stop-ConError "No encuentro $lanzador. Revisa TEXTGEN_DIR en .env." }
    $opciones = '--nowebui --ctx-size 16384'
    if ($modelo) { $opciones += " --model `"$modelo`"" }
    Start-Process cmd -ArgumentList "/c `"`"$lanzador`" $opciones`"" -WindowStyle Minimized
    for ($i = 0; $i -lt 100 -and -not (Test-TextGen); $i++) { Start-Sleep 3 }
    if (-not (Test-TextGen)) { Stop-ConError 'TextGen no responde en el puerto 5000. Mira su ventana.' }
}

Show-Paso 'Levantando Open WebUI, la voz y la consola'
docker compose up -d
if ($LASTEXITCODE -ne 0) { Stop-ConError 'Docker Compose ha fallado. Revisa el mensaje de arriba.' }

Show-Paso 'Esperando a Open WebUI (la primera vez tarda varios minutos)'
$listo = $false
for ($i = 0; $i -lt 200 -and -not $listo; $i++) {
    try { Invoke-RestMethod "$webui/health" -TimeoutSec 5 | Out-Null; $listo = $true }
    catch { Start-Sleep 3 }
}
if (-not $listo) { Stop-ConError 'Open WebUI no responde. Mira los registros con: docker compose logs open-webui' }

$clave = Get-Ajuste 'OWUI_KEY' ''
if (-not ($clave -and (Test-Clave $clave)) -and (Get-Ajuste 'WEBUI_AUTH' 'true') -eq 'false') {
    Show-Paso 'Generando la clave de API'
    $sesion = Invoke-RestMethod "$webui/api/v1/auths/signin" -Method Post -ContentType 'application/json' -Body '{"email":"","password":""}'
    $clave = (Invoke-RestMethod "$webui/api/v1/auths/api_key" -Method Post -Headers @{ Authorization = "Bearer $($sesion.token)" }).api_key
    if (-not $clave) { Stop-ConError 'No se ha podido generar la clave de API.' }
    Set-Ajuste 'OWUI_KEY' $clave
    docker compose up -d
}
if (-not ($clave -and (Test-Clave $clave))) {
    Write-Host "`nSolo la primera vez: hace falta tu clave de Open WebUI." -ForegroundColor Yellow
    Write-Host '  1. Crea tu cuenta o entra en la ventana que se abre.'
    Write-Host '  2. Ve a Ajustes -> Cuenta -> Claves de API y genera una.'
    Start-Process $webui
    $clave = "$(Read-Host '  3. Pega aquí la clave y pulsa Intro')".Trim()
    if (-not ($clave -and (Test-Clave $clave))) { Stop-ConError 'La clave no es válida. Vuelve a ejecutar arrancar.bat.' }
    Set-Ajuste 'OWUI_KEY' $clave
    docker compose up -d
}

Show-Paso 'Cargando documentos y modelo ARES'
docker compose run --rm configurar
if ($LASTEXITCODE -ne 0) {
    Write-Host "`nNo se ha podido configurar ARES. Comprueba que TextGen (o tu programa) tiene un modelo cargado y vuelve a ejecutar arrancar.bat." -ForegroundColor Yellow
}

# Open WebUI no ve un modelo recién creado hasta que se vuelve a pedir la lista
Test-Clave $clave | Out-Null

Show-Paso 'Configurando la voz'
docker compose run --rm configurar-voz
if ($LASTEXITCODE -ne 0) {
    Write-Host "`nLa voz no ha quedado configurada; el chat escrito funciona igual." -ForegroundColor Yellow
}

Show-Paso "Abriendo la consola en $consola"
Start-Process $consola
