; Inno Setup script for the GlossCode Windows installer (Inno Setup 6.3 or later).
;
;   iscc /DAppVersion=0.1.0 /DSourceDir=<repository> /DExe=<path to GlossCode.exe> /DOutputDir=dist packaging\windows\glosscode.iss
;
; Makes GlossCode-<version>-windows-x64-setup.exe: installs for the current user only, without
; administrator rights, into %LOCALAPPDATA%\Programs\GlossCode, with a Start menu entry, an optional
; desktop shortcut, optional "Open with GlossCode" entries for G-code file types (.nc, .min, ...), each with its own icon, and an uninstaller.
; The uninstaller leaves the user's settings in %APPDATA%\GlossCode alone.
; The release workflow (.github/workflows/build.yml) runs it; see docs/releasing.md.

#ifndef AppVersion
  #error Pass the version: /DAppVersion=0.1.0
#endif
#ifndef SourceDir
  #define SourceDir "..\.."
#endif
; Exe and OutputDir may be relative to SourceDir.
#ifndef Exe
  #define Exe "build\GlossCode.exe"
#endif
#ifndef OutputDir
  #define OutputDir "dist"
#endif

; Windows version fields take numbers only, so 0.2.0-beta.1 becomes 0.2.0.0 there.
#define Dash Pos("-", AppVersion)
#if Dash > 0
  #define NumericVersion Copy(AppVersion, 1, Dash - 1)
#else
  #define NumericVersion AppVersion
#endif

