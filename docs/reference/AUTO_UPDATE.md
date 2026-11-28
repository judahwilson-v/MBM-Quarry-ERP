---
type: reference
title: Auto Update Configuration
tags:
  - auto-update
  - electron
  - deployment
moc: "[[HOME]]"
last_updated: "2026-11-26"
---

# MBM ERP Auto-Update Guide

> **Related**: [[REMEDIATION_PLAN_2026_11]] · [[ADR-006-identity-approval-bridge-and-repo-split]] · [[DEPLOYMENT]] · [[RELEASE]] · [[ADR-004-desktop-packaging]] · [[WORKFLOW_RELEASE]]

This guide documents how Windows desktop releases and automatic updates work for MBM Quarry ERP using `electron-updater` and GitHub Releases, plus the planned 4-stage `MBM-Quarry-ERP-updates` repository split.

## How It Works for Quarry Staff (The End User)
1. Staff opens **MBM Quarry V2** from the Windows desktop shortcut.
2. In the background, `desktop/main.js` checks GitHub Releases via `electron-updater` (`autoDownload = false`, `autoInstallOnAppQuit = true`).
3. If an update is available, the user can trigger download via IPC (`check-updates` -> `download-update`).
4. Once downloaded, clicking **Restart & Update** (`install-update`) runs a pre-update `VACUUM INTO` database backup (`c881066` `FULL66`) to `Documents\MBM-Backups`, closes the app cleanly, installs the new NSIS build, and restarts with `%APPDATA%\MBM Quarry V2\quarry.db` preserved.

---

## Preserved CI/CD Draft-First Release Contract (Do-Not-Touch Mechanism)

Windows production installers are built on GitHub Actions (`windows-latest` in `.github/workflows/release.yml`), **not** as macOS `.dmg` builds on a local Mac. Do **not** add the `portable` target to Windows builds in `package.json` (`build.win.target` must remain `nsis` x64 only so `.blockmap` delta patches upload reliably).

### Step 1: Bump Version & Push Tag
Use the release scripts (`npm run release:patch | release:minor | release:major`) or bump `package.json` `"version"`, run `npm run prebuild`, commit, and push tag `vX.Y.Z`.

### Step 2: Draft-First Pipeline (`.github/workflows/release.yml:36-77` & `package.json:151-158`)
1. `package.json` (`build.publish[0]`) sets `"releaseType": "draft"`.
2. `.github/workflows/release.yml` deletes any stale release for `vX.Y.Z` and **pre-creates a Draft Release** (`gh release create ${{ github.ref_name }} --draft`).
3. `npm run electron:publish` builds Next.js, runs `node scripts/validate-build.js`, and uploads assets (`latest.yml`, `MBM-Quarry-V2-Setup-X.Y.Z.exe`, `.blockmap`) into that existing draft release.
4. Explicit `gh release upload ... *.blockmap --clobber` ensures the delta blockmap is attached.
5. `gh release view` asserts `latest.yml` is present (failing the workflow if absent).
6. `gh release edit ${{ github.ref_name }} --draft=false` atomically publishes the release.

### Compulsory Release Assets
1. `latest.yml` (update manifest)
2. `MBM-Quarry-V2-Setup-X.Y.Z.exe` (NSIS x64 one-click installer)
3. `MBM-Quarry-V2-Setup-X.Y.Z.exe.blockmap` (differential delta map)

> [!CAUTION]
> **DO NOT** change `releaseType` from `"draft"` to `"release"` in `package.json`, and **DO NOT** remove the draft pre-creation step in `.github/workflows/release.yml`. Changing either re-introduces the parallel-upload race condition (`422` / `404 latest.yml` errors).

---

## Planned 4-Stage `MBM-Quarry-ERP-updates` Public-Installer / Private-Code Split

Because `judahwilson-v/MBM-Quarry-ERP` is currently public (`v2.4.8` @ `72dbe5c`), the remediation plan (`[[REMEDIATION_PLAN_2026_11]]` `P7.2`–`P7.3` & `[[ADR-006-identity-approval-bridge-and-repo-split]]`) moves auto-update distribution to a dedicated public artifact-only repository while preserving `electron-updater` and `"releaseType": "draft"`:

1. **Stage 1 — Prepare `MBM-Quarry-ERP-updates`**: Create public GitHub repo `judahwilson-v/MBM-Quarry-ERP-updates` containing only a minimal `README.md` (zero source code).
2. **Stage 2 — Transition Dual-Publish Release (`v2.5.0`)**:
   - Update `package.json:155` `build.publish[0].repo` to `"MBM-Quarry-ERP-updates"` (keeping `"releaseType": "draft"`).
   - Remove the public `MBM-Quarry-ERP/blob/main/docs/CHANGELOG.md` link from `.github/workflows/release.yml:46` (inline release notes instead).
   - Add scoped secret `UPDATES_REPO_TOKEN` in `MBM-Quarry-ERP` Actions and pass `--repo judahwilson-v/MBM-Quarry-ERP-updates` + `GH_TOKEN: ${{ secrets.UPDATES_REPO_TOKEN }}` to every `gh release` / `electron:publish` step targeting the updates repo.
   - Dual-attach `v2.5.0` once to `MBM-Quarry-ERP` (using `GITHUB_TOKEN`) so installed `v2.4.8` clients auto-update onto `v2.5.0` (whose `app-update.yml` points to `MBM-Quarry-ERP-updates`).
3. **Stage 3 — Proof Update (`v2.5.1`)**: Remove the Stage 2 legacy dual-publish step from `release.yml`, ship `v2.5.1` strictly to `MBM-Quarry-ERP-updates`, and verify an installed `v2.5.0` Windows client auto-updates cleanly.
4. **Stage 4 — Flip Source Repo Private**: Switch `judahwilson-v/MBM-Quarry-ERP` visibility from `public` to `private` in GitHub Settings.

---

## Troubleshooting

- **Cannot find `latest.yml` (`404`) / `422 already_exists`**: Ensure `package.json` uses `"releaseType": "draft"` and delete any broken partial/draft release for that tag before re-running the tag workflow.
- **Client isn't updating**: Verify `"version"` in `package.json` was bumped, the GitHub release is published (not left in Draft), `latest.yml` is attached, and `app-update.yml` inside the installed `resources/` directory points to the active release repository.
- **Dual-repo CI permissions error**: Confirm `gh release` commands targeting `MBM-Quarry-ERP-updates` explicitly include `--repo judahwilson-v/MBM-Quarry-ERP-updates` and `GH_TOKEN: ${{ secrets.UPDATES_REPO_TOKEN }}` (default `GITHUB_TOKEN` only scopes to the caller repository).
