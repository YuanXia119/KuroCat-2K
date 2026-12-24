# Code Signing Policy

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

## Scope

This policy applies to official Windows binaries and installers published from the public [YuanXia119/KuroCat-2K](https://github.com/YuanXia119/KuroCat-2K) repository (an open-source fork/derivative of MIT-licensed [qianyiai/KuroCat](https://github.com/qianyiai/KuroCat)) via GitHub Actions on GitHub-hosted runners:

- Main desktop executable (`KuroCat.exe`)
- Windows NSIS installer (`KuroCat-2K-*-x64-setup.exe`)

Only binaries built directly from source code in this repository are submitted for signing.

## Team Roles

- **Authors / Committers**: [@YuanXia119](https://github.com/YuanXia119) (YuanXia), upstream MIT contributors of [qianyiai/KuroCat](https://github.com/qianyiai/KuroCat), and external open-source contributors via reviewed pull requests.
- **Reviewers**: [@YuanXia119](https://github.com/YuanXia119) (YuanXia) — reviews all code changes and pull requests before merging to `main`.
- **Approvers**: [@YuanXia119](https://github.com/YuanXia119) (YuanXia) — reviews and approves release signing requests in SignPath.

## Build & Release Security

- All signed Windows releases are built exclusively on GitHub-hosted runners via [`.github/workflows/release.yml`](.github/workflows/release.yml).
- Production signing requests (`release-signing`) enforce SignPath Trusted Build System (`GitHub.com`) origin verification against `https://github.com/YuanXia119/KuroCat-2K.git`.
- Local developer builds are never signed with the SignPath Foundation production certificate.

## Privacy Policy

KuroCat is a local-first, free, open-source desktop companion:

- **No keystroke logging or transmission**: Global keyboard/mouse hooks are used solely in memory to drive on-screen pet animations and are never recorded to disk or transmitted over the network.
- **Automatic Password Privacy Guard**: When a password input field is focused, keystrokes are suppressed directly in the native Rust layer before reaching the UI or local OBS preview.
- **No hidden network reporting**: KuroCat does not send personal data or usage telemetry to external servers without explicit user action (such as checking for updates via the public release manifest).
- **Optional Friend Visit & Self-Hosted Relay**: Online visit features are opt-in and connect only to the user-selected official or self-hosted relay server. Local UID, token, friend list, and local chat history are strictly isolated per service pool; route share codes exclude access keys by default; and chat history stays strictly on-device.
