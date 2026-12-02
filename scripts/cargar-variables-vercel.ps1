# Auditoria A11 - Carga en Vercel las variables que necesita la app en produccion.
# Lee los valores de TU archivo .env.local (no los muestra en pantalla) y crea ademas un
# CRON_SECRET aleatorio nuevo. Requiere haber hecho antes `vercel login` y `vercel link`.
# Uso (desde cualquier carpeta):
#   powershell -ExecutionPolicy Bypass -File ".\scripts\cargar-variables-vercel.ps1"
# Volver a ejecutarlo reemplaza los valores (--force); el CRON_SECRET cambia cada vez.
# (Sin tildes a proposito: PowerShell 5.1 lee los .ps1 sin BOM como ANSI.)

# La CLI de Vercel escribe avisos en stderr; no deben detener el script.
$ErrorActionPreference = "Continue"

$raiz = Split-Path -Parent $PSScriptRoot
$archivo = Join-Path $raiz ".env.local"
if (-not (Test-Path $archivo)) { Write-Host "No encuentro .env.local en $raiz"; exit 1 }
if (-not (Test-Path (Join-Path $raiz ".vercel\project.json"))) { Write-Host "La carpeta no esta enlazada a Vercel (falta vercel link)"; exit 1 }
Set-Location $raiz  # vercel usa el proyecto enlazado en esta carpeta

# Se llama a vercel.cmd (no al atajo vercel.ps1) para que los avisos no se vuelvan errores.
$vercel = (Get-Command vercel.cmd -ErrorAction SilentlyContinue).Source
if (-not $vercel) { Write-Host "No encuentro la CLI de Vercel (npm i -g vercel)"; exit 1 }

# 1) Leer .env.local (NOMBRE=valor), quitando espacios y comillas.
$valores = @{}
foreach ($linea in Get-Content $archivo) {
  if ($linea -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$') {
    $valores[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
  }
}

# 2) CRON_SECRET nuevo: 32 bytes aleatorios en hexadecimal (64 caracteres).
$bytes = New-Object byte[] 32
(New-Object System.Security.Cryptography.RNGCryptoServiceProvider).GetBytes($bytes)
$valores["CRON_SECRET"] = ($bytes | ForEach-Object { $_.ToString("x2") }) -join ""

# 3) Subir a Vercel (produccion y vistas previas). Las privadas se guardan como "Sensitive".
$nombres = @(
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "DEMO_PASSWORD",
  "AUTH_SECRET",
  "CRON_SECRET"
)
$errores = 0
foreach ($nombre in $nombres) {
  $valor = $valores[$nombre]
  if ([string]::IsNullOrWhiteSpace($valor)) { Write-Host "FALTA  $nombre (esta vacio en .env.local)"; $errores++; continue }
  $tipo = if ($nombre -like "NEXT_PUBLIC_*") { "--no-sensitive" } else { "--sensitive" }
  $salida = & $vercel env add $nombre --environment production,preview --value $valor $tipo --force --yes 2>&1 | Out-String
  if ($LASTEXITCODE -eq 0) {
    Write-Host "OK     $nombre"
  } else {
    $errores++
    # Se muestra el motivo, pero con el valor tapado por si la CLI lo repitiera.
    $motivo = ($salida -replace [regex]::Escape($valor), "***").Trim()
    Write-Host "ERROR  $nombre"
    Write-Host ($motivo -split "`n" | Select-Object -Last 4 | Out-String)
  }
}

if ($errores -eq 0) { Write-Host "`nListo: 6 variables cargadas en Vercel. Avisa a Claude." } else { Write-Host "`nHubo $errores problema(s). Copia este mensaje para Claude (no contiene claves)." }
