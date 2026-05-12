Set WshShell = CreateObject("WScript.Shell")
strBaseDir = "e:\ksmstore"
WshShell.CurrentDirectory = strBaseDir & "\ksm-builder"

strExe = "node_modules\electron\dist\electron.exe"
' Flags para evitar errores de cache y permisos de GPU
strFlags = "--disable-gpu-shader-disk-cache --disable-gpu --no-sandbox"

' Ejecutar via cmd oculto para maxima compatibilidad
WshShell.Run "cmd /c " & chr(34) & strExe & chr(34) & " . " & strFlags, 0, False
Set WshShell = Nothing
