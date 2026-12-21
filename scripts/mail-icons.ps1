# Draws the small pictures in NounIQ emails: images/mail/*.png.
# Email apps do not show SVG, so the icons are PNG files at twice their shown size.
# Run on Windows with PowerShell 7: pwsh scripts/mail-icons.ps1
Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot '../images/mail'
New-Item -ItemType Directory -Force $out | Out-Null

function Get-Color([string]$hex) { [System.Drawing.ColorTranslator]::FromHtml($hex) }

# Each icon is a list of strokes on a 24 by 24 grid, like the icons in the app.
# l: line x1 y1 x2 y2 ... (a polyline), c: circle cx cy r, d: dot cx cy, a: arc cx cy r start sweep, r: rounded box x y w h radius
$icons = @{
  question = @('a 12 9.2 3 200 250', 'l 12 12.4 12 14', 'd 12 17.6')
  key      = @('c 8 15.5 4', 'l 10.9 12.6 19.5 4', 'l 15.5 8 18.5 11')
  lock     = @('r 5 11 14 10 2', 'l 8 11 8 7.5', 'a 12 7.5 4 180 180', 'l 16 7.5 16 11')
  check    = @('l 5 12.5 10 17.5 19 7.5')
  alert    = @('l 12 3.5 21.5 20 2.5 20 12 3.5', 'l 12 9.5 12 13.5', 'd 12 16.8')
  job      = @('r 3 7 18 12 2', 'l 9 7 9 5 15 5 15 7', 'l 3 12.5 21 12.5')
  chat     = @('r 3 4 18 12 3', 'l 8 16 8 20 12.5 16')
  stop     = @('l 7 7 17 17', 'l 17 7 7 17')
  clock    = @('c 12 12 9', 'l 12 7 12 12 15.5 14')
  mail     = @('r 3 5 18 14 2', 'l 3.5 6.5 12 13 20.5 6.5')
  book     = @('l 2 5 8 5', 'a 8 9 4 270 90', 'l 12 9 12 20', 'l 22 5 16 5', 'a 16 9 4 270 -90', 'l 2 5 2 17 9 17', 'l 22 5 22 17 15 17', 'a 9 20 3 270 90', 'a 15 20 3 270 -90')
  map      = @('l 3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6', 'l 9 3 9 18', 'l 15 6 15 21')
  pulse    = @('l 3 12 7 12 10 4 14 20 17 12 21 12')
  shield   = @('l 12 3 4 6 4 12', 'a 12 12 8 180 -60', 'l 12 3 20 6 20 12', 'a 12 12 8 0 60', 'l 9 12 11 14 15 10')
}

function Draw-Icon($g, [string[]]$strokes, [System.Drawing.Color]$color, [float]$scale, [float]$x0, [float]$y0, [float]$width) {
  $pen = [System.Drawing.Pen]::new($color, $width)
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'; $pen.LineJoin = 'Round'
  $brush = [System.Drawing.SolidBrush]::new($color)
  foreach ($s in $strokes) {
    $p = $s.Split(' '); $k = $p[0]; $n = @($p[1..($p.Length - 1)] | ForEach-Object { [float]$_ })
    $X = { param($v) $x0 + $v * $scale }; $Y = { param($v) $y0 + $v * $scale }
    switch ($k) {
      'l' { $pts = for ($i = 0; $i -lt $n.Count; $i += 2) { [System.Drawing.PointF]::new((& $X $n[$i]), (& $Y $n[$i + 1])) }; $g.DrawLines($pen, [System.Drawing.PointF[]]$pts) }
      'c' { $g.DrawEllipse($pen, (& $X ($n[0] - $n[2])), (& $Y ($n[1] - $n[2])), $n[2] * 2 * $scale, $n[2] * 2 * $scale) }
      'd' { $r = 1.4 * $scale; $g.FillEllipse($brush, (& $X $n[0]) - $r, (& $Y $n[1]) - $r, $r * 2, $r * 2) }
      'a' { $g.DrawArc($pen, (& $X ($n[0] - $n[2])), (& $Y ($n[1] - $n[2])), $n[2] * 2 * $scale, $n[2] * 2 * $scale, $n[3], $n[4]) }
      'r' { $path = [System.Drawing.Drawing2D.GraphicsPath]::new(); $x = & $X $n[0]; $y = & $Y $n[1]; $w = $n[2] * $scale; $h = $n[3] * $scale; $d = $n[4] * 2 * $scale
        $path.AddArc($x, $y, $d, $d, 180, 90); $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90); $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90); $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90); $path.CloseFigure()
        $g.DrawPath($pen, $path) }
    }
  }
}

function Save-Picture([string]$name, [int]$size, [scriptblock]$paint) {
  $bmp = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.PixelOffsetMode = 'HighQuality'; $g.Clear([System.Drawing.Color]::Transparent)
  & $paint $g
  $bmp.Save((Join-Path $out "$name.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

# A badge is a round, tinted circle with the icon in the middle. It shows at 48 px.
$tones = @{ note = @('#fbeccb', '#7a4e00'); calm = @('#ddeeea', '#0b655e'); alarm = @('#f9e4e1', '#9c2f2b'); mist = @('#e2e8ec', '#2e3a46') }
$badges = 'question-note', 'job-mist', 'clock-alarm', 'alert-note', 'alert-alarm', 'stop-alarm', 'check-calm', 'chat-mist', 'key-calm', 'lock-mist', 'mail-mist'
foreach ($b in $badges) {
  $icon, $tone = $b.Split('-'); $fill = Get-Color $tones[$tone][0]; $ink = Get-Color $tones[$tone][1]
  Save-Picture $b 96 { param($g) $g.FillEllipse([System.Drawing.SolidBrush]::new($fill), 0, 0, 96, 96); Draw-Icon $g $icons[$icon] $ink 2 24 24 4 }
}
# The help icons are teal lines with no circle. They show at 20 px.
foreach ($h in 'book', 'map', 'pulse', 'chat', 'shield') {
  Save-Picture "help-$h" 40 { param($g) Draw-Icon $g $icons[$h] (Get-Color '#0f766e') 1.5 2 2 3 }
}
Copy-Item (Join-Path $PSScriptRoot '../images/NounIQ-Logo-Pack/png/horizontal/nouniq-horizontal-color-480w.png') (Join-Path $out 'logo.png')
Get-ChildItem $out | ForEach-Object { '{0} {1}' -f $_.Name, $_.Length }
