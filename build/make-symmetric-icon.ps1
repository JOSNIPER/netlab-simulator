# Restore the original crosshair icon into a symmetric, square, full-bleed version.
# Input : build/icon-original/from-ico-256.png (recovered from the old packaged .ico)
# Output: build/icon-fixed-256.png
Add-Type -AssemblyName System.Drawing

$srcPath = "D:\xiangmu\1127new\build\icon-original\from-ico-256.png"
$outPath = "D:\xiangmu\1127new\build\icon-fixed-256.png"

$src = New-Object System.Drawing.Bitmap $srcPath
$n = $src.Width
$Plate = @(46, 58, 70)
$Green = @(53, 192, 74)

# --- 1. glyph weight map: how "green" each pixel is, 0..1 ---
$t = New-Object 'double[,]' $n, $n
$sumX = 0.0; $sumY = 0.0; $sumW = 0.0
for ($y = 0; $y -lt $n; $y++) {
  for ($x = 0; $x -lt $n; $x++) {
    $c = $src.GetPixel($x, $y)
    # signed greenness relative to the plate colour
    $g = ($c.G - (($c.R + $c.B) / 2.0)) / 140.0
    if ($g -lt 0.004) { $g = 0 }
    if ($g -gt 1.0) { $g = 1.0 }
    $t[$x, $y] = $g
    if ($g -gt 0.02) { $sumX += $x * $g; $sumY += $y * $g; $sumW += $g }
  }
}
$cx = $sumX / $sumW
$cy = $sumY / $sumW
"glyph centroid: {0:N1}, {1:N1}" -f $cx, $cy

# --- 2. four-way mirror union around the centroid ---
$sym = New-Object 'double[,]' $n, $n
for ($y = 0; $y -lt $n; $y++) {
  for ($x = 0; $x -lt $n; $x++) {
    $mx = [int][Math]::Round(2 * $cx - $x)
    $my = [int][Math]::Round(2 * $cy - $y)
    $v = $t[$x, $y]
    if ($mx -ge 0 -and $mx -lt $n -and $t[$mx, $y] -gt $v) { $v = $t[$mx, $y] }
    if ($my -ge 0 -and $my -lt $n -and $t[$x, $my] -gt $v) { $v = $t[$x, $my] }
    if ($mx -ge 0 -and $mx -lt $n -and $my -ge 0 -and $my -lt $n -and $t[$mx, $my] -gt $v) { $v = $t[$mx, $my] }
    $sym[$x, $y] = $v
  }
}

# --- 3. compose: clean rounded plate + symmetric glyph, centred ---
$dst = New-Object System.Drawing.Bitmap $n, $n, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($dst)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.Clear([System.Drawing.Color]::Transparent)
$r = $n * 0.155
$d = $r * 2
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$path.AddArc(0, 0, $d, $d, 180, 90)
$path.AddArc($n - $d, 0, $d, $d, 270, 90)
$path.AddArc($n - $d, $n - $d, $d, $d, 0, 90)
$path.AddArc(0, $n - $d, $d, $d, 90, 90)
$path.CloseFigure()
$brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, $Plate[0], $Plate[1], $Plate[2]))
$g.FillPath($brush, $path)
$brush.Dispose(); $path.Dispose()
$g.Dispose()

# shift so the glyph centroid lands exactly on the canvas centre
$dx = $n / 2.0 - $cx
$dy = $n / 2.0 - $cy
$bmpData = $dst.LockBits((New-Object System.Drawing.Rectangle 0, 0, $n, $n), [System.Drawing.Imaging.ImageLockMode]::ReadWrite, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$stride = $bmpData.Stride
$bytes = New-Object byte[] ($stride * $n)
[System.Runtime.InteropServices.Marshal]::Copy($bmpData.Scan0, $bytes, 0, $bytes.Length)
for ($y = 0; $y -lt $n; $y++) {
  for ($x = 0; $x -lt $n; $x++) {
    $sxg = $x - [int][Math]::Round($dx)
    $syg = $y - [int][Math]::Round($dy)
    if ($sxg -lt 0 -or $sxg -ge $n -or $syg -lt 0 -or $syg -ge $n) { continue }
    $a = $sym[$sxg, $syg]
    if ($a -le 0) { continue }
    $i = $y * $stride + $x * 4
    $b = $bytes[$i]; $gr = $bytes[$i + 1]; $rd = $bytes[$i + 2]; $al = $bytes[$i + 3]
    # composite green over plate with coverage a
    $na = $a + ($al / 255.0) * (1.0 - $a)
    if ($na -le 0) { continue }
    $nr = ($Green[0] * $a + $rd * ($al / 255.0) * (1 - $a)) / $na
    $ng = ($Green[1] * $a + $gr * ($al / 255.0) * (1 - $a)) / $na
    $nb = ($Green[2] * $a + $b * ($al / 255.0) * (1 - $a)) / $na
    $bytes[$i] = [byte][Math]::Round($nb)
    $bytes[$i + 1] = [byte][Math]::Round($ng)
    $bytes[$i + 2] = [byte][Math]::Round($nr)
    $bytes[$i + 3] = [byte][Math]::Round($na * 255)
  }
}
[System.Runtime.InteropServices.Marshal]::Copy($bytes, 0, $bmpData.Scan0, $bytes.Length)
$dst.UnlockBits($bmpData)
$dst.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
$dst.Dispose(); $src.Dispose()
"wrote $outPath"