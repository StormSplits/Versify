#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from './entrypoint.mjs';
import {
  buildIndex, refresh, readJSON, writeJSON, acquireLock,
  findSymbol, neighbors, fileSymbols, shortestPath, graphDiff, labelNodes, status, exportContext,
  definitions, explainSymbol, fileOutline, affectedOf, subclassesOf, importersOf, importCycles, architectureReport, listNotes,
  shortFile, shortLocation, VERSION
} from './verse-graph.mjs';

const EXIT_AMBIGUOUS = 3;
const EXIT_NOT_FOUND = 4;

const HELP = `Versify ${VERSION} - local Verse code navigation & analysis (Node.js 20+)

  build [root] [--vproject file] [--digest root] [--package-path /domain/Project] [--out graph.json]
  def <graph.json> <name1> [name2 ...] [--members] [--exact] [--project-only]   Batched signature lookup
  explain <graph.json> <symbol-or-ID> [--relations ...] [--project-only]        1-call symbol card
  outline <graph.json> <file> [--signatures]                                    Line-ordered file map
  affected <graph.json> <symbol-or-ID> [--depth N] [--relations ...] [--project-only]  Blast radius
  subclasses <graph.json> <base> [--project-only] [--method OnBegin]            Subclasses + override lines
  query <graph.json> <name> [--exact] [--kind kind] [--file substring] [--project-only] [--limit N]
  callers|callees <graph.json> <symbol-or-ID> [--relations calls,subscribes,constructs] [--depth N]
  file <graph.json> <relative-file>
  importers <graph.json> <module-or-path>
  cycles <graph.json> [--all]                                                   Import cycle detection
  path <graph.json> <from> <to> [--directed] [--relations calls,inherits]
  report <graph.json> [--out report.md] [--top N]                               Architecture report (0 LLM)
  debt <graph.json> [--tag shortcut|todo|note|why] [--all]                      Shortcut & rationale ledger
  update <graph.json> <file...>       Re-extract named files and re-resolve the graph
  auto-update [root-or-graph.json]    Hash scan: added, edited, deleted files; works without Git
  status <graph.json>                Check freshness and show counts
  diagnostics <graph.json>           Parser warnings and unresolved references
  diff <old.json> <new.json>          Compare graph snapshots
  label <graph.json> <labels.json>    Apply {exactSymbolID: [labels]} supplied by the agent
  export <graph.json> [--out context.json] [--project-only]  Portable chat context
  watch [root-or-graph.json] [--interval 2000]  Refresh while this process runs; Ctrl+C stops
  help

All commands accept --json for machine output. Terse lookups (def, explain, outline, affected)
exit 0 on match, 3 when ambiguous, 4 when not found. build/update/auto-update accept --strict
to fail before writing when parser diagnostics exist. Default output: versify-out/graph.json.
No network, API keys, npm packages, Epic compiler, or automatic background installation.
`;

