Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
Name "KARMA SOC"
OutFile "..\release\KarmaSOC-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\KarmaSOC"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
BrandingText "KARMA SOC   /   Windows x64"
VIProductVersion "1.14.1.0"
VIAddVersionKey "ProductName" "KARMA SOC"
VIAddVersionKey "ProductVersion" "1.14.1"
VIAddVersionKey "FileVersion" "1.14.1"
VIAddVersionKey "FileDescription" "KARMA SOC Desktop Setup"
VIAddVersionKey "LegalCopyright" "Copyright (c) 2027 im-aadi and KARMA SOC contributors"
!define MUI_ICON "karma.ico"
!define MUI_UNICON "karma.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Install KARMA SOC"
!define MUI_WELCOMEPAGE_TEXT "Install the Windows desktop dashboard and local collector for this account.$\r$\n$\r$\nIf KARMA SOC is already monitoring this PC, the desktop app connects to it. Existing startup tasks, firewall rules and event history are preserved.$\r$\n$\r$\nWindows x64 and Microsoft Edge WebView2 Runtime are required."
!define MUI_FINISHPAGE_RUN "$INSTDIR\KarmaSOC.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open KARMA SOC"
!insertmacro MUI_PAGE_WELCOME
!define MUI_LICENSEPAGE_BUTTON "Next >"
!define MUI_LICENSEPAGE_TEXT_TOP "KARMA SOC is open source under the ISC License."
!define MUI_LICENSEPAGE_TEXT_BOTTOM "Setup saves a copy in the licenses folder. Third-party components retain their own licenses."
!insertmacro MUI_PAGE_LICENSE "..\LICENSE"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!define MUI_UNCONFIRMPAGE_TEXT_TOP "Remove the KARMA SOC desktop app and shortcuts? Event history, existing monitoring tasks and firewall rules will remain."
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!define APPKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\KarmaSOCDesktop"
Function .onInit
 ${IfNot} ${RunningX64}
 MessageBox MB_OK "KARMA SOC requires 64-bit Windows." /SD IDOK
 Abort
 ${EndIf}
 StrCpy $INSTDIR "$LOCALAPPDATA\Programs\KarmaSOC"
 ReadRegStr $0 HKLM "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
 StrCmp $0 "" 0 ready
 ReadRegStr $0 HKCU "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
 StrCmp $0 "" 0 ready
 MessageBox MB_YESNO "Install the Microsoft Edge WebView2 Runtime first. Open Microsoft's download page?" /SD IDNO IDNO cancel
 ExecShell "open" "https://developer.microsoft.com/microsoft-edge/webview2/"
 cancel:
 SetErrorLevel 2
 Abort
 ready:
FunctionEnd
Section "Desktop"
 SetShellVarContext current
 SetRegView 64
 IfFileExists "$INSTDIR\KarmaSOC.exe" 0 +2
 ExecWait '"$INSTDIR\KarmaSOC.exe" --shutdown'
 SetOutPath "$INSTDIR"
 File /r "..\release\app\*"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortCut "$DESKTOP\KARMA SOC.lnk" "$INSTDIR\KarmaSOC.exe"
 CreateShortCut "$SMPROGRAMS\KARMA SOC.lnk" "$INSTDIR\KarmaSOC.exe"
 WriteRegStr HKCU "${APPKEY}" "DisplayName" "KARMA SOC Desktop"
 WriteRegStr HKCU "${APPKEY}" "DisplayVersion" "1.14.1"
 WriteRegStr HKCU "${APPKEY}" "InstallLocation" "$INSTDIR"
 WriteRegStr HKCU "${APPKEY}" "DisplayIcon" "$INSTDIR\KarmaSOC.exe"
 WriteRegStr HKCU "${APPKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegDWORD HKCU "${APPKEY}" "NoModify" 1
 WriteRegDWORD HKCU "${APPKEY}" "NoRepair" 1
SectionEnd
Section "Uninstall"
 SetShellVarContext current
 SetRegView 64
 StrCmp $INSTDIR "$LOCALAPPDATA\Programs\KarmaSOC" +2
 Abort
 IfFileExists "$INSTDIR\KarmaSOC.exe" 0 +2
 ExecWait '"$INSTDIR\KarmaSOC.exe" --shutdown'
 Delete "$DESKTOP\KARMA SOC.lnk"
 Delete "$SMPROGRAMS\KARMA SOC.lnk"
 !include "files.nsh"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
 DeleteRegKey HKCU "${APPKEY}"
SectionEnd














