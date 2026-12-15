param([string]$Out)
# 벤치마크 동안 전면 창이 바뀔 때마다 "밀리초|창 핸들|프로세스 이름"을 기록합니다(100ms 간격).
# 창 제목은 사용자의 다른 작업이 드러나므로 남기지 않고, 같은 창의 제목만 바뀐 것은 전환으로 세지 않습니다.
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class Fgw {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
}
'@
$last = [IntPtr]::Zero
while ($true) {
  $h = [Fgw]::GetForegroundWindow()
  if ($h -ne $last) {
    $p = 0; [void][Fgw]::GetWindowThreadProcessId($h, [ref]$p)
    $name = (Get-Process -Id $p -ErrorAction SilentlyContinue).ProcessName
    Add-Content -Path $Out -Value ("{0}|{1}|{2}" -f [DateTimeOffset]::Now.ToUnixTimeMilliseconds(), $h, $name) -Encoding UTF8
    $last = $h
  }
  Start-Sleep -Milliseconds 100
}
