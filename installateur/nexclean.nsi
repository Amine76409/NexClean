; L'installateur de NexClean. Tout va dans le dossier de l'utilisateur :
; aucun droit administrateur n'est demande
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"
Name "NexClean"
OutFile "${SORTIE}"
InstallDir "$LOCALAPPDATA\Programs\NexClean"
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "NexClean"
VIAddVersionKey "FileDescription" "Installation de NexClean"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Amine Kouaidi"
!define RETRAIT "Software\Microsoft\Windows\CurrentVersion\Uninstall\NexClean"
!define MUI_ICON "nexclean.ico"
!define MUI_UNICON "nexclean.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\NexClean.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"

; Un fichier verrouille veut dire que NexClean est ouvert
!macro VERIFIER_FERME
  verifier_ferme:
  IfFileExists "$INSTDIR\NexClean.exe" 0 ferme
  ClearErrors
  FileOpen $0 "$INSTDIR\NexClean.exe" a
  IfErrors 0 libre
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "NexClean est ouvert. Ferme-le, puis réessaie." /SD IDCANCEL IDRETRY verifier_ferme
  Abort
  libre:
  FileClose $0
  ferme:
!macroend

Section
  !insertmacro VERIFIER_FERME
  ; On efface seulement ce que NexClean a installe, jamais tout le dossier a l'aveugle
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  SetOutPath "$INSTDIR"
  File /r "${SOURCE}/*.*"
  WriteUninstaller "$INSTDIR\Desinstaller.exe"
  CreateShortCut "$SMPROGRAMS\NexClean.lnk" "$INSTDIR\NexClean.exe"
  WriteRegStr HKCU "${RETRAIT}" "DisplayName" "NexClean"
  WriteRegStr HKCU "${RETRAIT}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${RETRAIT}" "Publisher" "Amine Kouaidi"
  WriteRegStr HKCU "${RETRAIT}" "DisplayIcon" "$INSTDIR\NexClean.exe"
  WriteRegStr HKCU "${RETRAIT}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${RETRAIT}" "UninstallString" '"$INSTDIR\Desinstaller.exe"'
  WriteRegStr HKCU "${RETRAIT}" "QuietUninstallString" '"$INSTDIR\Desinstaller.exe" /S'
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${RETRAIT}" "EstimatedSize" $0
  WriteRegDWORD HKCU "${RETRAIT}" "NoModify" 1
  WriteRegDWORD HKCU "${RETRAIT}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  !insertmacro VERIFIER_FERME
  MessageBox MB_YESNO|MB_ICONQUESTION "Effacer aussi l'historique et les réglages de NexClean ?" /SD IDNO IDNO garder
  RMDir /r "$APPDATA\NexClean"
  garder:
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\*.dat"
  Delete "$INSTDIR\*.json"
  Delete "$INSTDIR\NexClean.exe"
  Delete "$INSTDIR\LICENSE*"
  Delete "$INSTDIR\version"
  Delete "$INSTDIR\Desinstaller.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\NexClean.lnk"
  DeleteRegKey HKCU "${RETRAIT}"
SectionEnd
