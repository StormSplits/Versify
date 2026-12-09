# Commands and graph contract

Run `node scripts/versify.mjs help` for exact CLI syntax. All operations accept `--json`. General errors use stderr and exit code `1`. Terse lookup commands (`def`, `explain`, `outline`, `affected`, and `callers --depth`) exit `0` on match, `3` when ambiguous (listing candidates rather than guessing), and `4` when not found.

| Capability | Command |
| --- | --- |
| Full structural index | `build [root] [--vproject file] [--digest root] [--out graph.json]` |
| Batched signature lookup (1+ symbols) | `def graph.json Sym1 [Sym2 ...] [--members] [--exact] [--project-only]` |
| Single-call symbol card | `explain graph.json Symbol [--relations ...] [--project-only]` |
| Line-ordered file outline | `outline graph.json file.verse [--signatures]` |
| Reverse blast-radius traversal | `affected graph.json Symbol [--depth N] [--relations ...] [--project-only]` |
| Subclass & override inventory | `subclasses graph.json Base [--project-only] [--method OnBegin]` |
| Case-insensitive symbol search | `query graph.json name [--exact] [--kind K] [--file sub] [--project-only] [--limit N]` |
| Incoming/outgoing relationships | `callers` (supports `--depth N`) / `callees` |
| File symbols (flat list) | `file graph.json relative/path.verse` |
| Module importers | `importers graph.json module-or-path` |
| Circular import cycle detection | `cycles graph.json [--all]` |
| Shortest path | `path graph.json from to [--directed] [--relations calls,inherits]` |
| Zero-LLM architecture report | `report graph.json [--out report.md] [--top N]` |
| `# shortcut:` & rationale ledger | `debt graph.json [--tag shortcut\|todo\|note\|why] [--all]` |
| Re-extract named files | `update graph.json files...` |
| Hash-based bulk refresh | `auto-update root-or-graph.json` |
| Snapshot differences | `diff old.json new.json` |
| Domain labels | `label graph.json labels.json` |
| Foreground automatic refresh | `watch root-or-graph.json [--interval 2000]` |
| Portable chat context | `export graph.json [--out context.json] [--project-only]` |

Build accepts `--vproject`, repeatable `--digest`, `--package-path`, `--out` and `--strict`. Strict mode rejects parser warnings before replacing the index; unresolved references do not trigger it. Full builds start fresh; incremental refresh preserves semantic labels on stable IDs.

Scanning includes `.verse` and `.digest.verse`, skipping symlinks, hidden folders, dependency/output folders and common Unreal build/actor directories. A specifically passed digest root is scanned even if its parent is normally excluded. `.uasset` and `.umap` are not parsed. UTF-8 decode errors and missing configured packages are explicit failures.

Updates read files and compare SHA-256 hashes. Changed files are re-extracted and all relationships are re-resolved. Additions/deletions/renames are handled by bulk refresh; targeted updates require naming old and new paths. Manifest changes invalidate package mappings. CLI writes use a PID-bearing lock and atomic temporary replacement; direct library callers manage their own lock via `acquireLock`.

## Schema version 1

- `nodes`: files, symbols and imported module references. Symbols have IDs, names, kind, qualified name, source file/line/endLine, parent, package/module paths, signature, parameters, receiver, type/returnType, bases, attributes, specifiers and external status as applicable.
- `edges`: directed `source`, `target`, `relation`, `confidence` plus reference line where applicable. Multiple reference sites may connect the same pair.
- `unresolved`: sites with `unresolved`, `ambiguous` or `dynamic` status and candidate IDs when available.
- `diagnostics`: structural parser warnings with source location.
- `notes`: extracted `# shortcut:`, `# todo:`, `# fixme:`, `# note:`, and `# why:` comment records (`tag`, `text`, `line`, `sourceFile`).
- `files`: physical paths, hashes and cached extractions. Contains source-derived information; local project data, not a public artifact.
- `config`: project/digest roots and manifest configuration.
- `metadata`: counts, parser version, generation time and extracted/reused/removed counts.

Locations are one-based. Project paths are relative; external digests use absolute paths in JSON and compact basenames (`Fortnite.digest.verse:7865`) in human-readable CLI output. Symbol IDs include source file, qualified name and normalized signature hash. Blank-line and body-only edits normally preserve IDs; moves/signature edits can change them. Snapshot differences preserve edge direction and report node metadata changes.

`contains`, `method` and `imports` are extracted syntax. `resolves_to`, `inherits`, `calls`, `constructs`, `casts` and `subscribes` are inferred. Imports are represented by module-reference nodes linked to matching definitions/files. A callback edge is not a direct invocation. A missing edge never proves no runtime dependency exists.

## Limits

This is an independent structural navigation parser, not a complete Verse front end. It does not enforce access rules, instantiate generic types, solve overloads through full argument typing, validate effects, model task scheduling, resolve all higher-order values or expand implicit operator calls. Complex receivers, local `using`, callable aliases and inferred container types may require source reading. Runtime overrides may differ from static targets. Invalid expressions inside otherwise recognized functions may not generate a diagnostic. Always use UEFN to validate compilation and gameplay.

## Library use

`verse-parser.mjs` exports `lex` and `parseVerse`. `verse-graph.mjs` exports `buildIndex`, `refresh`, `findSymbol`, `oneSymbol`, `resolveTarget`, `definitions`, `explainSymbol`, `fileOutline`, `affectedOf`, `subclassesOf`, `importersOf`, `importCycles`, `architectureReport`, `listNotes`, `callersOf`, `calleesOf`, `fileSymbols`, `shortestPath`, `graphDiff`, `labelNodes`, `status`, `exportContext`, `shortFile`, `shortLocation`, `readJSON`, `writeJSON` and `acquireLock`. `buildIndex` returns a graph without writing it. Use explicit paths and serialize writes in your host adapter.
