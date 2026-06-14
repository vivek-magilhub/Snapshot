param([string]$OutputPath)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$s = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bmp = New-Object System.Drawing.Bitmap($s.Width, $s.Height)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$origin = New-Object System.Drawing.Point(0, 0)
$g.CopyFromScreen($s.Location, $origin, $s.Size)
$bmp.Save($OutputPath)
$g.Dispose()
$bmp.Dispose()
