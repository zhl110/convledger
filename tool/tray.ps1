param(
  [string]$Root = '',
  [string]$Node = 'node',
  [switch]$Preview,
  [switch]$Smoke,
  [switch]$Restart
)

$ErrorActionPreference = 'Stop'
# Node writes UTF-8; PowerShell 5.1 otherwise decodes it as ANSI and garbles logs.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName Microsoft.VisualBasic

# A single tray icon per user session. A second launcher exits quietly.
# -Preview is a local visual-QA hook: it shows the menu on screen and skips the mutex.
# -Smoke is an internal QA hook: it runs one Show-App and exits.
# -Restart is an internal QA hook: it runs the exact menu restart path and exits.
if (-not $Preview -and -not $Smoke -and -not $Restart) {
  $mutex = New-Object System.Threading.Mutex($false, 'Local\ConvLedgerTray')
  if (-not $mutex.WaitOne(0)) { exit 0 }
}

# Windows 11 / modern menu chrome. The native ContextMenuStrip renders the
# classic Win95-style popup; this borderless form + owner-drawn rows keeps the
# tray menu consistent with the app (rounded corners, Segoe UI, hover pills).
# The icon is drawn as vector shapes at the exact target pixel size: scaling a
# big bitmap down to 16/24px is what made the old tray icon look blurry.
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

public static class TrayNative {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int n);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint msg, IntPtr w, IntPtr l, uint flags, uint timeout, out IntPtr result);
  public const uint WM_SETICON = 0x0080;
  public const uint WM_GETICON = 0x007F;

  // Chromium only gives the app window a 16px favicon; at 150% DPI the taskbar
  // button is 24px, so Windows upscales it and the icon looks blurry. The tray
  // draws the icon at the real pixel size and pushes it onto the window.
  public static long GetWindowIcon(IntPtr h, int which) {
    IntPtr r;
    if (SendMessageTimeout(h, WM_GETICON, new IntPtr(which), IntPtr.Zero, 2, 200, out r) == IntPtr.Zero) return 0;
    return r.ToInt64();
  }
  public static void SetWindowIcon(IntPtr h, int which, IntPtr ico) {
    IntPtr r;
    SendMessageTimeout(h, WM_SETICON, new IntPtr(which), ico, 2, 120, out r);
  }

  // Background processes are often denied SetForegroundWindow; attach to the
  // current foreground thread so a tray click really raises the app window.
  public static void ForceForeground(IntPtr h) {
    IntPtr fg = GetForegroundWindow();
    uint fgPid;
    uint fgThread = GetWindowThreadProcessId(fg, out fgPid);
    uint me = GetCurrentThreadId();
    if (fgThread != 0 && fgThread != me) {
      AttachThreadInput(me, fgThread, true);
      BringWindowToTop(h);
      SetForegroundWindow(h);
      AttachThreadInput(me, fgThread, false);
    } else {
      BringWindowToTop(h);
      SetForegroundWindow(h);
    }
  }

  // A hidden Edge window loses MainWindowHandle, so find it by pid + class.
  public static IntPtr FindAppWindow(uint pid) {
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
}

public static class TrayArt {
  // Same design as web/icons/icon-192-v2.png: ink bg / paper bubble / graphite line / signal-red anchor.
  // The tray pushes its own icon onto the app window every few seconds, so page favicon alone cannot fix it.
  static readonly Color Ink = Color.FromArgb(17, 17, 17);
  static readonly Color Paper = Color.FromArgb(245, 245, 245);
  static readonly Color Graphite = Color.FromArgb(55, 55, 55);
  static readonly Color Muted = Color.FromArgb(170, 170, 170);
  static readonly Color Signal = Color.FromArgb(220, 55, 60);

