# Robo Pak Abu - one-call port probe for start.bat (Windows PowerShell 5.1, no admin).
# Prints exactly one line:
#   FOUND <port>   this folder's build of Robo Pak Abu already answers on that port
#   STALE <port>   an OLD build of Robo Pak Abu answers there (its server window is still open)
#   FREE <port>    nothing there, the port can be used
#   BUSY           8080, 8081 and 8082 are all used by something else
#   PSLIMITED      PowerShell cannot open a socket on this PC (policy)
# With -Port N -Wait S it waits up to S seconds for the game to answer on N and prints UP or DOWN.
param(
  [string]$Root = (Join-Path (Split-Path -Parent $PSScriptRoot) 'app'),
  [int]$Port = 0,
  [int]$Wait = 0
)
$ErrorActionPreference = 'Stop'
$Ports = @(8080, 8081, 8082)

function Get-Page([int]$p) {
  try {
    $req = [System.Net.HttpWebRequest]::Create("http://127.0.0.1:$p/")
    $req.Timeout = 1500
    $req.ReadWriteTimeout = 1500
    $req.Proxy = $null
    $resp = $req.GetResponse()
    try {
      $sr = New-Object System.IO.StreamReader($resp.GetResponseStream(), [System.Text.Encoding]::UTF8)
      return $sr.ReadToEnd()
    } finally {
      $resp.Close()
    }
  } catch {
    return $null
  }
}

# The hashed file names in index.html change with every build, so they identify the build.
function Get-BuildKey([string]$html) {
  $m = [regex]::Matches($html, 'assets/[A-Za-z0-9_.\-]+\.(js|css)')
  return (($m | ForEach-Object { $_.Value } | Sort-Object -Unique) -join ',')
}

function Test-Bindable([int]$p) {
  $l = $null
  try {
    $l = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $p)
    $l.Start()
    $l.Stop()
    return 'yes'
  } catch {
    $e = $_.Exception
    while ($e -ne $null) {
      if ($e -is [System.Net.Sockets.SocketException]) { return 'no' }
      $e = $e.InnerException
    }
    return 'limited'
  }
}

try {
  if ($Port -gt 0) {
    $until = [DateTime]::UtcNow.AddSeconds($Wait)
    do {
      $html = Get-Page $Port
      if ($html -ne $null -and $html -match 'Robo Pak Abu') { Write-Output 'UP'; exit 0 }
      Start-Sleep -Milliseconds 500
    } while ([DateTime]::UtcNow -lt $until)
    Write-Output 'DOWN'
    exit 0
  }

  $localKey = $null
  $indexPath = Join-Path $Root 'index.html'
  if (Test-Path -LiteralPath $indexPath -PathType Leaf) {
    $localKey = Get-BuildKey ([System.IO.File]::ReadAllText($indexPath, [System.Text.Encoding]::UTF8))
  }

  $free = $null
  $stale = $null
  foreach ($p in $Ports) {
    $html = Get-Page $p
    if ($html -ne $null -and $html -match 'Robo Pak Abu') {
      if ($localKey -and (Get-BuildKey $html) -ne $localKey) {
        if ($stale -eq $null) { $stale = $p }
        continue
      }
      Write-Output "FOUND $p"
      exit 0
    }
    if ($free -eq $null) {
      $b = Test-Bindable $p
      if ($b -eq 'limited') { Write-Output 'PSLIMITED'; exit 0 }
      if ($b -eq 'yes') { $free = $p }
    }
  }
  if ($stale -ne $null) { Write-Output "STALE $stale"; exit 0 }
  if ($free -ne $null) { Write-Output "FREE $free"; exit 0 }
  Write-Output 'BUSY'
} catch {
  Write-Output 'PSLIMITED'
}
