#ifndef AppVersion
  #define AppVersion "0.1.0"
#endif
[Setup]
AppId={{3A4ACAAF-BA71-4E14-B678-921B0DDA1877}
AppName=Neko AI
AppVersion={#AppVersion}
AppPublisher=Neko AI
AppPublisherURL=https://github.com/Root-x12/neko-ai
DefaultDirName={localappdata}\Programs\Neko AI
DefaultGroupName=Neko AI
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\..\dist
OutputBaseFilename=NekoAI-Setup-x64
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
UninstallDisplayIcon={app}\NekoDesktop.exe
CloseApplications=yes
RestartApplications=no

[Files]
Source: "..\..\pkg\desktop\NekoDesktop.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\..\pkg\desktop\neko-ai.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\..\pkg\desktop\web\*"; DestDir: "{app}\web"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Neko AI"; Filename: "{app}\NekoDesktop.exe"; WorkingDir: "{app}"
Name: "{group}\Uninstall Neko AI"; Filename: "{uninstallexe}"