  public static Bitmap Render(int size, bool arrow) {
    Bitmap bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb);
    using (Graphics g = Graphics.FromImage(bmp)) {
      g.SmoothingMode = SmoothingMode.AntiAlias;
      g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      g.CompositingQuality = CompositingQuality.HighQuality;
      g.Clear(Color.Transparent);
      float u = size / 32f;
      float pad = 0.6f * u;
      using (GraphicsPath bg = RoundedRect(pad, pad, size - 2 * pad, size - 2 * pad, 7f * u))
      using (SolidBrush ink = new SolidBrush(Ink))
        g.FillPath(ink, bg);

      using (GraphicsPath bubble = BubblePath(u))
      using (SolidBrush paper = new SolidBrush(Paper))
        g.FillPath(paper, bubble);

      if (size >= 20) {
        using (Pen muted = new Pen(Muted, Math.Max(0.8f, 1.1f * u))) {
          muted.StartCap = LineCap.Round;
          muted.EndCap = LineCap.Round;
          g.DrawLine(muted, 9.2f * u, 11.5f * u, 9.2f * u, 19.5f * u);
        }
      }

      PointF a = new PointF(11.4f * u, 19.4f * u);
      PointF b = new PointF(16.8f * u, 12.4f * u);
      PointF c = new PointF(22.2f * u, 15.6f * u);
      using (Pen line = new Pen(Graphite, Math.Max(1.2f, 2.0f * u))) {
        line.StartCap = LineCap.Round;
        line.EndCap = LineCap.Round;
        line.LineJoin = LineJoin.Round;
        g.DrawLines(line, new PointF[] { a, b, c });
      }
      float r = Math.Max(1.2f, 1.9f * u);
      using (SolidBrush graphite = new SolidBrush(Graphite)) {
        g.FillEllipse(graphite, a.X - r, a.Y - r, r * 2, r * 2);
        g.FillEllipse(graphite, b.X - r, b.Y - r, r * 2, r * 2);
      }
      using (SolidBrush signal = new SolidBrush(Signal))
        g.FillEllipse(signal, c.X - r, c.Y - r, r * 2, r * 2);

      if (arrow) {
        using (Pen ap = new Pen(Signal, Math.Max(1.0f, 1.5f * u))) {
          ap.StartCap = LineCap.Round;
          ap.EndCap = LineCap.Round;
          float ax = c.X;
          float ay = c.Y + r + 0.6f * u;
          float by = c.Y + 5.2f * u;
          g.DrawLine(ap, ax, ay, ax, by);
          g.DrawLine(ap, ax - 1.8f * u, by - 1.8f * u, ax, by);
          g.DrawLine(ap, ax + 1.8f * u, by - 1.8f * u, ax, by);
        }
      }
    }
    return bmp;
  }

  static GraphicsPath RoundedRect(float x, float y, float w, float h, float r) {
    GraphicsPath p = new GraphicsPath();
    p.AddArc(x, y, r * 2, r * 2, 180, 90);
    p.AddArc(x + w - r * 2, y, r * 2, r * 2, 270, 90);
    p.AddArc(x + w - r * 2, y + h - r * 2, r * 2, r * 2, 0, 90);
    p.AddArc(x, y + h - r * 2, r * 2, r * 2, 90, 90);
    p.CloseFigure();
    return p;
  }

  static GraphicsPath BubblePath(float u) {
    GraphicsPath p = new GraphicsPath();
    RectangleF r = new RectangleF(6 * u, 6 * u, 20 * u, 14.5f * u);
    float rad = 3.2f * u;
    p.AddArc(r.X, r.Y, rad * 2, rad * 2, 180, 90);
    p.AddArc(r.Right - rad * 2, r.Y, rad * 2, rad * 2, 270, 90);
    p.AddArc(r.Right - rad * 2, r.Bottom - rad * 2, rad * 2, rad * 2, 0, 90);
    p.AddLine(r.Right - rad, r.Bottom, 14.2f * u, r.Bottom);
    p.AddLine(14.2f * u, r.Bottom, 11.2f * u, 24f * u);
    p.AddLine(11.2f * u, 24f * u, 9.8f * u, r.Bottom);
    p.AddLine(9.8f * u, r.Bottom, r.X + rad, r.Bottom);
    p.AddArc(r.X, r.Bottom - rad * 2, rad * 2, rad * 2, 90, 90);
    p.CloseFigure();
    return p;
  }
}

public class TrayShadowForm : Form {
  public int Radius = 10;
  public TrayShadowForm() {
    SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint
      | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
    FormBorderStyle = FormBorderStyle.None;
    ShowInTaskbar = false;
    TopMost = true;
    StartPosition = FormStartPosition.Manual;
    BackColor = Color.White;
    Padding = new Padding(0);
    AutoScaleMode = AutoScaleMode.None;
  }
  protected override CreateParams CreateParams {
    get { CreateParams cp = base.CreateParams; cp.ClassStyle |= 0x00020000; return cp; }
  }
  protected override void OnResize(EventArgs e) {
    base.OnResize(e);
    if (Width <= 0 || Height <= 0) return;
    using (GraphicsPath p = Round(new Rectangle(0, 0, Width, Height), Radius)) Region = new Region(p);
  }
  protected override void OnPaint(PaintEventArgs e) {
    base.OnPaint(e);
    e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
    float bw = Math.Max(1f, Radius / 10f);
    using (GraphicsPath p = Round(new Rectangle(0, 0, Width - 1, Height - 1), Radius))
    using (Pen pen = new Pen(Color.FromArgb(229, 231, 235), bw))
      e.Graphics.DrawPath(pen, p);
  }
  public static GraphicsPath Round(Rectangle r, int radius) {
    GraphicsPath p = new GraphicsPath();
    int d = Math.Max(2, radius) * 2;
    p.AddArc(r.X, r.Y, d, d, 180, 90);
    p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
    p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
    p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
    p.CloseFigure();
    return p;
  }
}

