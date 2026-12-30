# Draws the profile pictures of the made-up test reviews in reviews.json into the folder "avatars".
# Simple flat drawings, not photos: these people do not exist. Each picture is a 160-pixel JPG, the size and
# format the Reviews pages use.
#   powershell -NoProfile -ExecutionPolicy Bypass -File test-reviews\make-avatars.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$reviews = Get-Content -Raw -Encoding UTF8 (Join-Path $here 'reviews.json') | ConvertFrom-Json
$out = Join-Path $here 'avatars'
New-Item -ItemType Directory -Force $out | Out-Null

$skins = @{ '1' = '#FBE3D0'; '2' = '#F3D2B3'; '3' = '#E0B08C'; '4' = '#B9825E'; '5' = '#7A4B2F' }
# Hair colours, and the cloth colour of a headscarf.
$hairs = @{ black = '#1F1B1A'; darkbrown = '#3B2A20'; brown = '#6B4A32'; blonde = '#D9B36C'; red = '#B5532A'; gray = '#9A9A9A'; teal = '#2A9D8F' }
$backs = @('#FDE2E4', '#E2ECE9', '#DFE7FD', '#FFF1E6', '#E8E8FF', '#D8F3DC', '#FFE5D9', '#CDE7F0')
$shirts = @('#3D5A80', '#E07A5F', '#81B29A', '#6D597A', '#457B9D', '#264653', '#B56576')

function Tint([string]$hex) { [System.Drawing.ColorTranslator]::FromHtml($hex) }
function Fill([System.Drawing.Color]$color) { New-Object System.Drawing.SolidBrush $color }
function Darker([System.Drawing.Color]$c, [double]$by) { [System.Drawing.Color]::FromArgb([int]($c.R * $by), [int]($c.G * $by), [int]($c.B * $by)) }

$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$quality = New-Object System.Drawing.Imaging.EncoderParameters 1
$quality.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter -ArgumentList ([System.Drawing.Imaging.Encoder]::Quality), ([long]88)

foreach ($r in $reviews) {
  $parts = $r.look -split ' '
  $style = $parts[0]
  $skin = Tint $skins[$parts[2]]
  $scarf = $style -eq 'hijab'

  # Drawn four times too large and made smaller at the end, which gives smooth edges.
  $big = New-Object System.Drawing.Bitmap 640, 640
  $g = [System.Drawing.Graphics]::FromImage($big)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear((Tint $backs[$r.n % $backs.Count]))

  $hair = Fill (Tint $hairs[$parts[1]])
  $face = Fill $skin
  $neck = Fill (Darker $skin 0.9)
  $shirt = Fill (Tint $shirts[($r.n * 3) % $shirts.Count])
  $dark = Darker $skin 0.22
  $ink = Fill $dark

  # What is behind the head.
  if ($style -eq 'long') { $g.FillEllipse($hair, 165, 125, 310, 430) }
  if ($style -eq 'bob') { $g.FillEllipse($hair, 172, 125, 296, 330) }
  if ($style -eq 'bun') { $g.FillEllipse($hair, 265, 62, 110, 110) }
  if ($scarf) { $g.FillEllipse($hair, 160, 105, 320, 420) }

  # Shoulders and neck.
  $g.FillEllipse($shirt, 80, 455, 480, 420)
  $g.FillRectangle($neck, 278, 390, 84, 90)
  $g.FillEllipse($neck, 278, 440, 84, 70)
  if ($scarf) { $g.FillEllipse($hair, 185, 385, 270, 190) }

  # Head, then the hair on top of it, then the face, which gives a round hairline.
  if (-not $scarf -and $style -ne 'long' -and $style -ne 'bob') {
    $g.FillEllipse($face, 186, 278, 34, 54)
    $g.FillEllipse($face, 420, 278, 34, 54)
  }
  $g.FillEllipse($face, 200, 150, 240, 285)
  $g.FillEllipse($hair, 188, 126, 264, 200)
  $g.FillEllipse($face, 212, 205, 216, 230)

  # Eyes, smile, glasses.
  $g.FillEllipse($ink, 266, 294, 20, 24)
  $g.FillEllipse($ink, 354, 294, 20, 24)
  $pen = New-Object System.Drawing.Pen $dark, 7
  $pen.StartCap = 'Round'
  $pen.EndCap = 'Round'
  $g.DrawArc($pen, 286, 334, 68, 44, 25, 130)
  if ($parts -contains 'glasses') {
    $rim = New-Object System.Drawing.Pen (Tint '#2B2B2B'), 6
    $g.DrawEllipse($rim, 244, 278, 62, 54)
    $g.DrawEllipse($rim, 334, 278, 62, 54)
    $g.DrawLine($rim, 306, 303, 334, 303)
    $rim.Dispose()
  }

  $small = New-Object System.Drawing.Bitmap 160, 160
  $s = [System.Drawing.Graphics]::FromImage($small)
  $s.InterpolationMode = 'HighQualityBicubic'
  $s.PixelOffsetMode = 'HighQuality'
  $s.DrawImage($big, 0, 0, 160, 160)
  $small.Save((Join-Path $out $r.avatar), $jpeg, $quality)

  foreach ($thing in @($pen, $hair, $face, $neck, $shirt, $ink, $s, $small, $g, $big)) { $thing.Dispose() }
}
Write-Output "Made $($reviews.Count) profile pictures in $out"
