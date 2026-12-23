$ErrorActionPreference = 'Stop'
$name = 'HevyLabs-context-20261223.zip'
$expected = 'A5E5B69A55117EEBC54AB2AA85762AD245CDBC1A32683A25046562B67CCC48B4'
$target = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'HevyLabs-20261223'
if (Test-Path -LiteralPath $target) { throw "Choose a fresh destination. Already exists at $target" }
$temp = [IO.Path]::Combine([IO.Path]::GetTempPath(), [guid]::NewGuid().ToString() + '.zip')
try {
    $outputStream = [IO.File]::OpenWrite($temp)
    try {
        foreach ($suffix in '001','002','003') {
            $part = [IO.File]::OpenRead((Join-Path $PSScriptRoot "$name.$suffix"))
            try { $part.CopyTo($outputStream) } finally { $part.Dispose() }
        }
    } finally { $outputStream.Dispose() }
    if ((Get-FileHash -LiteralPath $temp -Algorithm SHA256).Hash -ne $expected) { throw 'Archive checksum mismatch. Check all three parts.' }
    Expand-Archive -LiteralPath $temp -DestinationPath $target
    Write-Output "Restored to $target"
} finally {
    if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
}
