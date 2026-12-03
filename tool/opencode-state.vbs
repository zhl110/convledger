Option Explicit
On Error Resume Next
Dim wmi, rows, row, cmd, sawCommand, interactive, re
Set wmi = GetObject("winmgmts:\\.\root\cimv2")
If Err.Number <> 0 Then WScript.Quit 0
Set rows = wmi.ExecQuery("SELECT CommandLine FROM Win32_Process WHERE Name='opencode.exe'")
If Err.Number <> 0 Then WScript.Quit 0
Set re = New RegExp
re.IgnoreCase = True
re.Pattern = "serve\s+--service|[\\/-]-service\b"
sawCommand = False
interactive = False
For Each row In rows
  cmd = LCase(Trim(row.CommandLine))
  If Err.Number <> 0 Then WScript.Quit 0
  If Len(cmd) > 0 Then
    sawCommand = True
    If Not re.Test(cmd) Then interactive = True
  End If
Next
If Not sawCommand Then
  WScript.Quit 2
ElseIf interactive Then
  WScript.Quit 2
Else
  WScript.Quit 1
End If
