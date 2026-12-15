# 인자로 받은 창 핸들 중 아직 있는 것을 한 줄에 하나씩 출력합니다(벤치마크가 측정 중에 생겼다 사라진 창을 가려낼 때 씁니다).
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class Fga { [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h); }
'@
foreach ($h in $args) { if ([Fga]::IsWindow([IntPtr][long]$h)) { $h } }
