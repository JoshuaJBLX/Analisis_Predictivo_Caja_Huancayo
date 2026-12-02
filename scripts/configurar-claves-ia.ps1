# Auditoria A12 - Configura las claves de IA generativa (OpenRouter y Google AI Studio / Gemini).
# Pide cada clave SIN mostrarla en pantalla, comprueba que funciona con el proveedor,
# la guarda en TU .env.local (para la laptop) y la sube a Vercel como "Sensitive"
# (para la pagina publicada). Nunca imprime la clave.
# Uso (desde cualquier carpeta):
#   powershell -ExecutionPolicy Bypass -File ".\scripts\configurar-claves-ia.ps1"
# Si dejas una clave vacia (solo Enter), ese proveedor se salta y no se cambia nada de el.
# Despues hay que volver a publicar la pagina para que Vercel use las claves nuevas.
# (Sin tildes a proposito: PowerShell 5.1 lee los .ps1 sin BOM como ANSI.)

$ErrorActionPreference = "Continue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$raiz = Split-Path -Parent $PSScriptRoot
$archivo = Join-Path $raiz ".env.local"
if (-not (Test-Path $archivo)) { Write-Host "No encuentro .env.local en $raiz"; exit 1 }
Set-Location $raiz
$vercel = (Get-Command vercel.cmd -ErrorAction SilentlyContinue).Source
$enlazado = Test-Path (Join-Path $raiz ".vercel\project.json")

function Leer-Clave([string]$texto) {
  $segura = Read-Host -AsSecureString $texto
  $puntero = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($segura)
  try { return ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($puntero)).Trim() }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($puntero) }
}

function Probar-OpenRouter([string]$clave) {
  try {
    $null = Invoke-RestMethod -Uri "https://openrouter.ai/api/v1/key" -Headers @{ Authorization = "Bearer $clave" } -TimeoutSec 20
    return $true
  } catch { return $false }
}

# Devuelve "" si Google acepta la clave; si no, el motivo (codigo HTTP y mensaje de Google, sin la clave).
function Probar-Gemini([string]$clave) {
  try {
    $null = Invoke-RestMethod -Uri "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1" -Headers @{ "x-goog-api-key" = $clave } -TimeoutSec 20
    return ""
  } catch {
    $motivo = $_.Exception.Message
    try {
      $respuesta = $_.Exception.Response
      if ($respuesta) {
        $lector = New-Object IO.StreamReader($respuesta.GetResponseStream())
        $cuerpo = $lector.ReadToEnd() | ConvertFrom-Json
        $motivo = "HTTP $([int]$respuesta.StatusCode): $($cuerpo.error.message)"
      }
    } catch { }
    return ($motivo -replace [regex]::Escape($clave), "***")
  }
}

Write-Host ""
Write-Host "Pega cada clave y pulsa Enter. No se vera mientras la pegas (es normal)."
Write-Host "Para saltar un proveedor, deja vacio y pulsa Enter."
Write-Host ""

$claves = [ordered]@{}

$or = Leer-Clave "1) Clave de OpenRouter (empieza con sk-or-)"
if ($or) {
  if ($or -notlike "sk-or-*") { Write-Host "   AVISO  No parece una clave de OpenRouter (deberia empezar con sk-or-). Se omite." }
  elseif (Probar-OpenRouter $or) { Write-Host "   OK     OpenRouter acepto la clave"; $claves["OPENROUTER_API_KEY"] = $or }
  else { Write-Host "   ERROR  OpenRouter rechazo la clave (revisa que este completa y activa). Se omite." }
} else { Write-Host "   (OpenRouter se salta)" }

# Google AI Studio entrega claves en mas de un formato (las antiguas empiezan con AIza y
# miden 39 caracteres; las nuevas son mas largas). No se exige un prefijo: decide Google.
$ge = Leer-Clave "2) Clave de Google AI Studio / Gemini"
if ($ge) {
  if ($ge -match "\s") { Write-Host "   AVISO  La clave tiene espacios o saltos de linea; copiala de nuevo. Se omite." }
  else {
    $motivo = Probar-Gemini $ge
    if (-not $motivo) { Write-Host "   OK     Google acepto la clave"; $claves["GEMINI_API_KEY"] = $ge }
    else { Write-Host "   ERROR  Google rechazo la clave. Motivo: $motivo. Se omite." }
  }
} else { Write-Host "   (Gemini se salta)" }

if ($claves.Count -eq 0) { Write-Host "`nNo se guardo ninguna clave."; exit 1 }

# Guardar en .env.local (UTF-8 sin BOM, CRLF), reemplazando la linea NOMBRE= si existe.
$lineas = [System.Collections.Generic.List[string]](Get-Content -Path $archivo -Encoding UTF8)
foreach ($nombre in $claves.Keys) {
  $i = -1
  for ($j = 0; $j -lt $lineas.Count; $j++) { if ($lineas[$j] -match "^\s*$nombre\s*=") { $i = $j; break } }
  if ($i -ge 0) { $lineas[$i] = "$nombre=$($claves[$nombre])" } else { $lineas.Add("$nombre=$($claves[$nombre])") }
}
[IO.File]::WriteAllText($archivo, (($lineas -join "`r`n") + "`r`n"), (New-Object Text.UTF8Encoding($false)))
Write-Host "`nGuardadas en .env.local: $($claves.Keys -join ', ')"

# Subir a Vercel (produccion y vistas previas) como Sensitive.
if (-not $vercel -or -not $enlazado) {
  Write-Host "No pude subirlas a Vercel (falta la CLI o el enlace del proyecto). Avisa a Claude."
  exit 1
}
$errores = 0
foreach ($nombre in $claves.Keys) {
  $null = & $vercel env add $nombre --environment production,preview --value $claves[$nombre] --sensitive --force --yes 2>&1
  if ($LASTEXITCODE -eq 0) { Write-Host "OK     $nombre subida a Vercel" } else { Write-Host "ERROR  $nombre no se pudo subir a Vercel"; $errores++ }
}

if ($errores -eq 0) { Write-Host "`nListo. Avisa a Claude para volver a publicar la pagina con las claves nuevas." }
else { Write-Host "`nHubo $errores problema(s) al subir a Vercel. Copia este mensaje para Claude (no contiene claves)." }
