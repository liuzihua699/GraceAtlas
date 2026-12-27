# Render the page's vector emblem into the Windows application icon.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName PresentationCore, WindowsBase
$base=(Get-Item -LiteralPath (Join-Path $PSScriptRoot '..\..')).FullName
$markup=Get-Content -LiteralPath (Join-Path $base 'source\web\shell.html') -Encoding UTF8 -Raw
$svg=[regex]::Match($markup,'(?s)<button class="brand".*?<svg.*?>(.*?)</svg>').Groups[1].Value
$paths=[regex]::Matches($svg,'<path d="([^"]+)"([^>]*)/>')
if($paths.Count -ne 4){throw 'Emblem not found.'}
function New-EmblemPng([int]$size) {
    $visual=[System.Windows.Media.DrawingVisual]::new()
    $c=$visual.RenderOpen()
    $c.PushTransform([System.Windows.Media.ScaleTransform]::new($size/68,$size/68))
    $shadow=[System.Windows.Media.SolidColorBrush]::new([System.Windows.Media.Color]::FromRgb(16,31,30))
    $gold=[System.Windows.Media.LinearGradientBrush]::new([System.Windows.Media.Color]::FromRgb(255,235,180),[System.Windows.Media.Color]::FromRgb(206,153,71),72.0)
    $c.DrawRoundedRectangle($shadow,$null,[System.Windows.Rect]::new(0,0,68,68),14,14)
    $c.PushTransform([System.Windows.Media.TranslateTransform]::new(5,4))
    $line=[System.Windows.Media.Pen]::new($gold, $(if($size -le 32){3.4}elseif($size -le 64){2.35}else{1.65}))
    $line.LineJoin='Round'
    $line.EndLineCap='Round'
    $line.StartLineCap='Round'
    foreach($p in $paths) {
        $brush=$null
        if($p.Groups[2].Value.Contains('fill')){$brush=$gold}
        $d=$p.Groups[1].Value
        if($size -le 32 -and $d.StartsWith('M18')){$d=$d.Split(@('M18 20'),[StringSplitOptions]::None)[0]}
        $c.DrawGeometry($brush,$line,[System.Windows.Media.Geometry]::Parse($d))
    }
    $c.Pop()
    $c.Pop()
    $c.Close()
    $render=[System.Windows.Media.Imaging.RenderTargetBitmap]::new($size,$size,96,96,[System.Windows.Media.PixelFormats]::Pbgra32)
    $render.Render($visual)
    $png=[System.Windows.Media.Imaging.PngBitmapEncoder]::new()
    $png.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($render))
    $stream=[System.IO.MemoryStream]::new()
    try{$png.Save($stream);return ,$stream.ToArray()}finally{$stream.Dispose()}
}
$sizes=@(16,24,32,48,64,128,256)
$writer=[IO.BinaryWriter]::new([IO.MemoryStream]::new())
try{
    $writer.Write([uint16]0)
    $writer.Write([uint16]1)
    $writer.Write([uint16]$sizes.Count)
    $offset=6+$sizes.Count*16
    $chunks=@{}
    foreach($n in $sizes) {
        $img=New-EmblemPng $n
        $chunks[$n]=$img
        $writer.Write([byte]($n -band 255))
        $writer.Write([byte]($n -band 255))
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]32)
        $writer.Write([uint32]$img.Length)
        $writer.Write([uint32]$offset)
        $offset+=$img.Length
    }
    foreach($n in $sizes){$writer.Write([byte[]]$chunks[$n])}
    [IO.File]::WriteAllBytes((Join-Path $base 'data\guide.ico'),$writer.BaseStream.ToArray())
}finally{$writer.Dispose()}
