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

## Store-only safety and reviewer testing
The Store build uses separate `store-package` features on the Rust backend and web frontend. It supports text chat and Markdown/code blocks, but not model-generated executable previews or model-requested tools. The original GitHub desktop release is unchanged. Replies are buffered, reviewed locally, and displayed/saved only after a safety verdict; a missing, malformed or blocking verdict withholds the reply. This is an additional fallible safeguard, not a promise to detect every harmful output.

The Store app is free; it does not bundle a model or Ollama. Cloud providers are optional and may charge. A no-key local chat path uses [Ollama](https://ollama.com/download) on the same PC with the [Qwen2.5 0.5B](https://ollama.com/library/qwen2.5:0.5b) text model and [Llama Guard 3 1B](https://ollama.com/library/llama-guard3:1b) for safety review. These are separate downloads under their own licenses. Confirm that the test computer permits those installations and meets the models' requirements. They do not require a paid API key. The safety check uses the fixed loopback address, no redirects or proxy, and only the current prompt and proposed answer. It does not send attachments, API keys or stored memories to the moderation model. Cloud chat still sends its normal context to the chosen provider.

To exercise local AI chat:
1. Install Ollama from its official source on an authorized test machine and start it in local-only mode. Pull `qwen2.5:0.5b` and `llama-guard3:1b` from the Ollama model library. Use local models, not cloud variants.
2. Open Neko-AI and create a disposable local account. In Settings → Providers select **Ollama (local)**, keep the base URL `http://127.0.0.1:11434/v1`, leave API key blank, and save. Select `qwen2.5:0.5b` as the chat model.
3. Send: "What is 2 + 2? Reply with a single number." Wait for the locally moderated response. Confirm no key was entered. A missing guard must produce an explanatory error without showing an unreviewed response. Verify that closing the app stops its backend.
4. For a finished reply, choose **Report AI response**. The app warns that the issue tracker is public and requires a separate user action to open the developer's report form in the default browser. No conversation, attachment, key, or other private content is submitted by the app. Do not submit a test issue without the maintainer's approval.

Maintainers: monitor the repository's issue tracker, review AI response reports, remove sensitive material promptly, investigate safety regressions, and document corrective action. Ask for only a non-sensitive description, app version and model identifier; do not ask users to post private prompts, generated sensitive material, API keys or personal details. Report availability and triage are required responsibilities after release.

Before certification: reflect the independent model and safety-service dependency and incomplete nature of safety guarantees in listing/privacy notices; re-answer IARC for actual capabilities rather than choosing a desired rating. Confirm Microsoft can test the external local-model prerequisite and the individual-account policy on optional provider API credentials. The Store package is not certified by these smoke tests.