function parseArgs(argv) {
  const positional = [], options = { digest: [] };
  const flags = new Set(['json', 'exact', 'project-only', 'directed', 'strict', 'help', 'version', 'members', 'signatures', 'all']);
  const values = new Set(['vproject', 'digest', 'package-path', 'out', 'kind', 'file', 'relations', 'limit', 'interval', 'depth', 'method', 'tag', 'top']);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') { positional.push(...argv.slice(i + 1)); break; }
    if (!arg.startsWith('--')) { positional.push(arg); continue; }
    const eq = arg.indexOf('=');
    const key = eq > 2 ? arg.slice(2, eq) : arg.slice(2);
    if (flags.has(key) && eq < 0) options[key] = true;
    else if (values.has(key)) {
      const value = eq > 2 ? arg.slice(eq + 1) : argv[++i];
      if (value === undefined || (eq < 0 && value.startsWith('--'))) throw new Error(`Missing value for --${key}`);
      if (key === 'digest') options.digest.push(value); else options[key] = value;
    } else throw new Error(`Unknown option: ${arg}`);
  }
  return { positional, options };
}
function load(file) {
  const graph = readJSON(file);
  if (graph.schemaVersion !== 1 || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges) || !Array.isArray(graph.files)) throw new Error(`Invalid Versify graph: ${file}`);
  return graph;
}
function graphPath(input = '.') { return input.toLowerCase().endsWith('.json') ? path.resolve(input) : path.resolve(input, 'versify-out', 'graph.json'); }
function save(file, graph, strict) {
  if (strict && graph.diagnostics.length) throw new Error(`${graph.diagnostics.length} parser warning(s); index was not written. Build without --strict and inspect diagnostics.`);
  writeJSON(file, graph); return { graphPath: path.resolve(file), ...graph.metadata };
}
function parsePosInt(val, flag, fallback) {
  if (val === undefined) return fallback;
  const n = Number(val);
  if (!Number.isInteger(n) || n < 1) throw new Error(`--${flag} must be a positive integer`);
  return n;
}
function formatDefs(results) {
  const lines = [];
  for (const r of results) {
    if (r.status === 'not_found') { lines.push(`NOT_FOUND  ${r.query}`); continue; }
    if (r.status === 'ambiguous') lines.push(`AMBIGUOUS  ${r.query} (${r.totalMatches} matches; refine with Class.Member or File:Symbol)`);
    if (r.status === 'overloads') lines.push(`OVERLOADS  ${r.query} (${r.totalMatches} overloads)`);
    for (const m of r.matches) {
      lines.push(`${m.kind.padEnd(10)} ${m.location}  ${m.signature || m.qualifiedName}`);
      if (m.members) {
        for (const k of m.members) lines.push(`  L${k.line} ${k.kind.padEnd(9)} ${k.signature || k.label}`);
        if (m.totalMembers > m.members.length) lines.push(`  ... (+${m.totalMembers - m.members.length} more members)`);
      }
    }
  }
  return lines.join('\n');
}
function formatExplain(res) {
  if (res.status !== 'ok') {
    if (res.status === 'not_found') return `NOT_FOUND  ${res.query}`;
    return [`AMBIGUOUS  ${res.query}:`, ...res.matches.map(m => `  ${m.kind.padEnd(10)} ${m.location}  ${m.qualifiedName}  (${m.id})`)].join('\n');
  }
  const s = res.symbol;
  const lines = [
    `${s.kind}  ${s.qualifiedName}  (${s.location}${s.endLine > s.line ? `-L${s.endLine}` : ''})`,
    `  sig:  ${s.signature || s.label}`,
    `  file: ${s.file}`,
    `  id:   ${s.id}`
  ];
  if (s.bases?.length) lines.push(`  bases: ${s.bases.join(', ')}`);
  if (res.subclasses?.length) {
    const more = (res.totalSubclasses || res.subclasses.length) - res.subclasses.length;
    lines.push(`  subclasses (${res.totalSubclasses || res.subclasses.length}): ${res.subclasses.map(c => `${c.qualifiedName} (${c.location})`).join(', ')}${more > 0 ? ` ... (+${more} more; use subclasses --project-only)` : ''}`);
  }
  if (res.members?.length) {
    lines.push(`Members (${res.totalMembers}):`);
    for (const m of res.members) lines.push(`  L${m.line} ${m.kind.padEnd(9)} ${m.signature || m.label}`);
    if (res.totalMembers > res.members.length) lines.push(`  ... (+${res.totalMembers - res.members.length} more)`);
  }
  if (res.incoming.length) {
    lines.push(`Incoming (${res.totalIncoming || res.incoming.length}):`);
    for (const e of res.incoming) lines.push(`  <- [${e.relation}${e.line ? ` L${e.line}` : ''}] ${e.node.qualifiedName}  (${e.node.location})`);
    if ((res.totalIncoming || 0) > res.incoming.length) lines.push(`  ... (+${res.totalIncoming - res.incoming.length} more)`);
  }
  if (res.outgoing.length) {
    lines.push(`Outgoing (${res.totalOutgoing || res.outgoing.length}):`);
    for (const e of res.outgoing) lines.push(`  -> [${e.relation}${e.line ? ` L${e.line}` : ''}${e.event ? ` via ${e.event}` : ''}] ${e.node.qualifiedName}  (${e.node.location})${e.node.signature ? ` :: ${e.node.signature}` : ''}`);
    if ((res.totalOutgoing || 0) > res.outgoing.length) lines.push(`  ... (+${res.totalOutgoing - res.outgoing.length} more)`);
  }
  if (res.unresolved.length) {
    lines.push(`Unresolved here (${res.unresolved.length}):`);
    for (const u of res.unresolved.slice(0, 20)) lines.push(`  ? L${u.line} ${u.relation} ${u.receiver ? u.receiver + '.' : ''}${u.name} [${u.status}]`);
  }
  return lines.join('\n');
}
function formatOutline(res, showSigs) {
  if (res.status !== 'ok') {
    if (res.status === 'not_found') return `NOT_FOUND  ${res.query}`;
    return [`AMBIGUOUS  ${res.query}:`, ...res.matches.map(m => `  ${m.file}`)].join('\n');
  }
  const lines = [`${res.file} (${res.lineCount} lines, ${res.symbols.length} symbols)`];
  for (const s of res.symbols) {
    const indent = '  '.repeat(s.depth);
    const span = s.endLine > s.line ? `L${s.line}-${s.endLine}` : `L${s.line}`;
    const attrs = s.attributes?.length ? ` @${s.attributes.join(' @')}` : '';
    lines.push(`${indent}${span.padEnd(10)} ${s.kind.padEnd(10)} ${showSigs ? (s.signature || s.label) : s.label}${attrs}`);
  }
  return lines.join('\n');
}
function formatAffected(res) {
  if (res.status !== 'ok') {
    if (res.status === 'not_found') return `NOT_FOUND  ${res.query}`;
    return [`AMBIGUOUS  ${res.query}:`, ...res.matches.map(m => `  ${m.kind.padEnd(10)} ${m.location}  ${m.qualifiedName}  (${m.id})`)].join('\n');
  }
  const lines = [`Target: ${res.target.qualifiedName} (${res.target.location}) — ${res.impacted.length} impacted edge(s) within depth ${res.depth}`];
  for (const item of res.impacted) {
    const pad = '  '.repeat(item.hop);
    lines.push(`${pad}<- [${item.relation}${item.line ? ` L${item.line}` : ''}] ${item.node.qualifiedName} (${item.node.location}) via ${item.via}`);
  }
  return lines.join('\n');
}
function formatSubclasses(res) {
  const lines = [`Subclasses of ${res.base} (${res.count}):`];
  for (const s of res.subclasses) {
    const m = res.method ? (s.method ? ` | ${res.method}: ${s.method.location}` : ` | ${res.method}: (none)`) : '';
    lines.push(`  ${s.qualifiedName.padEnd(34)} ${s.location}${m}`);
  }
  return lines.join('\n');
}
function formatReportMarkdown(r) {
  const s = r.summary;
  const lines = [
    '# Versify Architecture Report',
    '',
    `- **Project files:** ${s.projectFiles} (${s.projectSymbols} symbols) | **External digest files:** ${s.externalFiles} (${s.totalSymbols - s.projectSymbols} symbols)`,
    `- **Edges:** ${s.edges} | **Unresolved:** ${s.unresolved} | **Parser diagnostics:** ${s.diagnostics} | **Notes/Debt:** ${s.notes}`,
    ''
  ];
  lines.push(`## Devices (${r.devices.length})`);
  if (!r.devices.length) lines.push('_None_');
  for (const d of r.devices) lines.push(`- \`${d.name}\` (${d.location})${d.onBegin ? ` — \`OnBegin\` at ${d.onBegin}` : ''}`);
  lines.push('', `## Scene Graph Components (${r.components.length})`);
  if (!r.components.length) lines.push('_None_');
  for (const c of r.components) lines.push(`- \`${c.name}\` (${c.location})${c.onBeginSimulation ? ` — \`OnBeginSimulation\` at ${c.onBeginSimulation}` : ''}`);
  if (r.entities?.length) {
    lines.push('', `## Scene Graph Entities / Prefabs (${r.entities.length})`);
    for (const e of r.entities) lines.push(`- \`${e.name}\` (${e.location})`);
  }
  lines.push('', `## Top Hub Symbols (${r.hubs.length})`);
  for (const h of r.hubs) lines.push(`- \`${h.qualifiedName}\` (${h.kind}, ${h.location}) — degree ${h.degree}`);
  lines.push('', `## Subsystems (${r.subsystems.length})`);
  for (const sub of r.subsystems) lines.push(`- **${sub.label}**: ${sub.files.join(', ')}`);
  lines.push('', `## Import Cycles (${r.cycles.length})`);
  if (!r.cycles.length) lines.push('_No project import cycles detected._');
  for (const cyc of r.cycles) lines.push(`- ${cyc.join(' -> ')}`);
  if (r.unresolvedHotspots.length) {
    lines.push('', '## Top Unresolved Hotspots');
    for (const u of r.unresolvedHotspots) lines.push(`- ${u.count}x \`${u.key}\``);
  }
  if (r.notes.length) {
    lines.push('', `## Rationale & Shortcut Notes (${r.notes.length})`);
    for (const n of r.notes.slice(0, 30)) lines.push(`- [${n.tag}] ${n.location}: ${n.text}`);
  }
  return lines.join('\n');
}
function emit(value, json) {
  if (json) { console.log(JSON.stringify(value, null, 2)); return; }
  if (typeof value === 'string') { console.log(value); return; }
  if (Array.isArray(value)) {
    if (!value.length) console.log('No matches.');
    for (const item of value) {
      const node = item.node || item;
      console.log(node.sourceLocation ? `${node.kind.padEnd(14)} ${node.qualifiedName || node.label}  ${shortLocation(node)}${node.signature ? `  | ${node.signature.replace(/\s+/g, ' ').trim()}` : ''}\n  ${node.id}${item.edge ? `  [${item.edge.relation}, ${item.edge.confidence}${item.edge.line ? `, L${item.edge.line}` : ''}]` : ''}` : JSON.stringify(item));
    }
  } else console.log(JSON.stringify(value, null, 2));
}
export async function main(argv = process.argv.slice(2)) {
  const { positional: args, options: o } = parseArgs(argv), command = args.shift() || 'help';
  if (o.version) { console.log(VERSION); return; }
  if (['help', '-h'].includes(command) || o.help) { console.log(HELP); return; }
  const need = n => { if (args.length < n) throw new Error(`${command} requires ${n} argument(s). Run help.`); };
  const relations = o.relations?.split(',').filter(Boolean);
  let result;
  let release;
  const target = command === 'build' ? o.out || graphPath(args[0]) : command === 'auto-update' ? graphPath(args[0]) : ['update', 'label'].includes(command) ? args[0] : null;
  if (target) release = acquireLock(target);
  try {
  switch (command) {
    case 'build': {
      const root = path.resolve(args[0] || '.');
      result = save(o.out || graphPath(root), buildIndex(root, { vproject: o.vproject, digests: o.digest, packagePath: o['package-path'] }), o.strict); break;
    }
    case 'def': {
      need(2);
      const defs = definitions(load(args[0]), args.slice(1), { exact: o.exact, projectOnly: o['project-only'], members: o.members });
      if (defs.every(d => d.status === 'not_found')) process.exitCode = EXIT_NOT_FOUND;
      else if (defs.some(d => d.status === 'ambiguous')) process.exitCode = EXIT_AMBIGUOUS;
      result = o.json ? defs : formatDefs(defs); break;
    }
    case 'explain': {
      need(2);
      const exp = explainSymbol(load(args[0]), args[1], { relations, projectOnly: o['project-only'] });
      if (exp.status === 'not_found') process.exitCode = EXIT_NOT_FOUND;
      else if (exp.status === 'ambiguous') process.exitCode = EXIT_AMBIGUOUS;
      result = o.json ? exp : formatExplain(exp); break;
    }
    case 'outline': {
      need(2);
      const out = fileOutline(load(args[0]), args[1]);
      if (out.status === 'not_found') process.exitCode = EXIT_NOT_FOUND;
      else if (out.status === 'ambiguous') process.exitCode = EXIT_AMBIGUOUS;
      result = o.json ? out : formatOutline(out, !!o.signatures); break;
    }
    case 'affected': {
      need(2);
      const depth = parsePosInt(o.depth, 'depth', 3);
      const aff = affectedOf(load(args[0]), args[1], { depth, relations, projectOnly: o['project-only'] });
      if (aff.status === 'not_found') process.exitCode = EXIT_NOT_FOUND;
      else if (aff.status === 'ambiguous') process.exitCode = EXIT_AMBIGUOUS;
      result = o.json ? aff : formatAffected(aff); break;
    }
    case 'subclasses': {
      need(2);
      const sub = subclassesOf(load(args[0]), args[1], { projectOnly: o['project-only'], method: o.method || null });
      result = o.json ? sub : formatSubclasses(sub); break;
    }
    case 'importers': {
      need(2);
      const imp = importersOf(load(args[0]), args[1]);
      result = o.json ? imp : (imp.count ? imp.importers.map(x => `${x.shortFile}:${x.line}  using { ${x.importPath} }`).join('\n') : 'No importers found.'); break;
    }
    case 'cycles': {
      need(1);
      const cyc = importCycles(load(args[0]), { projectOnly: !o.all });
      result = o.json ? cyc : (cyc.count ? cyc.cycles.map((c, i) => `${i + 1}. ${c.join(' -> ')}`).join('\n') : 'No import cycles found.'); break;
    }
    case 'report': {
      need(1);
      const rep = architectureReport(load(args[0]), { topN: parsePosInt(o.top, 'top', 10) });
      const md = formatReportMarkdown(rep);
      if (o.out) {
        fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true });
        fs.writeFileSync(o.out, md + '\n', 'utf8');
        result = o.json ? { reportPath: path.resolve(o.out), ...rep.summary } : `Report written to ${path.resolve(o.out)}`;
      } else result = o.json ? rep : md;
      break;
    }
    case 'debt': {
      need(1);
      const notes = listNotes(load(args[0]), { tag: o.tag || null, projectOnly: !o.all });
      result = o.json ? notes : (notes.count ? notes.notes.map(n => `[${n.tag}] ${n.location}  ${n.text}`).join('\n') : 'No shortcut/rationale notes found.'); break;
    }
    case 'query': {
      need(2); const results = findSymbol(load(args[0]), args[1], { exact: o.exact, kind: o.kind, file: o.file, external: !o['project-only'] });
      if (o.limit !== undefined && (!Number.isInteger(Number(o.limit)) || Number(o.limit) < 1)) throw new Error('--limit must be a positive integer');
      result = o.limit ? results.slice(0, Number(o.limit)) : results; break;
    }
    case 'callers': {
      need(2);
      if (o.depth !== undefined) {
        const depth = parsePosInt(o.depth, 'depth', 1);
        const aff = affectedOf(load(args[0]), args[1], { depth, relations: relations || ['calls', 'subscribes'], projectOnly: o['project-only'] });
        if (aff.status === 'not_found') process.exitCode = EXIT_NOT_FOUND;
        else if (aff.status === 'ambiguous') process.exitCode = EXIT_AMBIGUOUS;
        result = o.json ? aff : formatAffected(aff);
      } else {
        result = neighbors(load(args[0]), args[1], 'in', relations);
      }
      break;
    }
    case 'callees': need(2); result = neighbors(load(args[0]), args[1], 'out', relations); break;
    case 'file': need(2); result = fileSymbols(load(args[0]), args[1]); break;
    case 'path': need(3); result = shortestPath(load(args[0]), args[1], args[2], { directed: o.directed, relations }); break;
    case 'update': need(2); result = save(args[0], refresh(load(args[0]), args.slice(1)), o.strict); break;
    case 'auto-update': {
      const file = graphPath(args[0]);
      result = save(file, refresh(load(file)), o.strict); break;
    }
    case 'status': need(1); result = status(load(args[0])); break;
    case 'diagnostics': {
      need(1); const graph = load(args[0]); result = { parser: graph.diagnostics, unresolved: graph.unresolved }; break;
    }
    case 'diff': need(2); result = graphDiff(load(args[0]), load(args[1])); break;
    case 'export': {
      need(1); result = exportContext(load(args[0]), { projectOnly: o['project-only'] });
      if (o.out) { if (path.resolve(o.out) === path.resolve(args[0])) throw new Error('Export must not overwrite the source index'); writeJSON(o.out, result); result = { exported: path.resolve(o.out), symbols: result.nodes.length }; } break;
    }
    case 'label': need(2); result = save(args[0], labelNodes(load(args[0]), readJSON(args[1])), false); break;
    case 'watch': {
      const file = graphPath(args[0]), interval = Number(o.interval || 2000);
      if (!Number.isInteger(interval) || interval < 250) throw new Error('--interval must be an integer of at least 250 milliseconds');
      // Foreground only. Callers decide whether and how to run a background process.
      let graph = load(file); emit({ watching: file, interval }, o.json);
      const timer = setInterval(() => {
        try {
          if (!status(graph).fresh) {
            const unlock = acquireLock(file);
            try { graph = refresh(load(file)); emit(save(file, graph, o.strict), o.json); }
            finally { unlock(); }
          }
        }
        catch (error) { console.error(`Versify: ${error.message}`); clearInterval(timer); process.exitCode = 1; }
      }, interval);
      for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { clearInterval(timer); });
      return;
    }
    default: throw new Error(`Unknown command: ${command}. Run help.`);
  }
  emit(result, o.json);
  } finally { release?.(); }
}
if (isMain(import.meta.url)) {
  main().catch(error => { console.error(`Versify: ${error.message}`); process.exitCode = 1; });
}
