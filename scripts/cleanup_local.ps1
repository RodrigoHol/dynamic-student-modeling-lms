param(
    [switch]$PruneDocker
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$ComposeFile = Join-Path $RepoRoot "deploy\docker-compose.yml"

Write-Host "== Limpieza segura del workspace (preservando todos los .md) ==" -ForegroundColor Cyan

# 1. Datasets sintéticos generados (conserva README.md)
$SyntheticDir = Join-Path $RepoRoot "data\synthetic"
if (Test-Path $SyntheticDir) {
    Get-ChildItem -Path $SyntheticDir -Filter "*.jsonl" -File | ForEach-Object {
        Remove-Item $_.FullName -Force
        Write-Host "  [del] $($_.FullName)"
    }
}

# 2. Resultados experimentales generados (conserva .gitkeep y cualquier .md)
$ResultsDir = Join-Path $RepoRoot "experiments\results"
if (Test-Path $ResultsDir) {
    Get-ChildItem -Path $ResultsDir -Force | Where-Object {
        $_.Name -ne ".gitkeep" -and $_.Extension -ne ".md"
    } | ForEach-Object {
        Remove-Item $_.FullName -Recurse -Force
        Write-Host "  [del] $($_.FullName)"
    }
}

# 3. Artefactos de build y cachés locales (sin tocar .venv ni node_modules ni .md)
$TempDirs = @(
    (Join-Path $RepoRoot "frontend\dashboard\dist"),
    (Join-Path $RepoRoot ".pytest_cache"),
    (Join-Path $RepoRoot ".ruff_cache")
)
foreach ($Dir in $TempDirs) {
    if (Test-Path $Dir) {
        Remove-Item $Dir -Recurse -Force
        Write-Host "  [del] $Dir"
    }
}

Get-ChildItem -Path $RepoRoot -Directory -Recurse -Force -ErrorAction SilentlyContinue |
    Where-Object {
        $_.Name -eq "__pycache__" -and $_.FullName -notmatch "\\(\.venv|node_modules|\.git)\\"
    } |
    ForEach-Object {
        Remove-Item $_.FullName -Recurse -Force
        Write-Host "  [del] $($_.FullName)"
    }

if ($PruneDocker) {
    Write-Host "`n== Limpieza de Docker ==" -ForegroundColor Cyan
    docker compose -f $ComposeFile --profile observability --profile tools --profile replay down -v
    docker builder prune -af
    docker image prune -af
    Write-Host "`nRecuerda: si WSL2/Docker Desktop sigue ocupando mucho espacio en disco, ejecuta en PowerShell (Admin):" -ForegroundColor Yellow
    Write-Host "  wsl --shutdown"
    Write-Host "  Optimize-VHD -Path `"$env:LOCALAPPDATA\Docker\wsl\disk\docker_data.vhdx`" -Mode Full"
}

Write-Host "`n[OK] Limpieza finalizada." -ForegroundColor Green