public class TrayToastForm : Form {
  public int Radius = 10;
  public TrayToastForm() {
    SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint
      | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
    FormBorderStyle = FormBorderStyle.None;
    ShowInTaskbar = false;
    TopMost = true;
    StartPosition = FormStartPosition.Manual;
    BackColor = Color.White;
    AutoScaleMode = AutoScaleMode.None;
  }
  // A notification must not steal focus from whatever the user is typing in.
  protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams {
    get { CreateParams cp = base.CreateParams; cp.ClassStyle |= 0x00020000; cp.ExStyle |= 0x08000000; return cp; }
  }
  protected override void OnResize(EventArgs e) {
    base.OnResize(e);
    if (Width <= 0 || Height <= 0) return;
    using (GraphicsPath p = TrayShadowForm.Round(new Rectangle(0, 0, Width, Height), Radius)) Region = new Region(p);
  }
  protected override void OnPaint(PaintEventArgs e) {
    base.OnPaint(e);
    e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
    float bw = Math.Max(1f, Radius / 10f);
    using (GraphicsPath p = TrayShadowForm.Round(new Rectangle(0, 0, Width - 1, Height - 1), Radius))
    using (Pen pen = new Pen(Color.FromArgb(229, 231, 235), bw))
      e.Graphics.DrawPath(pen, p);
  }
}

public class TrayMenuRow : Control {
  public string Glyph = "";
  public bool Danger = false;
  public float UiScale = 1f;
  private bool hover = false;
  private bool pressed = false;

  public TrayMenuRow() {
    SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint
      | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
    BackColor = Color.White;
    ForeColor = Color.FromArgb(31, 41, 55);
    Cursor = Cursors.Hand;
    Font = new Font("Microsoft YaHei UI", 10.5f, FontStyle.Regular, GraphicsUnit.Point);
  }
  int S(float v) { return (int)Math.Round(v * UiScale); }
  static Font GlyphFace() {
    try { Font f = new Font("Segoe Fluent Icons", 11f); if (f.Name == "Segoe Fluent Icons") return f; } catch {}
    try { Font f = new Font("Segoe MDL2 Assets", 11f); if (f.Name == "Segoe MDL2 Assets") return f; } catch {}
    return new Font("Segoe UI Symbol", 11f);
  }
  protected override void OnMouseEnter(EventArgs e) { hover = true; Invalidate(); base.OnMouseEnter(e); }
  protected override void OnMouseLeave(EventArgs e) { hover = false; pressed = false; Invalidate(); base.OnMouseLeave(e); }
  protected override void OnMouseDown(MouseEventArgs e) { pressed = true; Invalidate(); base.OnMouseDown(e); }
  protected override void OnMouseUp(MouseEventArgs e) { pressed = false; Invalidate(); base.OnMouseUp(e); }
  protected override void OnPaint(PaintEventArgs e) {
    Graphics g = e.Graphics;
    g.SmoothingMode = SmoothingMode.AntiAlias;
    if (hover) {
      Rectangle r = new Rectangle(S(4), S(2), Width - S(8), Height - S(4));
      Color bg = Danger
        ? (pressed ? Color.FromArgb(254, 226, 226) : Color.FromArgb(254, 242, 242))
        : (pressed ? Color.FromArgb(229, 231, 235) : Color.FromArgb(243, 244, 246));
      using (GraphicsPath path = TrayShadowForm.Round(r, Math.Max(3, S(7))))
      using (SolidBrush brush = new SolidBrush(bg)) g.FillPath(brush, path);
    }
    Color iconColor = Danger ? Color.FromArgb(185, 28, 28) : Color.FromArgb(107, 114, 128);
    using (Font f = GlyphFace())
      TextRenderer.DrawText(g, Glyph, f, new Rectangle(S(14), 0, S(22), Height), iconColor,
        TextFormatFlags.VerticalCenter | TextFormatFlags.HorizontalCenter | TextFormatFlags.NoPadding);
    Color textColor = Danger ? Color.FromArgb(185, 28, 28) : ForeColor;
    TextRenderer.DrawText(g, Text, Font, new Rectangle(S(44), 0, Width - S(54), Height), textColor,
      TextFormatFlags.VerticalCenter | TextFormatFlags.Left | TextFormatFlags.EndEllipsis);
  }
}
'@

# Per-monitor DPI awareness: without it Windows renders the 96-dpi window into
# a bitmap and scales it up (blurry text and icons on 125/150% displays).
try { [TrayNative]::SetProcessDPIAware() | Out-Null } catch { }
$scale = 1.0
try { $scale = [System.Windows.Forms.SystemInformation]::SmallIconSize.Width / 16.0 } catch { }
function Sx([double]$v) { [int][Math]::Round($v * $scale) }

$root = if ($Root) { $Root } else { Split-Path -Parent $PSScriptRoot }
$bin = Join-Path $root 'tool\bin\convledger.mjs'

function Log([string]$msg) {
  try {
    $dir = Join-Path $root 'tool\out'
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    $line = (Get-Date -Format 's') + ' ' + $msg + [Environment]::NewLine
    [System.IO.File]::AppendAllText((Join-Path $dir 'tray.log'), $line, (New-Object System.Text.UTF8Encoding($false)))
  } catch { }
}

