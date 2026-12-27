$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
  foreach ($task in 'build.js','tools/preflight.js','tools/walkthrough.js') {
    node $task
    if ($LASTEXITCODE) { throw "Check failed $task" }
  }
  $v = (Get-Content package.json -Raw | ConvertFrom-Json).version
  if ($v -notmatch '^\d+\.\d+\.\d+$') { throw 'Unexpected version' }
  $out = New-Item -ItemType Directory -Path "dist/candidate-$v"
  $zip = Join-Path $out.FullName "TraceLoom-$v-extension.zip"
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::CreateFromDirectory((Resolve-Path extension).Path,$zip)
  Copy-Item TraceLoom.html -Destination $out.FullName
  Get-ChildItem -LiteralPath $out.FullName -File | Sort-Object Name | ForEach-Object {
    "$((Get-FileHash -LiteralPath $_.FullName).Hash.ToLowerInvariant())  $($_.Name)"
  } | Set-Content -Encoding ascii -LiteralPath (Join-Path $out.FullName 'SHA256SUMS.txt')
} finally { Pop-Location }
