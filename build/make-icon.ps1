# NetLab icon pipeline
# Brand mark: dark slate rounded plate + green #35c04a "crosshair" glyph
# (a ring with four arrows piercing it: tips outside, stub tails inside the hole).
# Outputs: build/icon.png (1024 master) + PNG set + build/icon.ico (multi-size),
#          public/favicon.ico, favicon-32.png, apple-touch-icon.png, icon-192.png, icon-512.png
Add-Type -AssemblyName System.Drawing

$Plate  = [System.Drawing.Color]::FromArgb(255, 0x2E, 0x3A, 0x46)
$Accent = [System.Drawing.Color]::FromArgb(255, 0x35, 0xC0, 0x4A)

function New-Icon([int]$size) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)

  # ---------- plate: rounded square, radius 14.7% ----------
  $d = $size * 0.147 * 2
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddArc(0, 0, $d, $d, 180, 90)
  $path.AddArc($size - $d, 0, $d, $d, 270, 90)
  $path.AddArc($size - $d, $size - $d, $d, $d, 0, 90)
  $path.AddArc(0, $size - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  $brush = New-Object System.Drawing.SolidBrush $Plate
  $g.FillPath($brush, $path)
  $brush.Dispose(); $path.Dispose()

  # ---------- glyph ----------
  $c      = $size / 2.0
  $ringR  = $size * 0.285     # ring centerline radius
  $stroke = [single]($size * 0.088)
  $rIn    = $size * 0.085     # inner stub start (leaves a small hole in the middle)
  $rTip   = $size * 0.352     # arrow tip, protrudes past the ring
  $head   = $size * 0.098     # arrowhead arm length

  $pen = New-Object System.Drawing.Pen $Accent, $stroke
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round

  # ring
  $g.DrawEllipse($pen, ($c - $ringR), ($c - $ringR), (2 * $ringR), (2 * $ringR))

  $dirs = @(
    @( 0, -1),   # up
    @( 1,  0),   # right
    @( 0,  1),   # down
    @(-1,  0)    # left
  )

  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  foreach ($dir in $dirs) {
    $dx = [double]$dir[0]; $dy = [double]$dir[1]
    $px = -$dy; $py = $dx                     # perpendicular unit vector

    $tailX = $c + $dx * $rIn;  $tailY = $c + $dy * $rIn
    $tipX  = $c + $dx * $rTip; $tipY  = $c + $dy * $rTip

    # shaft
    $p.StartFigure()
    $p.AddLine($tailX, $tailY, $tipX, $tipY)
    # head (two arms back from the tip, 45deg on each side)
    $p.StartFigure()
    $bx1 = $tipX - $dx * $head + $px * $head
    $by1 = $tipY - $dy * $head + $py * $head
    $bx2 = $tipX - $dx * $head - $px * $head
    $by2 = $tipY - $dy * $head - $py * $head
    $p.AddLine($bx1, $by1, $tipX, $tipY)
    $p.AddLine($tipX, $tipY, $bx2, $by2)
  }
  $g.DrawPath($pen, $p)

  $p.Dispose(); $pen.Dispose(); $g.Dispose()
  return $bmp
}

function Save-Png([int]$size, [string]$out) {
  $bmp = New-Icon $size
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

function Write-Ico([int[]]$sizes, [string]$out) {
  $entries = @()
  foreach ($s in $sizes) {
    $tmp = Join-Path $env:TEMP "netlab-ico-$s.png"
    Save-Png $s $tmp
    $entries += [pscustomobject]@{ Size = $s; Bytes = [System.IO.File]::ReadAllBytes($tmp) }
    Remove-Item -LiteralPath $tmp -Force
  }
  $hdr = New-Object System.Collections.Generic.List[byte]
  $hdr.AddRange([byte[]](0, 0, 1, 0, $entries.Count, 0))
  $offset = 6 + 16 * $entries.Count
  foreach ($e in $entries) {
    $w = if ($e.Size -ge 256) { 0 } else { $e.Size }
    $hdr.AddRange([byte[]]([byte]$w, [byte]$w, 0, 0, 1, 0, 32, 0))
    $len = [BitConverter]::GetBytes([uint32]$e.Bytes.Length)
    $hdr.AddRange([byte[]]($len[0], $len[1], $len[2], $len[3]))
    $off = [BitConverter]::GetBytes([uint32]$offset)
    $hdr.AddRange([byte[]]($off[0], $off[1], $off[2], $off[3]))
    $offset += $e.Bytes.Length
  }
  $ms = New-Object System.IO.MemoryStream
  $ms.Write($hdr.ToArray(), 0, $hdr.Count)
  foreach ($e in $entries) { $ms.Write($e.Bytes, 0, $e.Bytes.Length) }
  [System.IO.File]::WriteAllBytes($out, $ms.ToArray())
  $ms.Dispose()
}

$build = $PSScriptRoot
$public = Join-Path (Split-Path $PSScriptRoot -Parent) 'public'

Save-Png 1024 (Join-Path $build 'icon.png')
foreach ($s in 512, 256, 128, 64, 48, 32, 24, 16) {
  Save-Png $s (Join-Path $build "icon-$s.png")
}

Write-Ico @(16, 24, 32, 48, 64, 128, 256) (Join-Path $build 'icon.ico')

Write-Ico @(16, 32, 48) (Join-Path $public 'favicon.ico')
Save-Png 32  (Join-Path $public 'favicon-32.png')
Save-Png 180 (Join-Path $public 'apple-touch-icon.png')
Save-Png 192 (Join-Path $public 'icon-192.png')
Save-Png 512 (Join-Path $public 'icon-512.png')

Write-Output "== build =="
Get-ChildItem -LiteralPath $build -File | Where-Object { $_.Name -like 'icon*' } | Select-Object Name, Length | Format-Table -AutoSize
Write-Output "== public =="
Get-ChildItem -LiteralPath $public -File | Select-Object Name, Length | Format-Table -AutoSize
