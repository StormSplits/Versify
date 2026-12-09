<p align="center">
  <img src="docs/versify-banner.svg" alt="Versify — A local code map for Epic's Verse and UEFN" width="900"/>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Verse_%26_UEFN-Release_44.00_Ready-8B5CF6?style=flat-square" alt="UEFN Release 44.00 Ready"/>
  <img src="https://img.shields.io/badge/Node.js-20%2B-10B981?style=flat-square" alt="Node.js 20+"/>
  <img src="https://img.shields.io/badge/Dependencies-Zero-06B6D4?style=flat-square" alt="Zero Dependencies"/>
  <img src="https://img.shields.io/badge/API_Keys-None_Required-F59E0B?style=flat-square" alt="No API Keys"/>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-38BDF8?style=flat-square" alt="MIT License"/></a>
</p>

<p align="center">
  <b>Stop making your AI coding assistant hunt blindly through Verse files and 1.3 MB Epic digests.</b><br/>
  Versify builds a fast, local map of your UEFN project so you and your coding agent jump straight to the exact device, event handler, Scene Graph component, or Epic API signature you need — in one call.
</p>

---

## See it in action

<p align="center">
  <img src="docs/demo-navigation.svg" alt="Animated demo showing Versify explaining a Verse device, Epic digest APIs, event subscriptions, and reflected UI widgets in one call" width="900"/>
</p>

<p align="center">
  <em>One command maps a Verse device's entry point, Epic digest APIs, subscribed event handlers, reflected UI widgets, and cross-file helpers — without opening raw 14,000-line digest files.</em>
</p>

---

## Why Verse developers use Versify

Building a real UEFN island means juggling two worlds at once: **your own `.verse` files** (devices, Scene Graph components, UI sessions, game loops) and **Epic's massive generated digests** (`Fortnite.digest.verse`, `Verse.digest.verse`, `UnrealEngine.digest.verse`, and your project's reflected asset digest — easily **25,000+ lines** even on a medium island).

Without a map, AI coding assistants burn huge token budgets grepping and skimming giant files just to verify a single `chair_device` event or `Widgets.hud` field — and still risk missing a caller when you refactor.

**Versify fixes that with four practical advantages:**

| Everyday UEFN pain point | What Versify gives you instead |
|---|---|
| **Slow, expensive Epic digest lookups** | Look up 1 or 10 exact Verse signatures in a **single batched call** (`def`) across project code and all Epic digests. |
| **Guessing what breaks before editing** | Trace every caller, event subscription, constructor, and subclass **before** touching a shared helper or device (`affected`). |
| **Losing track of devices & Scene Graph pieces** | List every `creative_device`, Scene Graph `component`, `entity` prefab, top hub, and import cycle in seconds (`subclasses`, `report`, `cycles`). |
| **Bloated, repetitive AI code** | Because your agent immediately sees existing helpers, reflected widgets, and exact API signatures, it reuses what you already built and writes smaller, cleaner Verse that compiles on the first try. |

<p align="center">
  <img src="docs/workflow-map.svg" alt="Four-step workflow diagram showing how Versify maps a UEFN project locally in under a second and feeds 1-call answers into cleaner verified Verse code" width="900"/>
</p>

> [!TIP]
> **100% local, zero cloud lock-in.** Versify runs purely on Node.js 20+ with zero external packages, zero network calls, and zero API keys. Your map stays on disk — only the compact answers enter your AI's context window.

---

## Live UEFN Benchmark

To verify real-world value (not guesswork), we ran a controlled 3-way A/B benchmark on a **live UEFN Release 44.00 project** (**17 authored `.verse` files**, 6,982 lines / 310 KB + **4 generated digests**, 25,522 lines / 1.30 MB = **32,504 lines** total). Every coding task was compiled live inside UEFN with `0 errors` and `0 warnings`.

<p align="center">
  <img src="docs/benchmark-tokens.svg" alt="Grouped bar chart comparing total tokens per task: Without Versify vs Versify v1.0 vs Versify v1.1 across Dry-Small, Dry-Big, Wet-Small, and Wet-Big tasks" width="900"/>
</p>

<p align="center">
  <img src="docs/benchmark-efficiency.svg" alt="Horizontal efficiency chart showing Versify v1.1 aggregate reductions: -75.7% tool output read, -63.6% total tokens, -63.4% context growth, -51.9% tool calls, -47.6% fresh input, and -14.1% wall-clock time" width="900"/>
</p>

### Exact numbers (12 isolated runs, same model & prompts)

