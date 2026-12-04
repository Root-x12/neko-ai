# Windows installer preview

This adds a separate, user-started Windows x64 installer. Existing portable releases and the normal Rust command-line and server startup are unchanged.

## User experience

1. Double-click `NekoAI-Setup-x64.exe` and finish installation. No terminal or administrator access is needed for a standard per-user install.
2. Open **Neko AI** from the Start menu. It opens a visible control window and your browser. The control window shows the one-time setup code on first run.
3. Click **Stop and exit** or close the control window when finished. This asks the local server to shut down, then stops that child process if it does not exit promptly. Closing only the browser tab does not stop it.

The listener is limited to `127.0.0.1:8080` for this installed mode. It does not start at sign-in or register a service or a scheduled task. This desktop preview does not expose imported repository tools or custom MCP integrations. Calls to a cloud AI provider still leave the computer if you configure such a provider. An installed version uses its own data folder under `%LOCALAPPDATA%\Neko AI\Data` and does not import an existing portable database automatically. Uninstall does not delete chats or settings from that data folder.

## Build and release checklist for maintainers

- Apply the patch on a branch and review it before merging. The **Windows installer preview** workflow builds an artifact on relevant pull requests or when manually dispatched on GitHub. It does not publish a release or install anything on a user's PC. GitHub generally requires a manually dispatched workflow to exist on the default branch before it can be run.
- After downloading the workflow artifact, test on a clean x64 Windows 10/11 account: installation as a standard user, Start menu launch, no console window, first-account setup, a second launch, a port-in-use error, window close, and uninstall. Confirm port 8080 stops listening after the window closes and no app starts after reboot.
- Verify an upgrade and uninstall with a test database. Keep installer application identity stable. Authenticode-sign public downloads with the maintainer's trusted signing process. This patch does not contain signing keys and does not bypass Windows warnings.
