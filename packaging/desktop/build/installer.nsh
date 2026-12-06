# Interactive assisted installer only. Opt in to running the installed app.
!macro customFinishPage
  Function LaunchNekoFromFinish
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" ""
  FunctionEnd
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_TEXT "Launch Neko AI"
  !define MUI_FINISHPAGE_RUN_FUNCTION LaunchNekoFromFinish
  !define MUI_FINISHPAGE_RUN_NOTCHECKED
  !insertmacro MUI_PAGE_FINISH
!macroend
