# Pi SDK compatibility

`pi-verse-docs` is verified against the frozen Pi SDK wave below.

- `@earendil-works/pi-agent-core`: `1.8.0`
- `@earendil-works/pi-ai`: `1.8.0`
- `@earendil-works/pi-coding-agent`: `1.8.0`
- `@earendil-works/pi-tui`: `1.8.0`
- `@earendil-works/pi-schema`: `1.8.0`

These are exact development and test pins only. The published peer dependency
ranges stay `*` so the package keeps working against the Pi version that hosts
it. `npm run smoke:pi` refuses to run when an installed SDK version differs from
the manifest pin, so a stale `node_modules` cannot produce passing evidence.

`@earendil-works/pi-schema` is also pinned as an exact development dependency.
Pi 1.5.0 hoisted a single pi-schema next to `pi-coding-agent`, but 1.5.2 and later
list it as a dependency of both `pi-ai` and `pi-agent-core`. Without an explicit pin npm
keeps two nested copies and nothing at the top of `node_modules`, which breaks the
schema test's single-copy assertion and hides which validator Pi actually runs.
The schema test fails when the installed pi-schema differs from this pin, and
`npm run smoke:pi` does the same for the four SDK packages above.

## 1.8.0 breaking changes that apply here

The official [Pi v1.8.0 release notes](https://github.com/earendil-works/pi/releases/tag/v1.8.0)
list three breaking changes: `getShellConfig()` now returns `commandTransport: "env"`
for Git Bash and other `bash.exe` on Windows (extensions that spawn the shell from
`getShellConfig()` must pass the command through the new `SHELL_COMMAND_ENV_VAR`
instead of appending it to `args`); `SessionManager.open(path)` without `sessionDir`
now creates new sessions in the default directory of the session's cwd instead of
the opened file's folder (and `usesDefaultSessionDir()` now reports whether a
custom session directory was given); and OpenRouter's chat-completions image API
was renamed from `openrouter-images` to `openrouter-chat-images` (`openrouter-images`
now means the `POST /images` endpoint). None of these reach this package:

- `extensions/index.ts` and `lib/**` never call `getShellConfig()`, never spawn a
  shell, and never import shell helpers from Pi; the only subprocess boundary is
  the `verse-mcp` stdio process launched by `lib/verse-mcp-client.ts`.
- This package does not open or manage Pi sessions; it registers commands and
  tools only and has no `SessionManager` dependency.
- This package makes no model or image-generation requests and carries no
  OpenRouter image API configuration.

The 1.7.0 note below still applies as written.

## 1.7.0 breaking change that applies here

