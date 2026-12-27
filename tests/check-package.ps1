# 从安装包读取每个条目，核对清单和文件内容，不解压到用户的插件目录。
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$expected = @(
  'LICENSE'
  'NOTICE'
  'assets/ladder.svg'
  'locales/en-US.json'
  'locales/zh-CN.json'
  'main.js'
  'plugin.json'
)
$zip = [System.IO.Compression.ZipFile]::OpenRead((Join-Path $root 'LunaBox-Ladder.zip'))
try {
  $actual = @($zip.Entries | ForEach-Object { $_.FullName })
  if (Compare-Object -ReferenceObject $expected -DifferenceObject $actual -CaseSensitive) {
    throw "安装包文件清单有误，实际包含 $($actual -join ', ')"
  }
  foreach ($entry in $zip.Entries) {
    $name = $entry.FullName
    $source = if ($name -ceq 'LICENSE') { 'LICENSE' } else { "plugin/$name" }
    $stream = $entry.Open()
    try {
      $hash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash
      if ($hash -ne (Get-FileHash -LiteralPath (Join-Path $root $source) -Algorithm SHA256).Hash) {
        throw "安装包中的 $name 与本地文件不一致"
      }
    } finally {
      $stream.Dispose()
    }
  }
  Write-Output "已核对安装包中的 $($actual.Count) 个文件。"
} finally {
  $zip.Dispose()
}