# The tray may be launched through wscript with paths containing spaces. A
# mis-quoted -Node argument turns into "C:\Program" and every open click then
# fails silently; resolve the real node.exe here instead of trusting the flag.
function Resolve-Node([string]$hint) {
  $cands = @()
  if ($hint) { $cands += $hint }
  if ($env:ProgramFiles) { $cands += (Join-Path $env:ProgramFiles 'nodejs\node.exe') }
  if (${env:ProgramFiles(x86)}) { $cands += (Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe') }
  if ($env:LOCALAPPDATA) { $cands += (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe') }
  foreach ($c in $cands) {
    if ($c -and (Test-Path $c)) { return $c }
  }
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}
$nodeExe = Resolve-Node $Node
Log ("start root=" + $root + " node=" + ($(if ($nodeExe) { $nodeExe } else { '(missing)' })))

# Chinese labels are built from code points so this script stays pure ASCII:
# Windows PowerShell 5.1 reads BOM-less files as ANSI and would garble literals.
function Ch([int[]]$codes) { -join ($codes | ForEach-Object { [char]$_ }) }
$openLabel = Ch @(0x6253, 0x5F00)          # "open"
$restartLabel = Ch @(0x91CD, 0x542F)       # "restart"
$exitLabel = Ch @(0x9000, 0x51FA)          # "exit"
$tip = 'ConvLedger - ' + (Ch @(0x672C, 0x673A, 0x770B, 0x677F))  # "local dashboard"

function AppWindows {
  try {
    $rows = @()
    foreach ($exe in @('msedge.exe', 'chrome.exe')) {
      $procs = Get-CimInstance Win32_Process -Filter "Name='$exe'" |
        Where-Object { $_.CommandLine -match 'app-profile' }
      foreach ($q in $procs) {
        $p = Get-Process -Id $q.ProcessId -ErrorAction SilentlyContinue
        if (-not $p) { continue }
        $h = [TrayNative]::FindAppWindow([uint32]$p.Id)
        if ($h -eq [IntPtr]::Zero) { continue }
        $rows += [pscustomobject]@{ Id = $p.Id; Handle = $h; Visible = [TrayNative]::IsWindowVisible($h) }
      }
    }
    return $rows
  } catch { return @() }
}

# A self-drawn toast card instead of NotifyIcon balloons: Windows shows those
# under the "Windows PowerShell" app name with its own icon, which looks like
# an error from the shell rather than from ConvLedger.
$script:toast = $null
$script:toastTimer = $null
function Close-Toast {
  if ($script:toastTimer) { try { $script:toastTimer.Stop() } catch { }; $script:toastTimer = $null }
  if ($script:toast) { try { $script:toast.Close() } catch { }; $script:toast = $null }
}
function Show-OutageToast([string]$title, [string]$msg) {
  try {
    Close-Toast
    $w = Sx 380
    $pad = Sx 16
    $f = New-Object TrayToastForm
    $f.Width = $w
    $accent = New-Object System.Windows.Forms.Panel
    $accent.BackColor = [System.Drawing.Color]::FromArgb(138, 28, 34)
    $accent.Location = New-Object System.Drawing.Point(0, 0)
    $accent.Width = Sx 5
    $f.Controls.Add($accent)
    $head = New-Object System.Windows.Forms.Label
    $head.Text = $title
    $head.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 10.5, [System.Drawing.FontStyle]::Bold)
    $head.ForeColor = [System.Drawing.Color]::FromArgb(138, 28, 34)
    $head.AutoSize = $true
    $head.Location = New-Object System.Drawing.Point($pad, (Sx 12))
    $f.Controls.Add($head)
    $close = New-Object System.Windows.Forms.Label
    $close.Text = [string][char]0x00D7
    $close.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 12)
    $close.ForeColor = [System.Drawing.Color]::FromArgb(107, 114, 128)
    $close.AutoSize = $false
    $close.TextAlign = [System.Drawing.ContentAlignment]::MiddleCenter
    $close.Size = New-Object System.Drawing.Size((Sx 24), (Sx 24))
    $close.Location = New-Object System.Drawing.Point(($w - (Sx 24) - (Sx 8)), (Sx 6))
    $close.Cursor = [System.Windows.Forms.Cursors]::Hand
    $f.Controls.Add($close)
    $body = New-Object System.Windows.Forms.Label
    $body.Text = $msg
    $body.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 9.5)
    $body.ForeColor = [System.Drawing.Color]::FromArgb(31, 41, 55)
    $body.AutoSize = $true
    $body.MaximumSize = New-Object System.Drawing.Size(($w - $pad * 2), 0)
    $body.Location = New-Object System.Drawing.Point($pad, ($head.Bottom + (Sx 5)))
    $f.Controls.Add($body)
    $hint = New-Object System.Windows.Forms.Label
    $hint.Text = (Ch @(0x70B9,0x51FB,0x6253,0x5F00)) + ' ConvLedger' + (Ch @(0xFF0C,0x81EA,0x52A8,0x6536,0x8D77))
    $hint.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 8.5)
    $hint.ForeColor = [System.Drawing.Color]::FromArgb(156, 163, 175)
    $hint.AutoSize = $true
    $hint.Location = New-Object System.Drawing.Point($pad, ($body.Bottom + (Sx 7)))
    $f.Controls.Add($hint)
    $f.Height = $hint.Bottom + (Sx 11)
    $accent.Height = $f.Height
    $wa = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    $f.Location = New-Object System.Drawing.Point(($wa.Right - $f.Width - (Sx 12)), ($wa.Bottom - $f.Height - (Sx 12)))
    foreach ($c in @($f, $accent, $head, $body, $hint)) { $c.add_Click({ Start-App; Close-Toast }) }
    $close.add_Click({ Close-Toast })
    $t = New-Object System.Windows.Forms.Timer
    $t.Interval = 7000
    $t.add_Tick({ Close-Toast })
    $t.Start()
    $script:toast = $f
    $script:toastTimer = $t
    Log ('toast-show ' + $f.Width + 'x' + $f.Height + ' at ' + $f.Location.X + ',' + $f.Location.Y)
    $f.Show()
  } catch { Log ('toast-err: ' + $_.Exception.Message) }
}