The official [Pi v1.7.0 release notes](https://github.com/earendil-works/pi/releases/tag/v1.7.0)
carry a single breaking change: pi stops reporting installs and updates to
`/api/report-install` and removes the `enableInstallTelemetry` setting
(`SettingsManager.getEnableInstallTelemetry()` / `setEnableInstallTelemetry()`)
together with the `PI_TELEMETRY` environment variable. That removal does not
reach the published behaviour of this package, so no migration is needed:

- `extensions/index.ts` and `lib/**` reference no telemetry, install-report or
  `SettingsManager` API. The extension surface is still `pi.registerCommand` and
  `pi.registerTool` only, and the sole host UI calls are `ctx.ui.notify`
  (`extensions/index.ts`, `lib/status.ts`) and `ctx.ui.input`
  (`lib/verse-docs.ts`);
- the one `PI_TELEMETRY` reference in this repository is `scripts/pi-sdk-smoke.mjs`,
  which exports `PI_TELEMETRY=0` into the harness environment. Pi 1.7.0 no longer
  reads that variable, so the assignment is a harmless no-op; the harness never
  asserted on telemetry, and the refreshed report below still records
  `unhandled_errors=0` and `extension_load_errors=0` with all five cases passing;
- the remaining 1.7.0 changes target surfaces this package does not use:
  terminal session resume (OSC 7577), codemode `models.generateImages()` with
  `{ aspectRatio, size }`, and provider default-model swaps. The harness keeps
  isolating its profile through `PI_CODING_AGENT_DIR`, which 1.7.0 still honours
  next to the new `--agent-dir` flag.

The 1.6.0 component-render note below therefore still describes the current
pins, because this package implements no extension component.

## 1.6.0 breaking change that applies here

The official [Pi v1.6.0 release notes](https://github.com/earendil-works/pi/releases/tag/v1.6.0)
change extension components: `render()` now returns `readonly string[]`, and
`Container` returns the same cached array while its children are unchanged
([#9549](https://github.com/earendil-works/pi/issues/9549)). An extension that
mutates render output in place, including `super.render()` in a `Container`
subclass or an embedded component's result, must copy it first.

`pi-verse-docs` needs no migration for this change, because it implements no
extension component at all:

- every entry in `extensions/index.ts` is `pi.registerCommand` or
  `pi.registerTool`; the file imports no `Component`, `Container` or `render`
  symbol and never touches `ctx.ui` beyond `notify` and `input`
  (`lib/status.ts`, `lib/verse-docs.ts`);
- command output is plain text handed to the host, so the host owns the render
  array and the caching semantics of `#9549` never reach this package;
- nothing here reads or patches an embedded component's output, so there is no
  cached array to mutate accidentally.

The smoke below proves the containing surface rather than the unused one: the
real pinned CLI loads this extension, dispatches `/verse-docs:search` and
renders its notifications, so a regression that reached the command path would
show up as a failing `happy_path` or `error_path` case.

## 1.5.x migration notes that apply here

The official [Pi v1.5.0 release notes](https://github.com/earendil-works/pi/releases/tag/v1.5.0)
move tool argument validation to `@earendil-works/pi-schema`; 1.5.1 and later keep
that path, so the notes below still describe the current pins.
`pi-verse-docs` needs no API migration for this change, because every tool
schema is plain JSON Schema:

- `extensions/index.ts` builds schemas with `Type.Object`, `Type.String`,
  `Type.Number`, `Type.Boolean` and `Type.Optional` only, and imports `Type` from
  `typebox` rather than from `@earendil-works/pi-ai`.
- The package never uses `Type.Refine()`, `Type.BigInt()`, `Type.Undefined()`,
  `Type.Void()`, TypeBox codecs or `Format.Set()` formats. Those features are
  outside JSON Schema and no longer apply to tool arguments; a constraint added
  later must be checked inside `execute()` instead of the schema.
- `StringEnum` is not used. Tool parameters are plain `string` values, so the
  pi-schema `Schema<T>` typing of `StringEnum` does not affect this package.

Two behavioural consequences do reach this package:

1. Pi now coerces loosely typed arguments before validation, so a numeric string
   becomes a number, `"true"` becomes `true`, and `null` in an optional property
   is dropped. `maxChars` and `timeoutMs` therefore always arrive as numbers or
   as `undefined`; the extension keeps using `?? default` and never relies on Pi
   rejecting a string.
2. Validation failures the model sees list pi-schema messages (`- query: missing`,
   `- maxChars: expected number, got string`) instead of TypeBox messages. No
   test or document in this repository asserts the old wording.

`pi-coding-agent` 1.8.0 pins `typebox` to exactly `1.3.27`, so the host keeps its
own nested copy while this package resolves its `typebox` devDependency at the
top of `node_modules` (`1.4.7`), which is what its `Type.*` schemas are built with.

The 1.2.0 migration notes still matter for future edits: `before_agent_start`
carries a `messageType` union (`user` with `prompt` and `images`, `custom` with
`message`), and `ctx.isIdle()` is false while startup handlers run, so
`sendUserMessage()` needs `deliverAs` in that window. This package registers
commands and tools only and does not use those events.

## Runtime verification

```bash
npm install
npm run smoke:pi
```

`npm run ci` runs the same harness after typecheck, lint, the documentation
tests, the unit tests and before the pack dry-run, so CI executes the smoke
instead of only linting its report. The CI workflow runs that command on both
`ubuntu-latest` and `windows-latest`, so the POSIX and Windows shell branches of
`host_shell` and the Windows `.cmd` MCP launcher are exercised on a real host of
each kind.

The harness starts the real locally pinned Pi CLI (`--offline --no-session
--mode rpc -e .`) and asserts five cases against parsed protocol responses:

| Case | What is asserted |
|---|---|
| `extension_load` | Pi lists `verse-docs:search` as a registered extension command |
| `happy_path` | `/verse-docs:search decides` is handled and returns the fixture result `SMOKE_RESULT:decides` |
| `error_path` | an MCP error is surfaced as a handled error notification while Pi still handles the command |
| `reload_cleanup` | a second actual Pi process registers the command, returns the fixture result, and both hosts exit cleanly |
| `host_shell` | the native host shell (PowerShell on Windows, `/bin/sh` on POSIX) launches the pinned CLI and prints exactly the manifest SDK version (`1.8.0`) |

Every case also fails on unhandled rejection, extension load error or a non-zero
exit, and `tests/pi-sdk-smoke-contract.test.mjs` feeds the assertion helpers
deliberately missing or malformed responses to prove they fail. The committed
result is [`docs/verification/pi-sdk-smoke.json`](verification/pi-sdk-smoke.json)
with `verification_contract=pi-sdk-behavior-v2` and the four frozen versions.

`tests/pi-sdk-tool-schema.test.mjs` covers the 1.5.0 validation change without a
live model: it loads this extension through the real Pi loader, asserts that all
eight tool schemas compile under the pinned `@earendil-works/pi-schema`, and
checks the coerced arguments and both error messages a model would see. It fails
if a schema starts using a TypeBox-only keyword, and it proves only one
`pi-schema` copy is installed so the validator under test is Pi's.

The feature path is deterministic and offline: a temporary stdio MCP fixture
answers `search_verse_docs`, so verification makes no paid model request and
needs no network. Pi's extension loader, RPC handling, command dispatch,
extension lifecycle and output formatting are real, not mocked. Provider
inference is outside this compatibility contract, so a `happy_path` pass shows
the extension feature path, not a model answer. The harness runs with an
isolated `PI_CODING_AGENT_DIR` under the system temp directory and removes it
afterwards; production and global Pi settings are never touched.

## Reusing the template baseline

The API migration guidance for this wave was first verified on
`pi-extension-template` (DOT-3243) and is reused here instead of being
researched again. This package adds its own evidence on top of that baseline:

- the feature path is a slash command that shells out through `verse-mcp` over
  stdio, not the template's greeting tool;
- the fixture also covers a failing MCP call and a Windows `.cmd` launcher,
  because `lib/verse-mcp-locator.ts` resolves `PATHEXT` candidates;
- the native shell boundary is asserted through the pinned CLI's `--version`,
  which fails if the shell picks up another Pi install.

Do not copy the template's fixture assertions as proof of this package's
behaviour; adapt the case list above when a feature path changes.
