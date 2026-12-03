' Double-click launcher: ensure the hub is up, then open the dedicated app window.
' App-window only (2026-11-14): the hub gates on a token; plain browser access is 403.
Option Explicit
Dim fso, sh, here, root, logFile, rc, detail
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

' Node writes UTF-8; reading it as ANSI would mangle the failure reason.
Function ReadUtf8(path)
  Dim s, t
  t = ""
  On Error Resume Next
  Set s = CreateObject("ADODB.Stream")
  s.Type = 2
  s.Charset = "utf-8"
  s.Open
  s.LoadFromFile path
  t = s.ReadText(-1)
  s.Close
  On Error GoTo 0
  If Len(t) = 0 Then t = fso.OpenTextFile(path, 1).ReadAll
  ReadUtf8 = t
End Function
here = fso.GetParentFolderName(WScript.ScriptFullName)
root = fso.GetParentFolderName(here)
If Not fso.FolderExists(here & "\out") Then fso.CreateFolder(here & "\out")
logFile = here & "\out\open-app.log"
sh.CurrentDirectory = root
rc = sh.Run("cmd /c node """ & here & "\bin\convledger.mjs"" app > """ & logFile & """ 2>&1", 0, True)
If rc <> 0 Then
  detail = ""
  On Error Resume Next
  detail = ReadUtf8(logFile)
  On Error GoTo 0
  MsgBox "convledger app failed (exit " & rc & ")." & vbCrLf & vbCrLf & detail, 16, "convledger"
End If
WScript.Quit rc
