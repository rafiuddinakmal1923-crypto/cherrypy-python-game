# Robo Pak Abu - tiny static file server for lab PCs (Windows PowerShell 5.1, no install, no admin).
# Used by start.bat when server\miniserve.exe is not present.
#
# Why TcpListener and not HttpListener: HttpListener needs a URL reservation (admin) for most
# addresses. A TcpListener on 127.0.0.1 works for any standard account and is never reachable
# from other PCs.
#
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 -Port 8080 -Root <app folder>
param(
  [int]$Port = 8080,
  [string]$Root = (Join-Path (Split-Path -Parent $PSScriptRoot) 'app')
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $Root -PathType Container)) {
  Write-Host "App folder not found: $Root"
  exit 2
}
$RootFull = [System.IO.Path]::GetFullPath($Root).TrimEnd('\', '/')
$RootPrefix = $RootFull + [System.IO.Path]::DirectorySeparatorChar

$MimeTypes = @{
  '.html'  = 'text/html; charset=utf-8'
  '.htm'   = 'text/html; charset=utf-8'
  '.js'    = 'text/javascript; charset=utf-8'
  '.mjs'   = 'text/javascript; charset=utf-8'
  '.css'   = 'text/css; charset=utf-8'
  '.json'  = 'application/json; charset=utf-8'
  '.map'   = 'application/json; charset=utf-8'
  '.wasm'  = 'application/wasm'
  '.zip'   = 'application/zip'
  '.whl'   = 'application/zip'
  '.tar'   = 'application/x-tar'
  '.data'  = 'application/octet-stream'
  '.py'    = 'text/x-python; charset=utf-8'
  '.txt'   = 'text/plain; charset=utf-8'
  '.svg'   = 'image/svg+xml'
  '.png'   = 'image/png'
  '.jpg'   = 'image/jpeg'
  '.jpeg'  = 'image/jpeg'
  '.gif'   = 'image/gif'
  '.webp'  = 'image/webp'
  '.woff'  = 'font/woff'
  '.woff2' = 'font/woff2'
  '.ttf'   = 'font/ttf'
  '.ico'   = 'image/x-icon'
}

$Ascii = [System.Text.Encoding]::ASCII

function Send-Response($stream, [int]$code, [string]$reason, [string]$type, [long]$length, [bool]$headOnly, [byte[]]$body, [string]$cache = 'no-cache') {
  $h = "HTTP/1.1 $code $reason`r`n" +
       "Content-Type: $type`r`n" +
       "Content-Length: $length`r`n" +
       "Cache-Control: $cache`r`n" +
       "X-Content-Type-Options: nosniff`r`n" +
       "Connection: close`r`n`r`n"
  $hb = $Ascii.GetBytes($h)
  $stream.Write($hb, 0, $hb.Length)
  if (-not $headOnly -and $body -ne $null -and $body.Length -gt 0) {
    $stream.Write($body, 0, $body.Length)
  }
}

function Send-Error($stream, [int]$code, [string]$reason, [bool]$headOnly) {
  $body = $Ascii.GetBytes("$code $reason")
  Send-Response $stream $code $reason 'text/plain; charset=utf-8' $body.Length $headOnly $body
}

# Returns the full file path for a request path, or $null when it must be refused (403).
function Resolve-RequestPath([string]$rawPath) {
  $p = $rawPath
  $q = $p.IndexOfAny([char[]]@('?', '#'))
  if ($q -ge 0) { $p = $p.Substring(0, $q) }
  try { $p = [System.Uri]::UnescapeDataString($p) } catch { return $null }
  if ($p.IndexOf([char]0) -ge 0) { return $null }
  if ($p.Contains('\') -or $p.Contains(':')) { return $null }   # backslashes, drive letters, streams
  if (-not $p.StartsWith('/')) { return $null }                 # absolute-form or garbage
  foreach ($seg in $p.Split('/')) {
    if ($seg -eq '..') { return $null }
  }
  $rel = $p.TrimStart('/').Replace('/', [string][System.IO.Path]::DirectorySeparatorChar)
  try { $full = [System.IO.Path]::GetFullPath((Join-Path $RootFull $rel)) } catch { return $null }
  if ($full -ne $RootFull -and -not $full.StartsWith($RootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
    return $null
  }
  return $full
}

# Cache-Control for a file path below the app folder (relative, forward slashes, no leading slash).
#  - assets/<name>-<hash>.js|css|mjs : Vite names these after their content, so they never change
#  - pyodide/* and the other assets  : large, rarely changed: one day
#  - everything else (index.html, config.json): always check again
function Get-CacheControl([string]$rel) {
  if ($rel -match '^assets/[^/]+-[A-Za-z0-9_-]{8}\.(js|css|mjs)$') { return 'public, max-age=31536000, immutable' }
  if ($rel.StartsWith('pyodide/') -or $rel.StartsWith('assets/')) { return 'public, max-age=86400' }
  return 'no-cache'
}

# Reads the request head (up to the blank line). Returns the request line, or $null.
function Read-RequestLine($client) {
  $stream = $client.GetStream()
  $client.ReceiveTimeout = 5000
  $client.SendTimeout = 10000
  $buf = New-Object byte[] 8192
  $total = 0
  $text = ''
  while ($total -lt 16384) {
    $n = $stream.Read($buf, 0, $buf.Length)
    if ($n -le 0) { return $null }
    $total += $n
    $text += $Ascii.GetString($buf, 0, $n)
    if ($text.Contains("`r`n`r`n") -or $text.Contains("`n`n")) { break }
  }
  $eol = $text.IndexOf("`n")
  if ($eol -lt 0) { return $null }
  return $text.Substring(0, $eol).TrimEnd("`r")
}

function Handle-Client($client) {
  $stream = $client.GetStream()
  $requestLine = Read-RequestLine $client
  if ($requestLine -eq $null) { return }
  $parts = $requestLine.Split(' ')
  if ($parts.Length -lt 2) { Send-Error $stream 400 'Bad Request' $false; return }
  $method = $parts[0].ToUpperInvariant()
  $headOnly = ($method -eq 'HEAD')
  if ($method -ne 'GET' -and $method -ne 'HEAD') { Send-Error $stream 405 'Method Not Allowed' $false; return }

  $full = Resolve-RequestPath $parts[1]
  if ($full -eq $null) { Send-Error $stream 403 'Forbidden' $headOnly; return }
  if (Test-Path -LiteralPath $full -PathType Container) {
    $full = Join-Path $full 'index.html'
  }
  if (-not (Test-Path -LiteralPath $full -PathType Leaf)) { Send-Error $stream 404 'Not Found' $headOnly; return }

  $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant()
  $type = $MimeTypes[$ext]
  if (-not $type) { $type = 'application/octet-stream' }

  $fs = [System.IO.File]::Open($full, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
  try {
    $rel = $full.Substring($RootPrefix.Length).Replace('\', '/')
    Send-Response $stream 200 'OK' $type $fs.Length $headOnly $null (Get-CacheControl $rel)
    if (-not $headOnly) {
      $chunk = New-Object byte[] 65536
      while (($n = $fs.Read($chunk, 0, $chunk.Length)) -gt 0) {
        $stream.Write($chunk, 0, $n)
      }
    }
  } finally {
    $fs.Dispose()
  }
}

function Close-Client($client) {
  try { $client.Close() } catch { }
}

$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
try {
  $listener.Start()
} catch {
  Write-Host "Could not start on port $Port (is it already in use?)."
  exit 1
}

Write-Host "Robo Pak Abu is running at http://localhost:$Port - keep this window open."

# Browsers open spare idle connections. Connections are only served once their request has
# arrived, so an idle one never blocks the others.
$waiting = New-Object System.Collections.ArrayList
try {
  while ($true) {
    while ($listener.Pending()) {
      $c = $listener.AcceptTcpClient()
      [void]$waiting.Add(@{ Client = $c; Since = [DateTime]::UtcNow })
    }
    $busy = $false
    for ($i = $waiting.Count - 1; $i -ge 0; $i--) {
      $entry = $waiting[$i]
      $c = $entry.Client
      $drop = $false
      try {
        if (-not $c.Connected) {
          $drop = $true
        } elseif ($c.Available -gt 0) {
          $waiting.RemoveAt($i)
          $busy = $true
          try { Handle-Client $c } catch { } finally { Close-Client $c }
          continue
        } elseif ($c.Client.Poll(0, [System.Net.Sockets.SelectMode]::SelectRead)) {
          $drop = $true     # peer closed without sending anything
        } elseif (([DateTime]::UtcNow - $entry.Since).TotalSeconds -gt 30) {
          $drop = $true     # idle too long
        }
      } catch {
        $drop = $true
      }
      if ($drop) { $waiting.RemoveAt($i); Close-Client $c }
    }
    if (-not $busy) { Start-Sleep -Milliseconds 5 }
  }
} finally {
  foreach ($e in $waiting) { Close-Client $e.Client }
  $listener.Stop()
}
