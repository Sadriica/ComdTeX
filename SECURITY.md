# Security policy

## Reporting a vulnerability

Please report security problems privately through GitHub security advisories on this repository: open the **Security** tab and choose **Report a vulnerability** (https://github.com/Sadriica/ComdTeX/security/advisories/new). Do not open a public issue for a vulnerability.

Include the ComdTeX version, your operating system, and the steps to reproduce. You will get an answer in the advisory thread. Fixes ship in a normal release, and the advisory is published once a fixed version is available.

Only the latest release is supported.

## How ComdTeX handles secrets

Secrets are the AI provider key, the NASA ADS token and the Council personal access token. They are stored in three tiers, tried in order:

1. **System keychain** (Secret Service on Linux, Keychain on macOS, Credential Manager on Windows), through the Rust `set_secret`, `get_secret` and `delete_secret` commands.
2. **Owner-only file.** When the keychain fails (for example a Linux desktop with no Secret Service), the secret goes to `secrets.json` in the app data folder. The folder is `0700` and the file is `0600`, and both are checked on every read. The file is not encrypted: a key stored beside it would add no real protection, so other programs run by the same user can read it. Settings says plainly which tier holds a token.
3. **Webview `localStorage`**, only if the call to the Rust side itself throws. This is a last resort.

Secrets are never written to the vault, to the settings JSON, or to logs. A write to the keychain removes any older copy kept in the file.

## Vault scope

The app only reads and writes inside the vault folder you choose. The Rust command `allow_vault_dir` validates the path before granting access (it refuses the filesystem root, your home folder, system folders and paths containing `..`), so the interface check is not the only one. Council sync reads and writes only the folders you select inside the vault. Git commands run with hooks, `core.fsmonitor` and the `ext::` transport disabled, so opening a cloned repository does not run its code.

## Dependency audits

`.github/workflows/audit.yml` runs every Monday at 09:00 UTC, on manual dispatch, and on pushes to `main` that change `package-lock.json` or `src-tauri/Cargo.lock`:

- `npm audit --omit=dev --audit-level=high` gates what ships in the app (high and critical advisories fail the job). Development-only tooling stays visible in the JSON report but does not fail it.
- `cargo audit` runs in `src-tauri` and fails on any finding.
- A failed scheduled run opens a GitHub issue labelled `security` with a link to the run and the audit reports as artifacts.

Fixes for advisories in shipped dependencies are released as patch versions.
