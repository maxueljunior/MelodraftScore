# Stops the parity-build container if the host runs short of memory, and logs what it saw.
# The container's progress stays in the parity-ms volume and ccache, so a stop loses little.
# Usage: powershell -File tools/engine-probe/memory-guard.ps1 <logFile> [minAvailableMB]
param([string]$Log, [int]$MinMB = 900)
$seen = $false
while ($true) {
    $available = [int](Get-Counter '\Memory\Available MBytes').CounterSamples.CookedValue
    $running = (docker ps --filter 'name=^parity-build$' --format '{{.Names}}') -eq 'parity-build'
    if ($running) { $seen = $true }
    "$(Get-Date -Format HH:mm:ss) available=$available running=$running" | Add-Content $Log
    if ($seen -and -not $running) { 'build container gone, guard exiting' | Add-Content $Log; break }
    if ($running -and $available -lt $MinMB) {
        "available $available MB is under $MinMB MB, stopping parity-build" | Add-Content $Log
        docker stop parity-build | Out-Null
        break
    }
    Start-Sleep -Seconds 20
}
