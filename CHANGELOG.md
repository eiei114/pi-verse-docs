# Changelog

## [0.3.16] - 2026-12-23

### Changed

- Dependabot: bump the pi-sdk group with 5 updates (@earendil-works/pi-{ai,agent-core,coding-agent,schema,tui} 1.7.0 -> 1.8.0) (#87).

## [0.3.15] - 2026-12-22

### Changed

- Dependabot: chore(deps-dev): bump the npm-dependencies group with 3 updates (#88).

## 0.3.6 - 2026-09-27

- chore: periodic patch bump after 7+ days without npm publish

## Unreleased

### Changed

- Pin the Pi SDK development and test dependencies to 1.5.2 while retaining wildcard peer ranges.
- Pin `@earendil-works/pi-schema` as an exact development dependency: Pi 1.5.2 nests it under `pi-ai` and `pi-agent-core`, which left no single validator copy at the top of `node_modules`.
- Document the verified 1.5.x API migration guidance in `docs/pi-sdk-compatibility.md`, including the `@earendil-works/pi-schema` tool-argument validation change.
- Make the Pi SDK smoke use the exact development/test versions declared in the manifest.
- Refresh the committed smoke evidence for Pi SDK 1.5.2, with a test that keeps the report aligned with the manifest pins.
- Run CI on Windows and Linux so the smoke's native host-shell boundary is exercised on both platforms.
- Force LF checkouts for the linted sources and declare read-only workflow permissions so the Windows CI job and the workflow audit stay clean.
- Prepare patch version 0.3.12 for the Pi SDK 1.5.2 update; this does not publish or release the package.
- Require an explicit manual release workflow run; merging a version update no longer publishes automatically.
- Report the installed package version in the MCP `initialize` `clientInfo` instead of the hand-maintained `0.2.0` literal, so upstream `verse-mcp` servers and their diagnostics see the client that actually called them. A manifest read failure falls back to `0.0.0` and never fails the tool call.
- Move the exact Pi SDK development and test pins from 1.5.2 to 1.6.0, keeping wildcard peer ranges and the `typebox` devDependency untouched. The 1.6.0 breaking change to extension components (`render()` returning `readonly string[]` and `Container` caching its array) does not reach this package, which registers commands and tools only and implements no component.
- Refresh the committed smoke evidence for Pi SDK 1.6.0 from an actual pinned-CLI run on Windows: all four `sdk_versions` and all five cases pass, and `host_shell` records the 1.6.0 process output instead of a copied 1.5.2 line.
- Update `docs/pi-sdk-compatibility.md` to the 1.6.0 wave, including the `#9549` component-render change and why the extension surface is unaffected.
- Land the 1.6.0 pin move inside the already prepared unreleased `0.3.12` patch; nothing here publishes, tags or releases the package.
- Keep probing the remaining Python candidates when one launcher cannot report a version, and accept `Python X.Y` version lines with the patch defaulting to `0`, so `verse_docs_status` finds a working 3.10+ interpreter on PATH instead of blaming the first launcher. A found but too-old interpreter still wins over an unversioned one, and the "could not determine the version" message is now reported only after every candidate was tried, names the launcher that misbehaved and includes the python.org install URL.
- Name every Python candidate that could not report a version in the "could not determine the version" message: the first launcher keeps the existing sentence and the remaining ones are appended as ` Also probed without a version: <cmd>, <cmd>`, so a user whose launchers all stay silent sees every install to repair instead of only the first. The probe order, the `checked` list and the supported and too-old messages are unchanged, and the list is omitted when a single candidate was probed.
- Prepare patch version 0.3.13 for the unversioned-candidate message change; this does not publish, tag or release the package.
- Prepare patch version 0.3.14 for the README release-section refresh; this does not publish, tag or release the package.

### Documentation

- Removed the resolved 2026-07-04 auto-release investigation note; the workflow fix is now in place.
- Rewrite the README `## Release` section to the shipped Trusted Publishing flow: bump the version on `main`, then a maintainer runs **Release (manual)** (`.github/workflows/auto-release.yml`); merging does not tag, release or publish, an already published `name@version` is skipped, and local `npm publish` with an OTP is only the exceptional fallback documented in `docs/release.md`.

## [0.3.7] - 2026-09-30

### Changed

- Update `@earendil-works/pi-*` dependencies to `0.99.1`.

## [0.3.5] - 2026-08-22

### Changed

- Merge the 2026-08-22 managed OSS dependency and maintenance PR batch.

### Changed

- Bump package version to `0.3.3` for the next patch release.

- Add Buy Me a Coffee sponsor button to README and native GitHub funding link via `.github/FUNDING.yml`.
- Fix `docs/examples.md` to document current `pi-verse-docs` commands, tools, and skill paths instead of stale template placeholders.

All notable changes to this project will be documented in this file.

This project follows semantic versioning.

## [0.3.1] - 2026-06-05

### Changed

- Release housekeeping: finalize 0.3.0 changelog date.

## [0.3.0] - 2026-06-05

### Added

- `verse_docs_list_chapters` and `verse_docs_list_api_modules` tools wrapping upstream `list_chapters` and `list_verse_api_modules`.
- Human commands `/verse-docs:list-chapters` and `/verse-docs:list-api-modules` for enumerating chapters and API modules without positional args.

## [0.2.0] - 2026-06-04

### Added

- On-demand `verse-mcp` locator with direct `verse-mcp` PATH resolution and `uvx` fallback.
- One-shot stdio MCP client for short-lived Verse docs tool calls.
- `verse_docs_status`, `verse_docs_search`, `verse_docs_search_api`, `verse_docs_get_chapter`, `verse_docs_get_api_module`, and `verse_docs_cache_all`.
- Human commands `/verse-docs:status`, `/verse-docs:search`, `/verse-docs:search-api`, and `/verse-docs:cache`.
- Python / install readiness checks, cache-dir reporting, and tool-result formatters with output truncation.
- Verse workflow skill guidance for using API search before writing non-trivial UEFN Verse code.

### Changed

- README now documents prerequisites, install paths, available tools, commands, cache environment variables, and MVP workflow.

## [0.1.2] - 2026-06-04

### Changed

- README and `docs/template-checklist.md` now follow the Pi OSS minimal-docs policy: `docs/` is optional, with explicit post-generation cleanup for template bootstrap docs.
- Template bootstrap docs (`github-template.md`, `repository-settings.md`, `typescript.md`) are labeled for delete-or-merge after setup.

## [0.1.1] - 2026-06-01

### Changed

- Publish workflow now supports npm publishing on merged package version bumps in addition to tags, releases, and manual dispatch.
- Publish workflow now installs a current npm CLI so npm Trusted Publishing OIDC is supported.
- CI and publish workflow commands no longer include literal trailing `\\n` text.

## [0.1.0] - YYYY-MM-DD

### Added

- Initial Pi package template.
- Example extension, Agent Skill, prompt, and theme.
- CI and npm Trusted Publishing workflow.

