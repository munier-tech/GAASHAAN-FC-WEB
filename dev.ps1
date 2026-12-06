# GAASHAAN FOOTBALL CLUB - local development launcher
# Starts the Go API backend and the Vite frontend in separate windows.
# Usage:  powershell -ExecutionPolicy Bypass -File .\dev.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"

Write-Host "Starting backend (Go API) on http://localhost:8088 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$backend'; go run ./cmd/server"

Write-Host "Starting frontend (Vite) on http://localhost:5174 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$frontend'; npm run dev"

Write-Host ""
Write-Host "Backend:  http://localhost:8088  (health: /healthz)" -ForegroundColor Green
Write-Host "Frontend: http://localhost:5174" -ForegroundColor Green
Write-Host "Both run in their own window. Close each window to stop that server." -ForegroundColor DarkGray