function Notify-Fail([string]$msg, [string]$title = '') {
  Log ('fail: ' + $msg)
  if (-not $title) { $title = 'ConvLedger' }
  Show-OutageToast $title $msg
}

function Start-App {
  if (-not $nodeExe) { Notify-Fail ((Ch @(0x627E,0x4E0D,0x5230)) + ' node.exe' + (Ch @(0xFF0C,0x5E94,0x7528,0x7A97,0x6253,0x4E0D,0x5F00))); return }
  if (-not (Test-Path $bin)) { Notify-Fail ((Ch @(0x627E,0x4E0D,0x5230)) + ' ' + $bin); return }
  # A warm window parked off-screen may still be closing after Show-App posted
  # WM_CLOSE. Wait for it to go away so the launcher cannot reuse a stale handle.
  for ($i = 0; $i -lt 12 -and @(AppWindows).Count -gt 0; $i++) { Start-Sleep -Milliseconds 250 }
  try {
    $env:CONVLEDGER_NO_TRAY = '1'
    $stdout = Join-Path $root 'tool\out\tray-app.log'
    # Start-Process copies the environment into a case-insensitive dictionary.
    # Machines that carry both HTTPS_PROXY and https_proxy make it throw
    # "item with the same key has already been added" before node ever starts.
    & $nodeExe $bin app 2>&1 | Out-File -FilePath $stdout -Encoding utf8
    $code = $LASTEXITCODE
    if ($code -ne 0) {
      Notify-Fail ((Ch @(0x6253,0x5F00,0x5E94,0x7528,0x7A97,0x5931,0x8D25,0xFF1A)) + ' exit=' + $code + ' tool\out\tray-app.log')
      return
    }
    Log 'open app'
    # 2026-11-27: no "opening board" balloon on success - the window appears on its own.
    # Notify-Fail still shows an Error balloon when something actually breaks.
  } catch { Notify-Fail ((Ch @(0x6253,0x5F00,0x5E94,0x7528,0x7A97,0x5931,0x8D25,0xFF1A)) + $_.Exception.Message) }
}

# Left click / the menu's open row always lands on the live window: restore +
# foreground an existing one, and only spawn a new app window when none exists.
# The old path re-spawned `convledger app` every click and relied on its lock to
# focus, which could silently do nothing while the window stayed behind.
function Show-App {
  # If a warm window is being parked, wait for it instead of opening a second one.
  if ($script:warmProc) {
    try {
      if (-not $script:warmProc.HasExited) {
        for ($i = 0; $i -lt 24 -and @(AppWindows).Count -eq 0; $i++) { Start-Sleep -Milliseconds 250 }
      }
    } catch { }
  }
  $wins = @(AppWindows)
  Sync-AppIcons $wins
  $visible = @($wins | Where-Object { $_.Visible })
  Log ('show: windows=' + $wins.Count + ' visible=' + $visible.Count)
  # Only a VISIBLE window is a real board. Close parked copies before reopening
  # through the normal launcher so there is exactly one live board.
  foreach ($w in $wins) {
    if (-not $w.Visible) { try { [TrayNative]::PostMessage([IntPtr]$w.Handle, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null } catch { } }
  }
  if ($visible.Count -gt 0) {
    foreach ($w in $visible) {
      $h = [IntPtr]$w.Handle
      if ($h -eq [IntPtr]::Zero) { continue }
      [TrayNative]::ShowWindowAsync($h, 9) | Out-Null
      try { [TrayNative]::ForceForeground($h) } catch { try { [TrayNative]::SetForegroundWindow($h) | Out-Null } catch { } }
      try { [Microsoft.VisualBasic.Interaction]::AppActivate($w.Id) | Out-Null } catch { }
    }
    $script:hadVisible = $true
    return
  }
  # No real board: the parked copy has been asked to close. Start-App goes
  # through openAppWindow's single-instance lock and reads the current hub
  # token, so the new window has a live page and there is exactly one board.
  Start-App
}

function Get-AppProcs {
  try {
    return @(Get-CimInstance Win32_Process | Where-Object {
      ($_.Name -eq 'msedge.exe' -or $_.Name -eq 'chrome.exe') -and $_.CommandLine -match 'app-profile'
    })
  } catch { return @() }
}

function Stop-WarmHelper {
  try {
    Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
      Where-Object { $_.CommandLine -match 'warm-app\.ps1' } |
      ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch { } }
  } catch { }
  $script:warmProc = $null
}

