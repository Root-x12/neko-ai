# Windows x64 desktop installer

Download the Setup EXE below, run it once, and open **Neko AI** from Start or the desktop shortcut. It opens the chat interface directly. Create an account on first use; there is no terminal or setup code to copy. Closing the app stops the local server. Neko AI does not run at sign-in.

This update adds twelve animated backgrounds, with six options each for General and Cyber Chat. Each mode remembers its theme independently, and animations respect system reduced-motion preferences.

This release publishes the Windows x64 installer only. Older portable downloads remain on their existing release pages. Close any running portable copy before starting this app, since both use local port 8080. Portable chats and provider settings are not imported automatically.

The setup EXE is not Authenticode-signed. The stable release workflow verifies install, shortcut, startup, shutdown, and uninstall on a hosted Windows runner. It also tests an in-place upgrade from the previous stable Windows release and checks the existing session, sample chat history, and saved memory settings. SHA-256 checksums are attached.
