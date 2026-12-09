---
name: versify
description: Index, navigate, and author Epic Verse and UEFN code with a local structural graph. Use for batched API/digest signature lookups, tracing calls, event subscriptions, and blast radius before editing, exploring devices and Scene Graph components, auditing import cycles or shortcut debt, and keeping Verse changes minimal and verified. Does not compile Verse or validate gameplay behavior.
---

# Versify

Use the bundled CLI or Versify MCP tools to pinpoint exact Verse symbols, signatures, and relationships before reading source files. Requires Node.js 20+ using built-in modules only — no npm packages, Python, network, or API keys.

Resolve `scripts/versify.mjs` relative to this skill's location (shown below as `CLI`; use `versify` if installed globally, or `scripts/versify.cmd` on Windows). Never read raw `versify-out/graph.json` directly into context.

## 1. Build or check freshness

1. Identify the Verse source root and, when available, the project's `.vproject` so Epic API and asset digests (`Fortnite.digest.verse`, `Verse.digest.verse`, `UnrealEngine.digest.verse`, `*-Assets.digest.verse`) are indexed alongside project code.
2. Build if no index exists; otherwise run `status` and refresh with `auto-update` if stale. Do not ignore missing roots or parser warnings.

```text
node CLI build . --vproject /path/to/Project.vproject
node CLI status versify-out/graph.json
node CLI update versify-out/graph.json EditedFile.verse
node CLI auto-update .
```

## 2. Navigate with terse & batched queries first

Pick the smallest command that answers your question in one call, then read only the exact source lines you still need:

| Question | Cheapest 1-call command |
|---|---|
| Exact signatures / lines for 1 or many symbols (project or Epic digests) | `node CLI def graph.json Sym1 Sym2 Class.Member --members` |
| Full symbol card (signature, callers, callees, subscriptions, local unresolved) | `node CLI explain graph.json Class.Method` |
| File structure without reading a whole large `.verse` file | `node CLI outline graph.json path/file.verse --signatures` |
| Refactoring blast radius (transitive callers, subscribers, constructors) | `node CLI affected graph.json Symbol --depth 3` |
| All `creative_device` or Scene Graph `component` subclasses (+ override line) | `node CLI subclasses graph.json creative_device --project-only --method OnBegin` |
| Broad symbol search, call path, or module importers | `query --project-only --limit 20` / `path --directed` / `importers` |
| Whole-project architecture overview, import cycles, or `# shortcut:` debt | `report` / `cycles` / `debt --tag shortcut` |

- **Batch digest lookups in one `def` call** instead of running separate searches or opening huge `.digest.verse` files. `def` returns short paths (`Fortnite.digest.verse:7865`) and exact Verse signatures (including overloads).
- Terse lookups (`def`, `explain`, `outline`, `affected`) exit `0` on match, `3` when ambiguous (refine with `Class.Member`, `File:Symbol`, or exact ID), and `4` when not found.
- No match does not prove absence: check `diagnostics` and fall back to text search for dynamic calls or complex generics.

## 3. Write minimal, verified Verse (read before edit)

1. **Trace scope first:** Before editing a shared class, helper, or device, run `affected` / `explain` to see every caller, event subscription, and subclass it touches. Never guess Epic digest signatures — verify them with `def`.
2. **Take the smallest complete Verse solution:**
   - Reuse existing project helpers, devices, Scene Graph components, and reflected widgets first (check `report` / `outline`).
   - Next, use built-in Verse/Fortnite/UE APIs verified in the project's digests via `def`.
   - Write only the minimum clean Verse code the task requires — no speculative wrappers, unused abstractions, or extra config nobody asked for.
3. **Never cut UEFN/Verse safety:** Preserve failable-context (`<decides>`) boundaries, `@editable` / `@editable_slider` / `@editable_number` defaults, `creative_device` cleanup (`PlayerRemovedEvent()`, `[]cancelable` cancellation in `OnEnd<override>()`), Scene Graph `component` lifecycle rules (`class<final_super>(component)`, `(super:)OnBeginSimulation()`, TickEvent/subscription cleanup in `OnEndSimulation<override>()`), strict `<public>`/`<protected>` visibility on scoped interfaces, and trust-boundary validation.
4. **Mark deliberate shortcuts:** Record known limits with `# shortcut: <limit>, <when to upgrade>` and audit them with `node CLI debt graph.json --tag shortcut`.
5. **Refresh and verify honestly:** After editing, run `update`/`auto-update` to refresh the graph, then compile in UEFN. End with what was verified (static graph, live UEFN compile) vs. what remains unverified (in-editor playtest, runtime networking).

## 4. Reliability boundary & references

Versify is an independent structural Verse parser, not Epic's compiler. `contains`, `method`, and `imports` are `EXTRACTED`; `calls`, `subscribes`, `constructs`, `casts`, `inherits`, and `resolves_to` are `INFERRED`. Zero parser warnings is not a compilation result — always use UEFN to validate compilation and gameplay.

MCP exposes the same read-only navigation (`versify_def`, `versify_explain`, `versify_outline`, `versify_affected`, `versify_subclasses`, `versify_importers`, `versify_cycles`, `versify_report`, `versify_debt`, plus `versify_build`/`versify_refresh`/`versify_query`/`versify_neighbors`/`versify_file`/`versify_path`/`versify_status`/`versify_diagnostics`/`versify_export`).

For installation and MCP setup see [references/installation.md](references/installation.md). For full CLI/schema details see [references/commands-and-schema.md](references/commands-and-schema.md). For research and validation see [references/research.md](references/research.md).

When modifying Versify itself, run `npm test` and `npm run verify`.
