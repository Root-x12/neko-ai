# Microsoft Store build (Windows x64)

This is separate from the GitHub Releases Setup EXE. The Store signs a submitted MSIX after certification; this workflow does not sign, install on the user's PC, submit, or publish anything. The Store has no NSIS Finish page. The existing GitHub EXE and its version marker are unchanged.

## Preview

The Windows Store workflow compiles the ordinary desktop application with the chat-only Rust runtime. MakeAppx builds and unpacks the MSIX with a placeholder identity; CI checks the manifest, assets and files, and runs the unpacked application to verify local launch and shutdown. This is not a Windows package registration, Store certification, or upgrade/migration test. Do not sideload or distribute the unsigned preview.

## Submission preparation

1. Register a free individual developer account through [Microsoft Store developer registration](https://learn.microsoft.com/en-us/windows/apps/publish/whats-new-individual-developer), complete Microsoft's identity verification directly, and reserve the app name in Partner Center.
2. Copy only the public manifest values from [Product identity](https://learn.microsoft.com/en-us/windows/apps/publish/view-app-identity-details): package identity name, publisher, publisher display name, and the reserved app display name. Do not enter passwords, IDs, or credentials in workflow inputs.
3. Once this workflow is available on the default branch, run **Microsoft Store MSIX preview** manually with those values on the release branch to produce the unsigned submission package. Use the workflow artifact and its SHA-256. The Store package version is maintained separately in `MSIX_VERSION`, starting at 1.0.0.0; bump it for later Store submissions and keep the final component zero.
4. In Partner Center, verify the [Store readiness checklist](https://learn.microsoft.com/en-us/windows/apps/publish/store-readiness-checklist), prepare the listing and privacy policy URL, and explain the restricted `runFullTrust` capability: Neko is a desktop Electron app that starts its bundled Rust server on loopback while the app window is open. It does not need admin rights, install a service, or start at sign-in. Users configure their own model provider, which receives conversation context when used.
5. Before public rollout, test installing the actual Store package, first run, chat, close, and uninstall. Treat the Store build as a separate install until Windows package data behavior and migration from the GitHub installer have been tested. Back up local chats before switching. Do not run both variants at the same time; both use loopback port 8080.

Minimum Windows SDK target: Windows 10 build 19041. The package is x64 only. The Store workflow intentionally has read-only repository permissions and no publishing step.
