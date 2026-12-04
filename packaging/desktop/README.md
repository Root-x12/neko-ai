# Neko AI desktop installer preview

Download the package for the operating system and architecture in use. It bundles the app UI, browser runtime, and local Neko server. No separate Rust, Node, .NET, or command-line setup is required for supported systems.

| Platform | Package | Start |
|---|---|---|
| Windows x64 | Setup EXE | Run Setup once, then open Neko AI from Start or the desktop |
| macOS Apple Silicon or Intel | DMG for the matching Mac | Open the DMG and move Neko AI to Applications |
| Debian/Ubuntu x64 | DEB | Open in the system package installer, then launch Neko AI from Apps |

The app window shows the chat frontend directly. For the first account, choose a username and password; the desktop shell supplies the one-time setup code without showing it or copying it. Later starts reuse the desktop data folder and any valid login session. The desktop folder is separate from the old portable ZIP. It does not import old chats or provider credentials automatically.

The local server listens on 127.0.0.1 only and stops when the app window closes. It is not installed as a service and does not start at sign-in. Imported repository tools and custom MCP integrations aren't available in the installed chat preview. Cloud model requests still go to the provider you configure.

## Build and verify

The **Desktop installers preview** workflow produces GitHub Actions artifacts for matching pull requests. It does not publish public releases. The preview is unsigned; test install, launch, first account setup, reopen without reentering a setup code, quit, and uninstall on each supported OS. For public distribution, sign the Windows build, sign and notarize the macOS build, and confirm the Linux package works on the supported Debian/Ubuntu versions. This is not an installer for every Linux distribution.