# Restart must really close the old page: Edge ignores a plain WM_CLOSE often
# enough that `convledger app` would just focus the stale window. Close politely,
# then force-kill only processes using our dedicated app-profile, and wait until
# they are gone before opening a new page.
function Stop-AppWindow {
  foreach ($w in @(AppWindows)) {
    try {
      $p = Get-Process -Id $w.Id -ErrorAction SilentlyContinue
      if ($p) { $p.CloseMainWindow() | Out-Null }
      if ($w.Handle -ne [IntPtr]::Zero) {
        [TrayNative]::PostMessage([IntPtr]$w.Handle, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
      }
    } catch { }
  }
  for ($i = 0; $i -lt 12 -and @(AppWindows).Count -gt 0; $i++) { Start-Sleep -Milliseconds 150 }
  foreach ($q in @(Get-AppProcs)) {
    try { Stop-Process -Id $q.ProcessId -Force -ErrorAction SilentlyContinue } catch { }
  }
  for ($i = 0; $i -lt 40 -and @(Get-AppProcs).Count -gt 0; $i++) { Start-Sleep -Milliseconds 150 }
}

$script:suppressWarm = $false
$script:hadVisible = $false
$script:warmProc = $null

# Closing the Edge app window destroys the renderer. To make the next click feel
# like "the window was only minimized", a detached helper immediately parks a
# fresh window off-screen and hides it. Showing it later does not reload the page.
function Start-WarmHelper {
  if ($script:suppressWarm) { return }
  if ($script:warmProc) {
    try { if (-not $script:warmProc.HasExited) { return } } catch { }
  }
  $helper = Join-Path $root 'tool\warm-app.ps1'
  if (-not (Test-Path $helper)) { return }
  try {
    $line = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "{0}" -Root "{1}"' -f $helper, $root
    $script:warmProc = Start-Process -FilePath 'powershell.exe' -ArgumentList $line -WindowStyle Hidden -PassThru
    Log 'warm helper started'
  } catch { Log ('warm helper fail: ' + $_.Exception.Message) }
}

function Restart-App {
  # Delegate to the CLI, not to a copy of the sequence frozen in this tray process.
  # The command closes every app-profile browser process, kills the hub and waits
  # for the port to free, then opens a fresh window with fresh=1 (no old snapshot).
  $script:suppressWarm = $true
  Stop-WarmHelper
  if (-not $nodeExe -or -not (Test-Path $bin)) {
    Notify-Fail ((Ch @(0x91CD,0x542F,0x5931,0x8D25,0xFF1A)) + ' node/convledger missing')
    $script:suppressWarm = $false
    return
  }
  try {
    $env:CONVLEDGER_NO_TRAY = '1'
    $stdout = Join-Path $root 'tool\out\tray-restart.log'
    # Same env-dictionary trap as Start-App: call node directly instead of Start-Process.
    & $nodeExe $bin restart 2>&1 | Out-File -FilePath $stdout -Encoding utf8
    $code = $LASTEXITCODE
    if ($code -ne 0) {
      Notify-Fail ((Ch @(0x91CD,0x542F,0x5931,0x8D25,0xFF1A)) + ' exit=' + $code + ' tool\out\tray-restart.log')
    } else {
      Log 'restart done'
    }
  } catch {
    Notify-Fail ((Ch @(0x91CD,0x542F,0x5931,0x8D25,0xFF1A)) + $_.Exception.Message)
  }
  $script:hadVisible = $false
  Start-Sleep -Milliseconds 500
  $script:suppressWarm = $false
}

# Keep the hub warm while the tray exists. Closing the app window used to leave
# only the 10-minute idle countdown; the first click after that rebuilt every
# snapshot. A /health ping every 4 minutes refreshes the hub's lastSeen.
function Keep-HubWarm {
  try {
    $port = 8765
    $hf = Join-Path $root 'tool\out\hub.json'
    if (Test-Path $hf) {
      $o = Get-Content $hf -Raw | ConvertFrom-Json
      if ($o.port) { $port = [int]$o.port }
    }
    Invoke-WebRequest -UseBasicParsing -Uri ("http://127.0.0.1:$port/health") -TimeoutSec 6 | Out-Null
  } catch { }
}

# One balloon per LLM outage. /outage.json is tiny; the text comes from the hub
# so this file can stay pure ASCII.
$script:outageSince = ''
function Check-LlmOutage {
  try {
    $port = 8765
    $key = ''
    $hf = Join-Path $root 'tool\out\hub.json'
    if (Test-Path $hf) {
      $o = Get-Content $hf -Raw | ConvertFrom-Json
      if ($o.port) { $port = [int]$o.port }
      if ($o.token) { $key = [string]$o.token }
    }
    $headers = @{}
    if ($key) { $headers['x-hub-key'] = $key }
    $r = Invoke-WebRequest -UseBasicParsing -Uri ("http://127.0.0.1:$port/outage.json") -Headers $headers -TimeoutSec 2
    $j = $r.Content | ConvertFrom-Json
    $since = ''
    if ($j -and $j.outage) { $since = [string]$j.outage.since }
    if (-not $since) { $script:outageSince = ''; return }
    if ($script:outageSince -eq $since) { return }
    $script:outageSince = $since
    $msg = ''
    if ($j.outage.text) { $msg = [string]$j.outage.text }
    if (-not $msg) { $msg = 'LLM outage: all endpoints and models failed' }
    Notify-Fail $msg (Ch @(0x6A21,0x578B,0x65AD,0x4F9B))
  } catch { Log ('outage-poll-err: ' + $_.Exception.Message) }
}

# The hub no longer exits after an idle period. The tray owns its lifetime:
# quitting the tray stops the shared hub explicitly so nothing is left running.
function Stop-Hub {
  if (-not $nodeExe -or -not (Test-Path $bin)) { return }
  try {
    $env:CONVLEDGER_NO_TRAY = '1'
    Start-Process -FilePath $nodeExe -ArgumentList @($bin, 'map', '--stop') -WorkingDirectory $root -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue | Out-Null
    Log 'hub stopped'
  } catch { Log ('hub stop fail: ' + $_.Exception.Message) }
}

# ---- custom menu -----------------------------------------------------------
$menu = New-Object TrayShadowForm
$menu.Radius = [Math]::Max(4, (Sx 10))
$menu.ClientSize = New-Object System.Drawing.Size((Sx 212), (Sx 161))

$trayBmp = $null
$trayHicon = [IntPtr]::Zero
$appIcon = $null
try {
  $iconPx = [Math]::Max(16, [int][System.Windows.Forms.SystemInformation]::SmallIconSize.Width)
  $trayBmp = [TrayArt]::Render($iconPx, $true)
  $trayHicon = $trayBmp.GetHicon()
  $appIcon = [System.Drawing.Icon]::FromHandle($trayHicon)
} catch { }

# The taskbar button uses the window icon, which Chromium sets from a 16px
# favicon (the favicon database caps it there). Render our own at the exact
# small/large icon sizes and keep both handles for the life of the tray.
$script:winIconSmall = [IntPtr]::Zero
$script:winIconBig = [IntPtr]::Zero
try {
  $smPx = [Math]::Max(16, [int][System.Windows.Forms.SystemInformation]::SmallIconSize.Width)
  $bgPx = [Math]::Max(32, [int][System.Windows.Forms.SystemInformation]::IconSize.Width)
  $script:winIconSmall = [TrayArt]::Render($smPx, $true).GetHicon()
  $script:winIconBig = [TrayArt]::Render($bgPx, $true).GetHicon()
  Log ('win icon: ' + $smPx + '/' + $bgPx)
} catch { }

function Sync-AppIcons([object]$wins = $null) {
  if ($script:winIconSmall -eq [IntPtr]::Zero) { return }
  if ($null -eq $wins) { $wins = @(AppWindows) }
  foreach ($w in @($wins)) {
    $h = [IntPtr]$w.Handle
    if ($h -eq [IntPtr]::Zero) { continue }
    try {
      if ([TrayNative]::GetWindowIcon($h, 0) -ne $script:winIconSmall.ToInt64()) {
        [TrayNative]::SetWindowIcon($h, 0, $script:winIconSmall)
        if ($script:winIconBig -ne [IntPtr]::Zero) { [TrayNative]::SetWindowIcon($h, 1, $script:winIconBig) }
        Log ('win icon set pid=' + $w.Id)
      }
    } catch { }
  }
}

$iconBox = New-Object System.Windows.Forms.PictureBox
$iconBox.Bounds = New-Object System.Drawing.Rectangle((Sx 14), (Sx 12), (Sx 18), (Sx 18))
$iconBox.SizeMode = [System.Windows.Forms.PictureBoxSizeMode]::Zoom
try { $iconBox.Image = [TrayArt]::Render([Math]::Max(18, (Sx 18)), $true) } catch { }
$menu.Controls.Add($iconBox)

$head = New-Object System.Windows.Forms.Label
$head.Text = 'ConvLedger'
$head.Font = New-Object System.Drawing.Font('Segoe UI Semibold', 10.5)
$head.ForeColor = [System.Drawing.Color]::FromArgb(17, 24, 39)
$head.AutoSize = $true
$head.Location = New-Object System.Drawing.Point((Sx 40), (Sx 12))
$menu.Controls.Add($head)

$line = New-Object System.Windows.Forms.Label
$line.BackColor = [System.Drawing.Color]::FromArgb(243, 244, 246)
$line.Bounds = New-Object System.Drawing.Rectangle((Sx 12), (Sx 41), (Sx 188), [Math]::Max(1, (Sx 1)))
$menu.Controls.Add($line)

function New-Row([string]$text, [int]$glyph, [int]$y, [bool]$danger) {
  $r = New-Object TrayMenuRow
  $r.Text = $text
  $r.Glyph = ([string][char]$glyph)
  $r.Danger = $danger
  $r.UiScale = [float]$scale
  $r.Bounds = New-Object System.Drawing.Rectangle((Sx 4), $y, (Sx 204), (Sx 36))
  return $r
}

$openRow = New-Row $openLabel 0xE8A7 (Sx 45) $false      # OpenFile
$restartRow = New-Row $restartLabel 0xE72C (Sx 81) $false # Refresh
$exitRow = New-Row $exitLabel 0xE7E8 (Sx 117) $true       # PowerButton
$menu.Controls.AddRange(@($openRow, $restartRow, $exitRow))

function Show-Menu([System.Drawing.Point]$pt) {
  $area = [System.Windows.Forms.Screen]::FromPoint($pt).WorkingArea
  $x = [Math]::Min([Math]::Max($area.Left, $pt.X - $menu.Width + (Sx 12)), $area.Right - $menu.Width)
  $y = [Math]::Min([Math]::Max($area.Top, $pt.Y - $menu.Height - (Sx 10)), $area.Bottom - $menu.Height)
  $menu.Location = New-Object System.Drawing.Point($x, $y)
  $menu.Show()
  $menu.Activate()
}

$openRow.add_Click({ $menu.Hide(); Show-App })
$restartRow.add_Click({ $menu.Hide(); Restart-App })
$menu.add_Deactivate({ if ($menu.Visible) { $menu.Hide() } })

$ni = New-Object System.Windows.Forms.NotifyIcon
if ($appIcon) { try { $ni.Icon = $appIcon } catch { } }
if (-not $ni.Icon) { $ni.Icon = [System.Drawing.SystemIcons]::Application }
$ni.Text = $tip
$ni.Visible = $false

$exitRow.add_Click({
  $script:suppressWarm = $true
  if ($script:warmProc) { try { Stop-Process -Id $script:warmProc.Id -Force } catch { } }
  $menu.Hide()
  Stop-AppWindow
  Stop-Hub
  $ni.Visible = $false
  $ni.Dispose()
  $ctx.ExitThread()
})

$ni.add_MouseClick({
  param($sender, $e)
  if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) { Show-App }
  elseif ($e.Button -eq [System.Windows.Forms.MouseButtons]::Right) { Show-Menu ([System.Windows.Forms.Cursor]::Position) }
})