| Task | Type | Without Versify | Versify v1.0 | Versify v1.1 | v1.1 vs. No Versify | Raw Text Read Δ | Live UEFN Compile |
|---|---|---:|---:|---:|---:|---:|---|
| Symbol & caller trace | Read-only (small) | 291,163 tok | 159,434 tok | **78,073 tok** | **-73.2%** (`39s` vs `82s`) | **-72.7%** | N/A |
| Cross-file + 3-digest architecture map | Read-only (big) | 322,353 tok | 258,547 tok | **167,862 tok** | **-47.9%** (`11` vs `17` calls) | **-62.3%** | N/A |
| Reflected HUD button counter device | Live coding (small) | 251,431 tok | 129,431 tok | **137,482 tok** | **-45.3%** | **-86.8%** | `Success` (0 err) |
| Multi-device + 4-digest challenge beacon | Live coding (big) | 640,898 tok | 408,834 tok | **164,284 tok** | **-74.4%** (`85s` vs `126s`) | **-81.9%** | `Success` (0 err) |
| **All 4 tasks combined** | **Total** | **1,505,845 tok** | **956,246 tok** | **547,701 tok** | **-63.6%** (**-14.1% faster**) | **-75.7%** | **100% 1st try** |

**What stands out:**
- **958,144 tokens saved** across just four realistic tasks (`-63.6%` total tokens, `-47.6%` fresh uncached input, `-63.4%` context growth).
- **Biggest wins happen on real UEFN coding (`-74.4%` on Wet-Big):** batching Epic digest signatures in one `def` call dropped tool calls from `35 → 11` (`-68.6%`), cut wall-clock time by **32.5%**, and produced **16.7% shorter, cleaner Verse code** (`155` vs `186` lines) that compiled on the very first build.
- **Instant local builds (`0` AI tokens):** `243 ms` source-only, `894 ms` with full UEFN 44.00 digests (`9,857` symbols, `17,580` relationships, `0` warnings), and `~540 ms` for incremental single-file refreshes.
- **Honest scope:** Measured `n=1` per arm on one UEFN project and one model. Loading `SKILL.md` adds ~1.2k tokens once per session. For a tiny one-line text edit in a file you already have open, editing the file directly is still the fastest path.

---

## Quick Start (2 minutes)

### Prerequisites
- **Node.js 20 or newer** (`node --version`)
- A UEFN project folder with `.verse` files (plus its `.vproject` file when you want Epic & asset digests included)

### Step 1 — Get Versify

```bash
git clone https://github.com/StormSplits/Versify.git
cd Versify
```

