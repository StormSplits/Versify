<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/versify-logo-dark.png"/>
    <source media="(prefers-color-scheme: light)" srcset="docs/versify-logo-light.png"/>
    <img src="docs/versify-logo-light.png" alt="Versify" width="240"/>
  </picture>
</p>

<p align="center">
  <b>A local code map for Epic's Verse and UEFN.</b><br/>
  Index your project and Epic digests once, then look up exact symbols, signatures, callers and impact in one call.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/UEFN_%26_Verse-Release_44.00-151B18?style=flat-square&labelColor=151B18&color=B8F044" alt="UEFN Release 44.00"/>
  <img src="https://img.shields.io/badge/Node.js-20%2B-151B18?style=flat-square&labelColor=242D28&color=151B18" alt="Node.js 20+"/>
  <img src="https://img.shields.io/badge/Dependencies-Zero-151B18?style=flat-square&labelColor=242D28&color=151B18" alt="Zero Dependencies"/>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-151B18?style=flat-square&labelColor=242D28&color=151B18" alt="MIT License"/></a>
</p>

---

## What Versify is

Versify is a small local toolkit and agent skill for Verse projects in Unreal Editor for Fortnite (UEFN). It builds a map of your `.verse` files alongside your project's generated Epic and asset digests, so you and your coding agent can jump straight to the right line instead of scanning entire folders.

It runs locally on Node.js 20+ with no npm dependencies, no API keys and no network calls.

<p align="center">
  <img src="docs/demo-navigation.svg" alt="Animated demo of Versify tracing a Verse device, Epic digest API, event subscription, reflected UI widget and helper call in one command" width="900"/>
</p>

## Why it helps in Verse and UEFN

A real UEFN island is rarely small. Even a 17-file project brings along more than 25,000 lines of generated digest files (`Fortnite.digest.verse`, `Verse.digest.verse`, `UnrealEngine.digest.verse` and your reflected assets digest).

Without a local map, coding agents spend most of their context window opening large files just to confirm a `chair_device` event, a Scene Graph `component` method or a reflected `Widgets.hud` field. That costs tokens, slows down answers and makes it easy to miss a caller when changing shared code.

With Versify:

- **One call for exact API signatures.** Query multiple project or Epic digest symbols together with `def` instead of opening raw digest files.
- **Clear impact before you edit.** Run `explain` or `affected` to see every caller, event subscription and subclass touching a function before refactoring.
- **Instant project inventory.** List every `creative_device`, Scene Graph `component`, `entity` prefab, import cycle and `# shortcut:` note across the island.
- **Cleaner Verse code.** When an agent sees your existing helpers, reflected UI widgets and verified Epic signatures up front, it reuses what is already there and compiles cleanly on the first build.

<p align="center">
  <img src="docs/workflow-map.svg" alt="Versify workflow: .verse files, Epic digests and reflected assets feed into one local project graph queried by def, explain, affected, subclasses and report" width="900"/>
</p>

## Benchmark

We tested Versify on a live UEFN Release 44.00 project containing 17 authored `.verse` files (6,982 lines, 310 KB) and 4 generated digests (25,522 lines, 1.30 MB), for 32,504 lines total. Each task ran in an isolated session with the same model, tools and prompts, comparing no index against Versify v1.0 and Versify v1.1. Both coding tasks compiled live in UEFN on the first attempt with 0 errors and 0 warnings.

<p align="center">
  <img src="docs/benchmark-tokens.svg" alt="Grouped bar chart comparing total tokens per task across Without Versify, Versify v1.0 and Versify v1.1" width="900"/>
</p>

<p align="center">
  <img src="docs/benchmark-efficiency.svg" alt="Aggregate benchmark summary showing 63.6 percent fewer total tokens and 75.7 percent less raw tool output read with Versify v1.1" width="900"/>
</p>

### Task breakdown (12 isolated runs)

| Task | Type | Without Versify | Versify v1.0 | Versify v1.1 | Change vs. Without | Raw text read | Live compile |
|---|---|---:|---:|---:|---:|---:|---|
| Symbol and caller trace | Read only (small) | 291,163 | 159,434 | **78,073** | **-73.2%** | -72.7% | N/A |
| Cross-file + 3-digest map | Read only (big) | 322,353 | 258,547 | **167,862** | **-47.9%** | -62.3% | N/A |
| Reflected HUD button device | Live code (small) | 251,431 | 129,431 | **137,482** | **-45.3%** | -86.8% | Success (0 err) |
| Multi-device + 4-digest beacon | Live code (big) | 640,898 | 408,834 | **164,284** | **-74.4%** | -81.9% | Success (0 err) |
| **All 4 tasks combined** | **Total** | **1,505,845** | **956,246** | **547,701** | **-63.6%** | **-75.7%** | **100% 1st build** |

Notes on scope and build speed:

- Local map builds use zero AI tokens: `243 ms` for project files only, `894 ms` with full UEFN 44.00 digests (9,857 symbols, 17,580 relationships, 0 warnings) and around `540 ms` for single-file refreshes.
- Across all four tasks, total tool calls dropped from 79 to 38 (-51.9%), wall-clock time dropped from 361 s to 310 s (-14.1%), and the large live-coding file came out 16.7% shorter (155 lines vs. 186 lines).
- Results come from one UEFN project and one model (`n=1` per arm). Loading `SKILL.md` adds roughly 1.2k tokens once per session. For a tiny edit in a file you already have open, editing it directly is still simpler.

---

## Setup and installation

### Requirements

- **Node.js 20 or newer** (`node --version`)
- A UEFN project with `.verse` source files (and its `.vproject` file when you want Epic and asset digests included)

### 1. Download or clone Versify

```bash
git clone https://github.com/StormSplits/Versify.git
cd Versify
```

