Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)

' Run the bat file hidden (0 = hidden window)
WshShell.Run "cmd /c start-gestion-importadora.bat", 0, False

' Wait a moment for server to start, then open browser
WScript.Sleep 3000
WshShell.Run "http://localhost:5173", 1, False