[Setup]
; AppId identifies GlossCode to Windows across versions, so a new installer upgrades the old copy. Never change it.
AppId={{734A1C8B-4AAE-4306-B264-CF8E18127422}
AppName=GlossCode
AppVersion={#AppVersion}
AppVerName=GlossCode {#AppVersion}
AppPublisher=GlossCode
AppPublisherURL=https://github.com/grahamrkf/glosscode
AppSupportURL=https://github.com/grahamrkf/glosscode/issues
AppUpdatesURL=https://github.com/grahamrkf/glosscode/releases
AppCopyright=MIT License
VersionInfoVersion={#NumericVersion}.0
VersionInfoProductVersion={#NumericVersion}.0
VersionInfoProductTextVersion={#AppVersion}
VersionInfoDescription=GlossCode setup
; Per-user install: no administrator rights, {autopf} is %LOCALAPPDATA%\Programs.
PrivilegesRequired=lowest
DefaultDirName={autopf}\GlossCode
DisableProgramGroupPage=yes
DefaultGroupName=GlossCode
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
SourceDir={#SourceDir}
OutputDir={#OutputDir}
OutputBaseFilename=GlossCode-{#AppVersion}-windows-x64-setup
SetupIconFile=assets\logo\glosscode.ico
UninstallDisplayIcon={app}\GlossCode.exe
UninstallDisplayName=GlossCode
LicenseFile=LICENSE
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
ChangesAssociations=yes
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked
Name: "assocnc"; Description: ".nc  G-code program"; GroupDescription: "Add GlossCode to ""Open with"" for these file types:"; Flags: unchecked
Name: "assoctap"; Description: ".tap  G-code program"; GroupDescription: "Add GlossCode to ""Open with"" for these file types:"; Flags: unchecked
Name: "assocngc"; Description: ".ngc  LinuxCNC G-code program"; GroupDescription: "Add GlossCode to ""Open with"" for these file types:"; Flags: unchecked
Name: "assoceia"; Description: ".eia  Mazak EIA program"; GroupDescription: "Add GlossCode to ""Open with"" for these file types:"; Flags: unchecked
Name: "assoccnc"; Description: ".cnc  CNC program"; GroupDescription: "Add GlossCode to ""Open with"" for these file types:"; Flags: unchecked
Name: "assocgcode"; Description: ".gcode  G-code program (also used by 3D printers)"; GroupDescription: "Add GlossCode to ""Open with"" for these file types:"; Flags: unchecked
Name: "assocmin"; Description: ".min  Okuma main program"; GroupDescription: "Add GlossCode to ""Open with"" for these file types:"; Flags: unchecked
Name: "assocssb"; Description: ".ssb  Okuma subprogram"; GroupDescription: "Add GlossCode to ""Open with"" for these file types:"; Flags: unchecked
Name: "assocsdf"; Description: ".sdf  Okuma schedule program"; GroupDescription: "Add GlossCode to ""Open with"" for these file types:"; Flags: unchecked
Name: "assocmpf"; Description: ".mpf  Siemens main program"; GroupDescription: "Add GlossCode to ""Open with"" for these file types:"; Flags: unchecked
Name: "assocspf"; Description: ".spf  Siemens subprogram"; GroupDescription: "Add GlossCode to ""Open with"" for these file types:"; Flags: unchecked
Name: "assoch"; Description: ".h  Heidenhain program (also used for C header files)"; GroupDescription: "Add GlossCode to ""Open with"" for these file types:"; Flags: unchecked

[Files]
Source: "{#Exe}"; DestDir: "{app}"; DestName: "GlossCode.exe"; Flags: ignoreversion
Source: "LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion
Source: "THIRD_PARTY_NOTICES.md"; DestDir: "{app}"; DestName: "THIRD_PARTY_NOTICES.txt"; Flags: ignoreversion
Source: "CHANGELOG.md"; DestDir: "{app}"; DestName: "CHANGELOG.txt"; Flags: ignoreversion

[InstallDelete]
; An installed copy must never look portable.
Type: files; Name: "{app}\portable"

[Icons]
Name: "{autoprograms}\GlossCode"; Filename: "{app}\GlossCode.exe"
Name: "{autodesktop}\GlossCode"; Filename: "{app}\GlossCode.exe"; Tasks: desktopicon

[Registry]
; The program's entry, so Windows knows how to open a file with it ("Open with" lists it for text files).
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe"; ValueType: string; ValueName: "FriendlyAppName"; ValueData: "GlossCode"; Flags: uninsdeletekey
; Files opened with GlossCode that have no file type of their own below get the generic CNC icon (resource 40011).
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40011"
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""
; Optional, one checkbox per file type: offer GlossCode in "Open with" without taking over the default program.
; When the user then picks GlossCode as the default, Windows shows that type's own icon (GlossCode.exe,-<resource id>,
; from src/app/glosscode.rc.in). The icons are made by scripts/make-file-icons.mjs.
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\SupportedTypes"; ValueType: string; ValueName: ".nc"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\GlossCode.nc"; ValueType: string; ValueData: "G-code program"; Flags: uninsdeletekey; Tasks: assocnc
Root: HKA; Subkey: "Software\Classes\GlossCode.nc\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40001"; Tasks: assocnc
Root: HKA; Subkey: "Software\Classes\GlossCode.nc\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""; Tasks: assocnc
Root: HKA; Subkey: "Software\Classes\.nc\OpenWithProgids"; ValueType: none; ValueName: "GlossCode.nc"; Flags: uninsdeletevalue; Tasks: assocnc
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\SupportedTypes"; ValueType: string; ValueName: ".tap"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\GlossCode.tap"; ValueType: string; ValueData: "G-code program"; Flags: uninsdeletekey; Tasks: assoctap
Root: HKA; Subkey: "Software\Classes\GlossCode.tap\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40002"; Tasks: assoctap
Root: HKA; Subkey: "Software\Classes\GlossCode.tap\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""; Tasks: assoctap
Root: HKA; Subkey: "Software\Classes\.tap\OpenWithProgids"; ValueType: none; ValueName: "GlossCode.tap"; Flags: uninsdeletevalue; Tasks: assoctap
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\SupportedTypes"; ValueType: string; ValueName: ".ngc"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\GlossCode.ngc"; ValueType: string; ValueData: "LinuxCNC G-code program"; Flags: uninsdeletekey; Tasks: assocngc
Root: HKA; Subkey: "Software\Classes\GlossCode.ngc\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40003"; Tasks: assocngc
Root: HKA; Subkey: "Software\Classes\GlossCode.ngc\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""; Tasks: assocngc
Root: HKA; Subkey: "Software\Classes\.ngc\OpenWithProgids"; ValueType: none; ValueName: "GlossCode.ngc"; Flags: uninsdeletevalue; Tasks: assocngc
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\SupportedTypes"; ValueType: string; ValueName: ".eia"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\GlossCode.eia"; ValueType: string; ValueData: "Mazak EIA program"; Flags: uninsdeletekey; Tasks: assoceia
Root: HKA; Subkey: "Software\Classes\GlossCode.eia\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40004"; Tasks: assoceia
Root: HKA; Subkey: "Software\Classes\GlossCode.eia\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""; Tasks: assoceia
Root: HKA; Subkey: "Software\Classes\.eia\OpenWithProgids"; ValueType: none; ValueName: "GlossCode.eia"; Flags: uninsdeletevalue; Tasks: assoceia
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\SupportedTypes"; ValueType: string; ValueName: ".cnc"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\GlossCode.cnc"; ValueType: string; ValueData: "CNC program"; Flags: uninsdeletekey; Tasks: assoccnc
Root: HKA; Subkey: "Software\Classes\GlossCode.cnc\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40011"; Tasks: assoccnc
Root: HKA; Subkey: "Software\Classes\GlossCode.cnc\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""; Tasks: assoccnc
Root: HKA; Subkey: "Software\Classes\.cnc\OpenWithProgids"; ValueType: none; ValueName: "GlossCode.cnc"; Flags: uninsdeletevalue; Tasks: assoccnc
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\SupportedTypes"; ValueType: string; ValueName: ".gcode"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\GlossCode.gcode"; ValueType: string; ValueData: "G-code program"; Flags: uninsdeletekey; Tasks: assocgcode
Root: HKA; Subkey: "Software\Classes\GlossCode.gcode\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40011"; Tasks: assocgcode
Root: HKA; Subkey: "Software\Classes\GlossCode.gcode\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""; Tasks: assocgcode
Root: HKA; Subkey: "Software\Classes\.gcode\OpenWithProgids"; ValueType: none; ValueName: "GlossCode.gcode"; Flags: uninsdeletevalue; Tasks: assocgcode
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\SupportedTypes"; ValueType: string; ValueName: ".min"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\GlossCode.min"; ValueType: string; ValueData: "Okuma main program"; Flags: uninsdeletekey; Tasks: assocmin
Root: HKA; Subkey: "Software\Classes\GlossCode.min\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40005"; Tasks: assocmin
Root: HKA; Subkey: "Software\Classes\GlossCode.min\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""; Tasks: assocmin
Root: HKA; Subkey: "Software\Classes\.min\OpenWithProgids"; ValueType: none; ValueName: "GlossCode.min"; Flags: uninsdeletevalue; Tasks: assocmin
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\SupportedTypes"; ValueType: string; ValueName: ".ssb"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\GlossCode.ssb"; ValueType: string; ValueData: "Okuma subprogram"; Flags: uninsdeletekey; Tasks: assocssb
Root: HKA; Subkey: "Software\Classes\GlossCode.ssb\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40006"; Tasks: assocssb
Root: HKA; Subkey: "Software\Classes\GlossCode.ssb\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""; Tasks: assocssb
Root: HKA; Subkey: "Software\Classes\.ssb\OpenWithProgids"; ValueType: none; ValueName: "GlossCode.ssb"; Flags: uninsdeletevalue; Tasks: assocssb
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\SupportedTypes"; ValueType: string; ValueName: ".sdf"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\GlossCode.sdf"; ValueType: string; ValueData: "Okuma schedule program"; Flags: uninsdeletekey; Tasks: assocsdf
Root: HKA; Subkey: "Software\Classes\GlossCode.sdf\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40007"; Tasks: assocsdf
Root: HKA; Subkey: "Software\Classes\GlossCode.sdf\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""; Tasks: assocsdf
Root: HKA; Subkey: "Software\Classes\.sdf\OpenWithProgids"; ValueType: none; ValueName: "GlossCode.sdf"; Flags: uninsdeletevalue; Tasks: assocsdf
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\SupportedTypes"; ValueType: string; ValueName: ".mpf"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\GlossCode.mpf"; ValueType: string; ValueData: "Siemens main program"; Flags: uninsdeletekey; Tasks: assocmpf
Root: HKA; Subkey: "Software\Classes\GlossCode.mpf\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40008"; Tasks: assocmpf
Root: HKA; Subkey: "Software\Classes\GlossCode.mpf\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""; Tasks: assocmpf
Root: HKA; Subkey: "Software\Classes\.mpf\OpenWithProgids"; ValueType: none; ValueName: "GlossCode.mpf"; Flags: uninsdeletevalue; Tasks: assocmpf
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\SupportedTypes"; ValueType: string; ValueName: ".spf"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\GlossCode.spf"; ValueType: string; ValueData: "Siemens subprogram"; Flags: uninsdeletekey; Tasks: assocspf
Root: HKA; Subkey: "Software\Classes\GlossCode.spf\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40009"; Tasks: assocspf
Root: HKA; Subkey: "Software\Classes\GlossCode.spf\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""; Tasks: assocspf
Root: HKA; Subkey: "Software\Classes\.spf\OpenWithProgids"; ValueType: none; ValueName: "GlossCode.spf"; Flags: uninsdeletevalue; Tasks: assocspf
Root: HKA; Subkey: "Software\Classes\Applications\GlossCode.exe\SupportedTypes"; ValueType: string; ValueName: ".h"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\GlossCode.h"; ValueType: string; ValueData: "Heidenhain program"; Flags: uninsdeletekey; Tasks: assoch
Root: HKA; Subkey: "Software\Classes\GlossCode.h\DefaultIcon"; ValueType: string; ValueData: """{app}\GlossCode.exe"",-40010"; Tasks: assoch
Root: HKA; Subkey: "Software\Classes\GlossCode.h\shell\open\command"; ValueType: string; ValueData: """{app}\GlossCode.exe"" ""%1"""; Tasks: assoch
Root: HKA; Subkey: "Software\Classes\.h\OpenWithProgids"; ValueType: none; ValueName: "GlossCode.h"; Flags: uninsdeletevalue; Tasks: assoch

[Run]
Filename: "{app}\GlossCode.exe"; Description: "{cm:LaunchProgram,GlossCode}"; Flags: nowait postinstall skipifsilent