*(Or use GitHub's **Code → Download ZIP** and extract it. There is no `npm install` step required.)*

### Step 2 — Install the skill for your AI assistant

Pick the host you use:

```bash
node scripts/install.mjs --agent claude     # Claude Code
node scripts/install.mjs --agent cursor     # Cursor
node scripts/install.mjs --agent codex      # OpenAI Codex
node scripts/install.mjs --agent kimi       # Kimi Code
node scripts/install.mjs --agent generic    # Shared Agent Skills (~/.agents/skills)
```

> Want a project-only or custom folder install? Add `--scope project --root /path/to/project` or `--dest /exact/skill/folder`. Add `--dry-run` to preview without writing files.

### Step 3 — (Optional) Install global CLI commands

If you want `versify`, `versify-mcp`, and `versify-install` available from any terminal:

```bash
npm install -g . --ignore-scripts --no-audit --no-fund
versify --help
```

### Step 4 — Map your UEFN project and ask questions

Run once from your project's Verse source folder (include `--vproject` to map Epic & reflected asset digests too):

```bash
versify build /path/to/YourProject/Content --vproject /path/to/YourProject.vproject
```

Now use 1-call lookups instead of grepping raw files:

```bash
# Look up multiple Epic or project signatures in ONE call
versify def versify-out/graph.json button_device.InteractedWithEvent chair_device.SeatedEvent Widgets.hud

# Inspect a class or method card (signature + callers + callees + subscriptions)
versify explain versify-out/graph.json shop_device.OnBegin

# Preview a large file's structure without opening 1,500 lines
versify outline versify-out/graph.json SlateDragon/slate_dragon_controller.verse --signatures

# See everything affected before refactoring a shared helper (up to 3 hops)
versify affected versify-out/graph.json inventory_service.AddItem --depth 3

# List every creative_device (or Scene Graph component) and its entry point
versify subclasses versify-out/graph.json creative_device --project-only --method OnBegin

# Generate a full zero-AI architecture overview, check cycles, or list # shortcut: notes
versify report versify-out/graph.json
versify cycles versify-out/graph.json
versify debt versify-out/graph.json --tag shortcut

# Refresh after editing files (fast, no Git required)
versify auto-update /path/to/YourProject/Content
```

*(Without the global CLI installed, replace `versify` with `node /path/to/Versify/scripts/versify.mjs`, or `scripts\versify.cmd` on Windows.)*

---

## Everyday UEFN Recipes

### 1. Check Epic APIs before writing a new device
Ask your agent:
> *"Use `versify def` to check the exact signatures for `button_device.InteractedWithEvent`, `hud_message_device.SetText`, `accolades_device.Award`, and `Widgets.hud`, then create the new device using our project's existing UI pattern and compile it in UEFN."*

### 2. Trace a button or trigger bug end-to-end
```bash
versify explain versify-out/graph.json shop_device.OnBegin
versify affected versify-out/graph.json shop_device.SelectOffer --depth 4
```
You immediately see the UI button subscription, every handler in the chain, and any unresolved call sites worth inspecting in source.

### 3. Onboard onto a big UEFN island (including Scene Graph)
```bash
versify report versify-out/graph.json --out architecture.md
versify subclasses versify-out/graph.json component --project-only --method OnBeginSimulation
```
Get an instant inventory of every `creative_device`, Scene Graph `component`, `entity` prefab, top hub symbol, connected subsystem, and import cycle — in under a second with zero AI cost.

---

## Optional: Connect over Local MCP

Any MCP-capable assistant can query Versify directly as read-only tools (`versify_def`, `versify_explain`, `versify_outline`, `versify_affected`, `versify_subclasses`, `versify_report`, `versify_debt`, `versify_cycles`, `versify_query`, `versify_path`, and more).

Add this entry to your host's MCP configuration with your own absolute paths:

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

Runs as a local stdio subprocess — no open network port and no remote service.

---

## Works With Every Major Agent

| Environment | Recommended setup |
|---|---|
| **Claude Code** | `node scripts/install.mjs --agent claude` or local MCP |
| **Cursor** | `node scripts/install.mjs --agent cursor` or local MCP |
| **OpenAI Codex** | `node scripts/install.mjs --agent codex` or local MCP |
| **Kimi Code** | `node scripts/install.mjs --agent kimi` or local MCP |
| **Antigravity & other Agent-Skills hosts** | `node scripts/install.mjs --agent generic` (or `--dest <skills-dir>`) or local MCP |
| **Chat-only web apps** | Export a clean snapshot with `versify export versify-out/graph.json --project-only --out context.json` |

Review `context.json` before uploading it to any cloud chat; local disk paths are stripped, though your own symbol names and signatures remain.

---

## Updating & Uninstalling

### Update Versify
```bash
git pull
npm install -g . --ignore-scripts --no-audit --no-fund   # if global CLI is installed
```
Then reinstall your skill copy (uninstall the unmodified old copy first, then re-run `node scripts/install.mjs --agent <host>`) and refresh your project map with `versify auto-update`.

### Uninstall a skill copy
```bash
node scripts/install.mjs --agent claude --uninstall   # match your original --agent / --scope / --dest
```
The uninstaller verifies file hashes before deleting and leaves your Verse files, maps, and host settings untouched.

### Remove global CLI commands
```bash
npm uninstall -g versify-verse
```

---

## Troubleshooting

| Symptom | Quick fix |
|---|---|
| **`node` not found** | Install Node.js 20+ and verify `node --version` works in the shell your agent uses. |
| **Missing Epic API or asset symbols** | Rebuild with `--vproject /path/to/YourProject.vproject` (never edit generated `.digest.verse` files). |
| **Ambiguous symbol (exit code `3`)** | Refine with `Class.Member`, `File:Symbol`, or the exact ID returned by `query`. |
| **Out-of-date map** | Run `versify status versify-out/graph.json`, then `versify auto-update .`. |
| **Index locked** | Another build/update is writing. If an earlier process crashed, confirm its PID exited before removing the `.lock` file. |
| **Need compiler verification** | Versify is a navigation and safety aid — **UEFN remains the authority for compiling Verse and playtesting gameplay.** |

---

## Documentation & Verification

- [Commands & graph contract](references/commands-and-schema.md) — full command reference, exit codes, and library exports
- [Installation & compatibility guide](references/installation.md) — per-host setup and MCP configuration
- [Research notes](references/research.md) — UEFN 42.00–44.00 compatibility sources
- [Verification log](references/validation.md) — automated test and live UEFN validation summary

To verify the repository locally:

```bash
npm test
npm run verify
npm pack --dry-run --ignore-scripts
```

Licensed under the [MIT License](LICENSE). Versify is an independent community project and is not affiliated with or endorsed by Epic Games.
