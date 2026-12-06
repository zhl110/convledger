param(
  [string]$Root = '',
  [switch]$First
)

$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public class AppWindowNative {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder name, int count);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int command);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  public static int HideAll(uint pid, IntPtr keep) {
    int n = 0;
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      uint owner;
      GetWindowThreadProcessId(h, out owner);
      if (owner != pid) return true;
      if (h == keep) return true;
      var name = new StringBuilder(256);
      GetClassName(h, name, name.Capacity);
      if (name.ToString() != "Chrome_WidgetWin_1") return true;
      if (!IsWindowVisible(h)) return true;
      ShowWindow(h, 0);
      n++;
      return true;
    }, IntPtr.Zero);
    return n;
  }
  public static long Area(IntPtr h) {
    RECT r;
    if (!GetWindowRect(h, out r)) return 0;
    return (long)(r.Right - r.Left) * (long)(r.Bottom - r.Top);
  }
  public static IntPtr Find(uint pid) {
    IntPtr best = IntPtr.Zero;
    long bestArea = 0;
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      uint owner;
      GetWindowThreadProcessId(h, out owner);
      if (owner != pid) return true;
      var name = new StringBuilder(256);
      GetClassName(h, name, name.Capacity);
      if (name.ToString() != "Chrome_WidgetWin_1") return true;
      RECT r;
      if (!GetWindowRect(h, out r)) return true;
      long area = (long)(r.Right - r.Left) * (r.Bottom - r.Top);
      if (area <= bestArea) return true;
      bestArea = area;
      best = h;
      return true;
    }, IntPtr.Zero);
    return best;
  }
  public static string Title(IntPtr h) {
    var text = new StringBuilder(512);
    GetWindowText(h, text, text.Capacity);
    return text.ToString();
  }
}
'@

$root = if ($Root) { $Root } else { Split-Path -Parent $PSScriptRoot }
$outDir = Join-Path $root 'tool\out'
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }
function Log([string]$message) {
  try { Add-Content -LiteralPath (Join-Path $outDir 'app-window.log') -Value ((Get-Date -Format 's') + ' ' + $message) } catch { }
}

$browser = $env:CONVLEDGER_APP_BROWSER
$url = $env:CONVLEDGER_APP_URL
$profile = $env:CONVLEDGER_APP_PROFILE
if (-not $browser -or -not (Test-Path $browser)) { throw 'browser not found' }
if (-not $url -or -not $profile) { throw 'app launch environment incomplete' }

$browserArgs = @(
  "--app=$url"
  "--user-data-dir=$profile"
  '--disable-extensions'
  '--no-first-run'
  '--no-default-browser-check'
)
if ($First) { $browserArgs += '--window-size=1280,860' }

$profileNative = $profile.Replace('/', '\')
function ProfilePids {
  @(Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" | Where-Object {
    $_.CommandLine -and ($_.CommandLine.Contains($profile) -or $_.CommandLine.Contains($profileNative))
  } | ForEach-Object { [uint32]$_.ProcessId })
}

$clock = [System.Diagnostics.Stopwatch]::StartNew()
try {
  $launchArgs = @($browserArgs | ForEach-Object { if ($_ -match '\s') { '"' + $_.Replace('"', '\"') + '"' } else { $_ } })
  $profilePids = @(ProfilePids)
  Log ('spawn-begin rawArgc=' + $browserArgs.Count + ' argc=' + $launchArgs.Count)
  $startInfo = New-Object System.Diagnostics.ProcessStartInfo
  $startInfo.FileName = $browser
  $startInfo.Arguments = $launchArgs -join ' '
  $startInfo.UseShellExecute = $false
  $startInfo.CreateNoWindow = $true
  $startInfo.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
  $process = [System.Diagnostics.Process]::Start($startInfo)
  Log ('spawn-return pid=' + $process.Id + ' elapsedMs=' + [int]$clock.Elapsed.TotalMilliseconds)
  $windowStates = @{}
  $lastProfileCount = $profilePids.Count
  for ($i = 0; $i -lt 3000; $i++) {
    if ($process.HasExited -and ($i % 100) -eq 0) {
      $profilePids = @(ProfilePids)
      if ($profilePids.Count -ne $lastProfileCount) {
        Log ('profile count=' + $profilePids.Count + ' ms=' + [int]$clock.Elapsed.TotalMilliseconds)
        $lastProfileCount = $profilePids.Count
      }
    }
    $candidatePids = @($profilePids) + @([uint32]$process.Id)
    foreach ($candidatePid in $candidatePids) {
      $handle = [AppWindowNative]::Find($candidatePid)
      if ($handle -eq [IntPtr]::Zero) { continue }
      $visible = [AppWindowNative]::IsWindowVisible($handle)
      $state = "$visible"
      if (-not $windowStates.ContainsKey($handle)) {
        $windowStates[$handle] = $state
        Log ('window pid=' + $candidatePid + ' visible=' + $visible + ' elapsedMs=' + [int]$clock.Elapsed.TotalMilliseconds)
      }
      $title = [AppWindowNative]::Title($handle)
      if ($title -eq 'Convledger') {
        Start-Sleep -Milliseconds 50
        [AppWindowNative]::ShowWindow($handle, 9) | Out-Null
        [AppWindowNative]::SetForegroundWindow($handle) | Out-Null
        Log ('ready pid=' + $candidatePid + ' elapsedMs=' + [int]$clock.Elapsed.TotalMilliseconds)
        exit 0
      }
      # Chromium re-shows the widget before the title is ready, and a 0,0 helper
      # window would leak a white flash. Old strategy: hide EVERY visible widget,
      # wait for the title, then re-show -- that flashed a fake window (~0.1s) and
      # left a ~1.7s dead gap before the real UI (app-window.log: window->hide->ready).
      # New strategy (2026-12-05): the MAIN window stays visible from the first
      # frame -- app.html has inline first-paint styling (whole-screen boot skeleton,
      # not a white flash), so opening gives immediate "software is open" feedback;
      # only small helper widgets get hidden. Main-window decision by area:
      # >= 60000px^2 (about 300x200); the 0,0 helper is tiny.
      $isMain = [AppWindowNative]::Area($handle) -ge 60000
      if ($isMain) {
        if ($visible -and -not $windowStates.ContainsKey('kept' + $handle)) {
          $windowStates['kept' + $handle] = 'True'
          Log ('keep-main pid=' + $candidatePid + ' elapsedMs=' + [int]$clock.Elapsed.TotalMilliseconds)
        }
        $hidden = [AppWindowNative]::HideAll($candidatePid, $handle)
        if ($hidden -gt 0) {
          Log ('hide-helpers pid=' + $candidatePid + ' n=' + $hidden + ' elapsedMs=' + [int]$clock.Elapsed.TotalMilliseconds)
        }
      } else {
        if ($visible) {
          [AppWindowNative]::ShowWindow($handle, 0) | Out-Null
          $windowStates[$handle] = 'False'
          Log ('hide pid=' + $candidatePid + ' elapsedMs=' + [int]$clock.Elapsed.TotalMilliseconds)
        }
        $hidden = [AppWindowNative]::HideAll($candidatePid, [IntPtr]::Zero)
        if ($hidden -gt 0) {
          Log ('hide-all pid=' + $candidatePid + ' n=' + $hidden + ' elapsedMs=' + [int]$clock.Elapsed.TotalMilliseconds)
        }
      }
    }
    Start-Sleep -Milliseconds 5
  }
  Log ('timeout pid=' + $process.Id)
  throw 'app window did not become ready'
} catch {
  Log ('fail: ' + $_.Exception.Message)
  throw
}