You can also use GitHub's **Code > Download ZIP** and extract the folder. No `npm install` step is needed.

### 2. Install the skill for your coding agent

Run the installer for the host you use:

```bash
node scripts/install.mjs --agent claude     # Claude Code
node scripts/install.mjs --agent cursor     # Cursor
node scripts/install.mjs --agent codex      # OpenAI Codex
node scripts/install.mjs --agent kimi       # Kimi Code
node scripts/install.mjs --agent generic    # Shared Agent Skills (~/.agents/skills)
```

For a project-scoped install or custom path, pass `--scope project --root /path/to/project` or `--dest /exact/skill/folder`. Pass `--dry-run` first if you want to preview the destination without writing files.

### 3. Optional: install global CLI commands

If you want `versify`, `versify-mcp` and `versify-install` available on your `PATH`:

```bash
npm install -g . --ignore-scripts --no-audit --no-fund
versify --help
```

Without a global install, run `node /path/to/Versify/scripts/versify.mjs` (or `scripts\versify.cmd` on Windows) in place of `versify`.

### 4. Build your project map and query it

Build once from your project's Verse source root:

```bash
versify build /path/to/YourProject/Content --vproject /path/to/YourProject.vproject
```

Common everyday lookups:

```bash
# Look up several project or Epic digest signatures in one call
versify def versify-out/graph.json button_device.InteractedWithEvent chair_device.SeatedEvent Widgets.hud

# Inspect a symbol card (signature, callers, callees, subscriptions and unresolved sites)
versify explain versify-out/graph.json shop_device.OnBegin

# View a large file's structure without opening the whole file
versify outline versify-out/graph.json SlateDragon/slate_dragon_controller.verse --signatures

# Trace everything affected before changing a shared helper (up to 3 hops)
versify affected versify-out/graph.json inventory_service.AddItem --depth 3

# List every creative_device or Scene Graph component and its entry point
versify subclasses versify-out/graph.json creative_device --project-only --method OnBegin
versify subclasses versify-out/graph.json component --project-only --method OnBeginSimulation

# Generate a local architecture summary, check import cycles or list # shortcut: notes
versify report versify-out/graph.json
versify cycles versify-out/graph.json
versify debt versify-out/graph.json --tag shortcut

# Refresh after editing files (no Git required)
versify auto-update /path/to/YourProject/Content
```

---

## Optional: connect over local MCP

If your coding assistant supports local stdio MCP servers, add a `versify` entry to its MCP config with your own absolute paths:

```json
{
  "mcpServers": {
    "versify": {
      "command": "node",
      "args": [
        "/absolute/path/to/Versify/scripts/versify-mcp.mjs",
        "--root", "/absolute/path/to/YourProject/Content",
        "--vproject", "/absolute/path/to/YourProject.vproject"
      ]
    }
  }
}
```

This exposes read-only navigation tools (`versify_def`, `versify_explain`, `versify_outline`, `versify_affected`, `versify_subclasses`, `versify_importers`, `versify_cycles`, `versify_report`, `versify_debt`, `versify_query`, `versify_neighbors`, `versify_path`, `versify_file`, `versify_status`, `versify_diagnostics` and `versify_export`) plus `versify_build` and `versify_refresh`. No network port is opened.

---

## Supported hosts

| Host | Setup |
|---|---|
| Claude Code | `node scripts/install.mjs --agent claude` or local MCP |
| Cursor | `node scripts/install.mjs --agent cursor` or local MCP |
| OpenAI Codex | `node scripts/install.mjs --agent codex` or local MCP |
| Kimi Code | `node scripts/install.mjs --agent kimi` or local MCP |
| Antigravity and other Agent Skills hosts | `node scripts/install.mjs --agent generic` (or `--dest <skills-dir>`) or local MCP |
| Chat-only web apps | Export a clean snapshot with `versify export versify-out/graph.json --project-only --out context.json` |

Review `context.json` before uploading it to a web chat. Local file roots are stripped, though your own symbol names and signatures remain.

---

## Updating and uninstalling

Update from your checkout:

```bash
git pull
npm install -g . --ignore-scripts --no-audit --no-fund   # if global CLI is installed
```

To replace a copied skill, uninstall the old copy first and run the install command again:

```bash
node scripts/install.mjs --agent claude --uninstall
node scripts/install.mjs --agent claude
```

Remove the global CLI with:

```bash
npm uninstall -g versify-verse
```

The uninstaller checks file hashes before removing only the installed skill directory and leaves your Verse files, maps and host settings intact.

---

## Troubleshooting

| Issue | Fix |
|---|---|
| `node` not found | Install Node.js 20+ and verify `node --version` in the shell your agent uses. |
| Missing Epic API or asset symbols | Rebuild with `--vproject /path/to/YourProject.vproject`. Never edit generated `.digest.verse` files. |
| Ambiguous symbol (exit code `3`) | Qualify the lookup with `Class.Member`, `File:Symbol` or the exact ID from `query`. |
| Stale map after edits | Run `versify status versify-out/graph.json`, then `versify auto-update .`. |
| Index locked | Another build or update is writing. If a prior process crashed, confirm its PID has exited before deleting the `.lock` file. |
| Compiler errors in UEFN | Versify is a navigation aid only. Always compile and playtest in UEFN. |

---

## Further documentation

- [Commands and graph contract](references/commands-and-schema.md)
- [Installation and host compatibility](references/installation.md)
- [Research notes](references/research.md)
- [Verification log](references/validation.md)

Run local checks any time:

```bash
npm test
npm run verify
npm pack --dry-run --ignore-scripts
```

Released under the [MIT License](LICENSE). Versify is an independent project and is not affiliated with or endorsed by Epic Games.
