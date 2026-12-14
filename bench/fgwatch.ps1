param([string]$Out)
# 벤치마크 동안 전면 창이 바뀔 때마다 "밀리초|창 제목"을 기록합니다(100ms 간격).
Add-Type -TypeDefinition @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class Fgw {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  public static string T() { var s = new StringBuilder(300); GetWindowText(GetForegroundWindow(), s, 300); return s.ToString(); }
}
'@
$last = $null
while ($true) {
  $t = [Fgw]::T()
  if ($t -ne $last) {
    $ms = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
    Add-Content -Path $Out -Value "$ms|$t" -Encoding UTF8
    $last = $t
  }
  Start-Sleep -Milliseconds 100
}