$ctx = New-Object System.Windows.Forms.ApplicationContext

if ($Restart) {
  Restart-App
  exit 0
}

if ($Smoke) {
  Show-App
  Start-Sleep -Seconds 8
  Log ('smoke: windows=' + @(AppWindows).Count)
  exit 0
}

if ($Preview) {
  # Visual QA only: draw the menu on screen, no tray icon, same rendering path.
  $ni.Visible = $false
  $t = New-Object System.Windows.Forms.Timer
  $t.Interval = 400
  $t.add_Tick({
    $t.Stop()
    $area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    Show-Menu (New-Object System.Drawing.Point(($area.Right - 640), ($area.Bottom - 520)))
  })
  $t.Start()
} else {
  $ni.Visible = $true
  $beat = New-Object System.Windows.Forms.Timer
  $beat.Interval = 240000
  $beat.add_Tick({ Keep-HubWarm })
  $beat.Start()

  $watch = New-Object System.Windows.Forms.Timer
  $watch.Interval = 1500
  $watch.add_Tick({
    if ($script:suppressWarm) { return }
    $wins = @(AppWindows)
    Sync-AppIcons $wins
    if ($wins.Count -gt 0) {
      if (@($wins | Where-Object { $_.Visible }).Count -gt 0) { $script:hadVisible = $true }
      return
    }
    if ($script:hadVisible) {
      $script:hadVisible = $false
      Start-WarmHelper
    }
  })
  $watch.Start()

  $outageWatch = New-Object System.Windows.Forms.Timer
  $outageWatch.Interval = 30000
  $outageWatch.add_Tick({ Check-LlmOutage })
  $outageWatch.Start()
  Check-LlmOutage
}

try { Sync-AppIcons } catch { }

[System.Windows.Forms.Application]::Run($ctx)
