param([string]$Root = '')

$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public class WarmNative {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int n);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);

  public static IntPtr FindForPid(uint pid) {
    IntPtr best = IntPtr.Zero;
    long bestArea = 0;
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      uint p;
      GetWindowThreadProcessId(h, out p);
      if (p != pid) return true;
      StringBuilder sb = new StringBuilder(256);
      GetClassName(h, sb, sb.Capacity);
      if (sb.ToString().IndexOf("Chrome_WidgetWin", StringComparison.Ordinal) < 0) return true;
      RECT r;
      if (!GetWindowRect(h, out r)) return true;
      long area = (long)(r.Right - r.Left) * (r.Bottom - r.Top);
      if (area > bestArea) { bestArea = area; best = h; }
      return true;
    }, IntPtr.Zero);
    return best;
  }

  public static bool OffScreen(IntPtr h) {
    RECT r;
    if (!GetWindowRect(h, out r)) return false;
    return r.Left < -1000 || r.Right <= 0;
  }
}
'@
[WarmNative]::SetProcessDPIAware() | Out-Null

$root = if ($Root) { $Root } else { Split-Path -Parent $PSScriptRoot }
$outDir = Join-Path $root 'tool\out'
function Log([string]$msg) {
  try {
    if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }
    Add-Content -Path (Join-Path $outDir 'tray.log') -Value ((Get-Date -Format 's') + ' ' + $msg)
  } catch { }
}

$hubFile = Join-Path $outDir 'hub.json'
if (-not (Test-Path $hubFile)) { Log 'warm: no hub.json'; exit 0 }
try { $hub = Get-Content $hubFile -Raw | ConvertFrom-Json } catch { Log 'warm: bad hub.json'; exit 0 }
if (-not $hub.port -or -not $hub.token) { Log 'warm: hub not ready'; exit 0 }

$cands = @()
if (${env:ProgramFiles(x86)}) { $cands += (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe') }
if ($env:ProgramFiles) { $cands += (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe') }
if ($env:ProgramFiles) { $cands += (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe') }
if (${env:ProgramFiles(x86)}) { $cands += (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe') }
if ($env:LOCALAPPDATA) { $cands += (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe') }
$exe = $null
foreach ($c in $cands) { if ($c -and (Test-Path $c)) { $exe = $c; break } }
if (-not $exe) { Log 'warm: no browser'; exit 0 }

function AppWindowHandles {
  $rows = @()
  foreach ($name in @('msedge.exe', 'chrome.exe')) {
    foreach ($q in (Get-CimInstance Win32_Process -Filter "Name='$name'" | Where-Object { $_.CommandLine -match 'app-profile' })) {
      $h = [WarmNative]::FindForPid([uint32]$q.ProcessId)
      if ($h -ne [IntPtr]::Zero) { $rows += [pscustomobject]@{ Pid = $q.ProcessId; Handle = $h } }
    }
  }
  return $rows
}

# Someone already opened a window while the helper was starting: leave it alone.
if (@(AppWindowHandles).Count -gt 0) { Log 'warm: window already exists'; exit 0 }

$url = 'http://127.0.0.1:' + $hub.port + '/app?k=' + $hub.token
$profile = Join-Path $outDir 'app-profile'
$args = @(
  '--app=' + $url,
  '--user-data-dir=' + $profile,
  '--disable-extensions',
  '--no-first-run',
  '--no-default-browser-check',
  '--window-position=-32000,-32000',
  '--window-size=1280,860',
  # Keep the hidden window painting; otherwise Chromium throttles it and the
  # first show is a white flash.
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-features=CalculateNativeWinOcclusion'
)
try { Start-Process -FilePath $exe -ArgumentList $args } catch { Log ('warm: spawn failed ' + $_.Exception.Message); exit 0 }

for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Milliseconds 500
  $rows = @(AppWindowHandles)
  if ($rows.Count -gt 0) {
    $w = $rows[0]
    $h = [IntPtr]$w.Handle
    if ([WarmNative]::OffScreen($h)) {
      [WarmNative]::ShowWindow($h, 0) | Out-Null
      Log ('warm: parked pid=' + $w.Pid)
    } else {
      Log 'warm: window on screen, left visible'
    }
    exit 0
  }
}
Log 'warm: window did not appear'
