# Gets the street photos along the highway, thinned out: one photo about every 20 m for each way of driving, the newest first.
# First Attariya to Mahendranagar and the border, then Attariya to the Karnali bridge at Chisapani.
# You paste your own key. It is hidden, used only for Mapillary, and not saved anywhere.
# If it stops halfway, run it again: photos already saved are kept.
param([string]$Base = 'https://graph.mapillary.com', [string]$Only = '', [double]$Every = 20)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
[Net.ServicePointManager]::DefaultConnectionLimit = 16
Add-Type -AssemblyName System.Net.Http
$inv = [Globalization.CultureInfo]::InvariantCulture
$here = (Get-Location).Path
# the middle of the road: degrees past 80 east and 28 north, times 100000
$lines = [ordered]@{
  west = '55240,80642 55364,81216 55356,81259 55307,81272 53913,81197 53707,81207 53609,81225 53509,81258 53301,81363 51802,82253 51228,82689 51107,82762 51013,82804 49350,83355 49175,83404 48745,83560 48688,83573 47867,83843 47486,83918 47380,83948 46401,84128 46252,84166 43277,85319 42749,85533 42658,85582 42502,85716 41917,86449 41834,86541 41798,86574 41693,86641 41434,86756 41368,86799 41298,86864 40058,88532 39989,88611 39896,88688 39209,89056 39041,89166 38912,89300 38574,89752 38505,89830 38445,89875 38098,90058 37986,90095 37924,90104 35486,90264 35320,90257 34850,90180 34746,90185 34630,90211 34517,90268 34479,90299 34010,90734 33892,90830 31706,92268 31622,92311 29793,93048 29673,93141 29354,93513 29248,93598 29083,93685 28923,93734 28725,93749 28638,93742 28374,93697 28284,93689 28185,93694 28029,93721 27812,93806 27686,93898 26430,94933 26273,95029 26221,95051 26067,95095 25926,95110 24613,95113 24465,95117 24394,95127 21472,96088 20058,96540 17459,97413 15916,97960 14152,98571 13086,98975 12230,99312 12211,99306 12186,99251 12180,99223 12209,99182 12184,99155 11804,99420 11243,99609'
  east = '55240,80642 55364,81216 55360,81256 55382,81252 55422,81274 57774,81402 58041,81447 58111,81430 58995,80863 59074,80827 59565,80659 62263,79822 64071,79250 64154,79241 64266,79248 64367,79272 64461,79313 64524,79354 65110,79849 65246,79911 65386,79944 65472,79948 65711,79931 68510,79708 68666,79688 68783,79642 69674,79117 69780,79076 69939,79045 70691,78939 72187,78503 72246,78479 73836,77566 73962,77473 74058,77340 74978,75815 75090,75673 75251,75569 75326,75542 76280,75307 76482,75244 76557,75202 76663,75116 77252,74596 77412,74466 77502,74412 80863,73412 80963,73373 81746,72969 81841,72931 81918,72912 83075,72766 85359,72354 85753,72275 85930,72225 86185,72136 86330,72066 86431,72006 87856,71014 89083,70144 89203,70076 89351,70019 89567,69970 92575,69381 92877,69315 93022,69267 93183,69188 95576,67757 95917,67555 96020,67504 96216,67447 97950,67258 98341,67199 100151,66775 100564,66653 100774,66570 101683,66173 101828,66124 101979,66111 102108,66133 102690,66383 102792,66417 102898,66428 103042,66414 104514,65988 107390,65128 108670,64755 109624,64539 109947,64454 113912,63322 114223,63224 114412,63148 115720,62580 115967,62501 116292,62448 117119,62352 117958,62235 119403,62056 119573,62026 119753,61983 121174,61514 121319,61480 121602,61440 122634,61264 122764,61262 122968,61307 126028,63044 127223,63657 128054,64290 128087,64303 128116,64301 128213,64230'
}
$s = Read-Host 'Paste your Mapillary access token and press Enter' -AsSecureString
$key = (New-Object Net.NetworkCredential('', $s)).Password.Trim()
if (-not $key) { Write-Host 'No token was pasted. Nothing was done.'; exit 1 }
$head = @{ Authorization = "OAuth $key" }
$fields = 'id,computed_geometry,geometry,captured_at,compass_angle,computed_compass_angle,computed_rotation,computed_altitude,camera_type,camera_parameters,width,height,is_pano,sequence,thumb_1024_url'
$web = New-Object System.Net.Http.HttpClient
$web.Timeout = [TimeSpan]::FromSeconds(60)
function Num($v, $f) { if ($null -eq $v) { '' } else { ([double]$v).ToString($f, $inv) } }
$first = $true
foreach ($name in @($lines.Keys)) {
  if ($Only -and $Only -ne $name) { continue }
  $out = Join-Path $here "highway-$name"
  if (-not (Test-Path $out)) { New-Item -ItemType Directory $out | Out-Null }
  # the line in metres from its first point
  $deg = @($lines[$name].Split(' ') | ForEach-Object { $w = $_.Split(','); , @((80 + [int]$w[0] / 100000.0), (28 + [int]$w[1] / 100000.0)) })
  $lon0 = $deg[0][0]; $lat0 = $deg[0][1]; $kx = 111320.0 * [Math]::Cos(28.85 * [Math]::PI / 180); $ky = 110840.0
  $px = New-Object 'double[]' $deg.Count; $py = New-Object 'double[]' $deg.Count; $ps = New-Object 'double[]' $deg.Count
  for ($i = 0; $i -lt $deg.Count; $i++) { $px[$i] = ($deg[$i][0] - $lon0) * $kx; $py[$i] = ($deg[$i][1] - $lat0) * $ky; if ($i) { $ps[$i] = $ps[$i - 1] + [Math]::Sqrt([Math]::Pow($px[$i] - $px[$i - 1], 2) + [Math]::Pow($py[$i] - $py[$i - 1], 2)) } }
  # the squares of 0.01 degrees that the road runs through
  $sq = New-Object 'Collections.Generic.HashSet[string]'; $q = New-Object Collections.Queue
  for ($i = 1; $i -lt $deg.Count; $i++) {
    $n = [int][Math]::Ceiling(($ps[$i] - $ps[$i - 1]) / 100) + 1
    for ($k = 0; $k -le $n; $k++) {
      $x = $deg[$i - 1][0] + ($deg[$i][0] - $deg[$i - 1][0]) * $k / $n; $y = $deg[$i - 1][1] + ($deg[$i][1] - $deg[$i - 1][1]) * $k / $n
      foreach ($e in -0.0004, 0.0004) { foreach ($f in -0.0004, 0.0004) { $a = [int][Math]::Floor(($x + $e) * 100); $b = [int][Math]::Floor(($y + $f) * 100); if ($sq.Add("$a,$b")) { $q.Enqueue(@(($a / 100.0), ($b / 100.0), 0.01)) } } }
    }
  }
  $all = @{}; $failed = 0; $full = 0; $n = 0
  while ($q.Count) {
    $c = $q.Dequeue(); $n++
    $box = (@($c[0], $c[1], ($c[0] + $c[2]), ($c[1] + $c[2])) | ForEach-Object { ([double]$_).ToString('0.00000', $inv) }) -join ','
    $url = "$Base/images?fields=$fields&limit=2000&bbox=$box"
    $r = $null
    foreach ($try in 1..3) {
      try { $r = Invoke-RestMethod -Uri $url -Headers $head -TimeoutSec 90; break }
      catch {
        $code = 0; if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
        if ($first -and (400, 401, 403) -contains $code) { Write-Host "Mapillary did not accept the token (answer $code)."; exit 1 }
        Start-Sleep -Seconds 2
      }
    }
    if ($null -ne $r) { $first = $false }
    $d = @(); if ($null -ne $r) { $d = @($r.data) }
    if (($null -eq $r -or $d.Count -ge 2000) -and $c[2] -gt 0.004) {
      $h = $c[2] / 2; foreach ($a in 0, 1) { foreach ($b in 0, 1) { $q.Enqueue(@(($c[0] + $a * $h), ($c[1] + $b * $h), $h)) } }
    } elseif ($null -eq $r) { $failed++ } elseif ($d.Count -ge 2000) { $full++ }
    foreach ($p in $d) { if ($p.id) { $all["$($p.id)"] = $p } }
    if ($n % 10 -eq 0 -or -not $q.Count) { Write-Host ("{0}: square {1}, {2} left, {3} photos found" -f $name, $n, $q.Count, $all.Count) }
  }
  # where on the road each one lies, and which way it looks
  $rows = New-Object Collections.ArrayList; $pick = @{}
  foreach ($p in $all.Values) {
    $g = $p.computed_geometry; if (-not $g) { $g = $p.geometry }; if (-not $g) { continue }
    $lon = [double]$g.coordinates[0]; $lat = [double]$g.coordinates[1]; $x = ($lon - $lon0) * $kx; $y = ($lat - $lat0) * $ky
    $best = 1e18; $bs = 0.0; $bi = 1
    for ($i = 1; $i -lt $px.Length; $i++) {
      $x0 = $px[$i - 1]; $y0 = $py[$i - 1]; $dx = $px[$i] - $x0; $dy = $py[$i] - $y0; $l2 = $dx * $dx + $dy * $dy; if ($l2 -le 0) { continue }
      $t = (($x - $x0) * $dx + ($y - $y0) * $dy) / $l2; if ($t -lt 0) { $t = 0 } elseif ($t -gt 1) { $t = 1 }
      $ex = $x - $x0 - $t * $dx; $ey = $y - $y0 - $t * $dy; $e2 = $ex * $ex + $ey * $ey
      if ($e2 -lt $best) { $best = $e2; $bs = $ps[$i - 1] + $t * ($ps[$i] - $ps[$i - 1]); $bi = $i }
    }
    if ($best -gt 1600) { continue }
    $ang = $p.computed_compass_angle; if ($null -eq $ang) { $ang = $p.compass_angle }; if ($null -eq $ang) { $ang = 0 }
    $way = [Math]::Atan2($px[$bi] - $px[$bi - 1], $py[$bi] - $py[$bi - 1]) * 180 / [Math]::PI
    $cos = [Math]::Cos(([double]$ang - $way) * [Math]::PI / 180)
    $look = 'side'; if ($p.is_pano) { $look = 'round' } elseif ($cos -gt 0.6) { $look = 'on' } elseif ($cos -lt -0.6) { $look = 'back' }
    $row = [pscustomobject]@{ id = "$($p.id)"; along = $bs; off = [Math]::Sqrt($best); look = $look; at = [long]$p.captured_at; photo = $p; lon = $lon; lat = $lat; saved = 0 }
    [void]$rows.Add($row)
    $bin = "$look " + [int][Math]::Floor($bs / $Every)
    if (-not $pick.ContainsKey($bin) -or $pick[$bin].at -lt $row.at) { $pick[$bin] = $row }
  }
  $want = @($pick.Values | Sort-Object along)
  Write-Host ("{0}: {1} photos on the road, {2} of them to fetch" -f $name, $rows.Count, $want.Count)
  # the photos, eight at a time
  $got = 0; $missed = 0
  for ($i = 0; $i -lt $want.Count; $i += 8) {
    $jobs = @()
    foreach ($w in $want[$i..([Math]::Min($i + 7, $want.Count - 1))]) {
      $f = Join-Path $out "$($w.id).jpg"
      if ((Test-Path $f) -and (Get-Item $f).Length -gt 1000) { $w.saved = 1; $got++; continue }
      if (-not $w.photo.thumb_1024_url) { $missed++; continue }
      $jobs += , @($w, $f, $web.GetByteArrayAsync([string]$w.photo.thumb_1024_url))
    }
    foreach ($j in $jobs) {
      $b = $null
      try { $b = $j[2].GetAwaiter().GetResult() } catch { Start-Sleep -Milliseconds 500; try { $b = $web.GetByteArrayAsync([string]$j[0].photo.thumb_1024_url).GetAwaiter().GetResult() } catch { } }
      if ($b -and $b.Length -gt 1000) { [IO.File]::WriteAllBytes($j[1], $b); $j[0].saved = 1; $got++ } else { $missed++ }
    }
    if (($i / 8) % 25 -eq 24) { Write-Host ("{0}: {1} of {2} photos saved" -f $name, $got, $want.Count) }
  }
  if ($rows.Count) {
    $rows | Sort-Object along | Select-Object id, saved, @{n='along';e={ Num $_.along '0.0' }}, @{n='off';e={ Num $_.off '0.0' }}, look, @{n='captured_at';e={ $_.at }}, @{n='lon';e={ Num $_.lon '0.0000000' }}, @{n='lat';e={ Num $_.lat '0.0000000' }},
      @{n='compass';e={ Num $_.photo.compass_angle '0.00' }}, @{n='compass2';e={ Num $_.photo.computed_compass_angle '0.00' }}, @{n='alt';e={ Num $_.photo.computed_altitude '0.00' }},
      @{n='rot';e={ (@($_.photo.computed_rotation) | ForEach-Object { Num $_ '0.000000' }) -join ' ' }}, @{n='cam';e={ (@($_.photo.camera_parameters) | ForEach-Object { Num $_ '0.000000' }) -join ' ' }},
      @{n='type';e={ $_.photo.camera_type }}, @{n='w';e={ $_.photo.width }}, @{n='h';e={ $_.photo.height }}, @{n='sequence';e={ $_.photo.sequence }} |
      Export-Csv (Join-Path $out 'photos.csv') -NoTypeInformation -Encoding UTF8
  }
  "found $($all.Count), on the road $($rows.Count), wanted $($want.Count), saved $got, missed $missed, squares failed $failed, squares cut at 2000 $full" | Set-Content (Join-Path $out 'summary.txt')
  Get-ChildItem $here -Filter "highway-$name-*.zip" | Remove-Item
  $k = 0; $size = 0; $part = @()
  $files = @(Get-Item (Join-Path $out 'summary.txt')); if ($rows.Count) { $files += Get-Item (Join-Path $out 'photos.csv') }
  $files += @($want | Where-Object { $_.saved } | ForEach-Object { Get-Item (Join-Path $out "$($_.id).jpg") })
  foreach ($f in $files) { $part += $f.FullName; $size += $f.Length; if ($size -gt 40MB) { $k++; Compress-Archive -Path $part -DestinationPath (Join-Path $here "highway-$name-$k.zip") -Force; $part = @(); $size = 0 } }
  if ($part.Count) { $k++; Compress-Archive -Path $part -DestinationPath (Join-Path $here "highway-$name-$k.zip") -Force }
  Write-Host ("Done with {0}: {1} of {2} photos saved, {3} missed, in {4} zip files: highway-{0}-1.zip and so on" -f $name, $got, $want.Count, $missed, $k)
}
$key = $null; $head = $null
Write-Host 'All done.'
