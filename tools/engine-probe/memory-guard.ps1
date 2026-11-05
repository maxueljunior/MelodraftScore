# Stops the parity-build container if the host runs short of memory, and logs what it saw.
# The container's progress stays in the parity-ms volume and ccache, so a stop loses little.
# Usage: powershell -File tools/engine-probe/memory-guard.ps1 <logFile> [minAvailableMB] [minCommitFreeMB]
# Pass absolute paths: this runs from whatever folder the shell happens to be in.
param([string]$Log, [int]$MinMB = 900, [int]$MinCommitMB = 1000)
$seen = $false
while ($true) {
    $available = [int](Get-Counter '\Memory\Available MBytes').CounterSamples.CookedValue
    $running = (docker ps --filter 'name=^parity-build$' --format '{{.Names}}') -eq 'parity-build'
    if ($running) { $seen = $true }
    # The commit limit is what ends processes on this machine, and it can run out with RAM still available.
    $commitFree = [int]((Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory / 1024)
    "$(Get-Date -Format HH:mm:ss) available=$available commitFree=$commitFree running=$running" | Add-Content $Log
    if ($seen -and -not $running) { 'build container gone, guard exiting' | Add-Content $Log; break }
    if ($running -and ($available -lt $MinMB -or $commitFree -lt $MinCommitMB)) {
        "available $available MB (min $MinMB), commit free $commitFree MB (min $MinCommitMB): stopping parity-build" | Add-Content $Log
        docker stop parity-build | Out-Null
        break
    }
    Start-Sleep -Seconds 20
}
