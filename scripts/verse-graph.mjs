import fs from 'node:fs';
import path from 'node:path';
import { parseVerse, hash } from './verse-parser.mjs';

export const VERSION = '1.1.0';
const posix = p => p.replaceAll('\\', '/');
const normalized = p => posix(path.resolve(p));
const ignored = new Set(['node_modules', 'versify-out', '__ExternalActors__', '__ExternalObjects__', 'Saved', 'Intermediate', 'Binaries']);
const callable = n => ['function', 'method', 'extension', 'class', 'struct', 'interface', 'type_alias'].includes(n.kind);
const container = n => ['class', 'struct', 'interface', 'module', 'file', 'type_alias'].includes(n.kind);
export function shortFile(file) {
  if (!file) return '';
  const p = posix(file);
  if (path.isAbsolute(file) || /^[A-Za-z]:\//.test(p)) return p.split('/').at(-1);
  return p;
}
export function shortLocation(node) {
  if (!node?.sourceFile) return '';
  return `${shortFile(node.sourceFile)}:${node.line || 1}`;
}
export function readJSON(file) { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); }
export function writeJSON(file, value) {
  if (!file.toLowerCase().endsWith('.json')) throw new Error('Graph output must end in .json');
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
  try { fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' }); fs.renameSync(temporary, file); }
  finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
}
export function acquireLock(file) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const lock = `${file}.lock`;
  let fd;
  try { fd = fs.openSync(lock, 'wx'); }
  catch (error) { if (error.code === 'EEXIST') throw new Error(`Index is locked: ${lock}. If an earlier process crashed, verify that its PID is no longer running before removing the lock.`); throw error; }
  fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, started: new Date().toISOString() }));
  return () => { fs.closeSync(fd); fs.unlinkSync(lock); };
}
export function walk(root) {
  const out = [];
  function visit(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.isSymbolicLink()) continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (!entry.name.startsWith('.') && !ignored.has(entry.name)) visit(file); }
      else if (entry.isFile() && entry.name.toLowerCase().endsWith('.verse')) out.push(normalized(file));
    }
  }
  if (fs.statSync(root).isFile()) { if (!root.toLowerCase().endsWith('.verse')) throw new Error(`Expected a .verse file: ${root}`); out.push(normalized(root)); }
  else visit(root);
  return out;
}
export function configuration(root, options = {}) {
  root = normalized(root);
  if (!fs.statSync(root).isDirectory()) throw new Error('Project root must be a directory');
  const packages = [{ root, versePath: options.packagePath || '', external: false }];
  const vproject = options.vproject ? normalized(options.vproject) : null;
  if (vproject) {
    const manifest = readJSON(vproject);
    if (!Array.isArray(manifest.packages)) throw new Error('Unsupported .vproject: expected packages array');
    for (const item of manifest.packages) {
      const d = item.desc;
      if (!d?.dirPath) continue;
      const dir = normalized(path.resolve(path.dirname(vproject), d.dirPath));
      if (!fs.existsSync(dir)) throw new Error(`Manifest package is missing: ${dir}`);
      const p = { root: dir, versePath: d.settings?.versePath || '', external: !!item.readOnly || d.settings?.role === 'External' };
      if (dir.toLowerCase() === root.toLowerCase()) Object.assign(packages[0], p, { external: false });
      else packages.push(p);
    }
  }
  for (const digest of options.digests || []) {
    const dir = normalized(digest);
    if (!fs.existsSync(dir)) throw new Error(`Digest root is missing: ${dir}`);
    if (!packages.some(p => p.root.toLowerCase() === dir.toLowerCase())) packages.push({ root: dir, versePath: '', external: true });
  }
  return { root, packages, vproject, manifestHash: vproject ? hash(fs.readFileSync(vproject)) : null, digests: (options.digests || []).map(normalized), packagePath: options.packagePath || '' };
}
function inventory(config) {
  const result = new Map();
  for (const pkg of config.packages) {
    if (!fs.existsSync(pkg.root)) throw new Error(`Indexed root no longer exists: ${pkg.root}. Rebuild with current paths.`);
    const dir = fs.statSync(pkg.root).isDirectory() ? pkg.root : path.dirname(pkg.root);
    for (const full of walk(pkg.root)) {
      if (result.has(full.toLowerCase())) continue;
      const rel = posix(path.relative(config.root, full));
      const sourceFile = rel.startsWith('../') ? full : rel;
      const folder = posix(path.relative(dir, path.dirname(full)));
      let modulePath = [pkg.versePath, folder].filter(Boolean).join('/');
      // Standalone digest roots expose package paths in their generated header comments.
      if (!pkg.versePath && pkg.external) {
        const text = fs.readFileSync(full, 'utf8');
        const firstPath = text.match(/^\s*# Verse path:\s*(\/[^\r\n]+)/m)?.[1];
        const firstModule = text.match(/^(?:\([^\n]+:\))?([A-Za-z_]\w*)(?:<[^\n>]*>)*\s*:=\s*module/m)?.[1];
        if (firstPath) modulePath = firstModule && firstPath.endsWith('/' + firstModule) ? firstPath.slice(0, firstPath.lastIndexOf('/')) : firstPath;
      }
      result.set(full.toLowerCase(), { full, sourceFile, modulePath, packagePath: pkg.versePath, external: pkg.external });
    }
  }
  return [...result.values()].sort((a, b) => a.sourceFile.localeCompare(b.sourceFile));
}
export function buildIndex(root, options = {}) {
  const config = configuration(root, options);
  return refresh({ schemaVersion: 1, version: VERSION, config, files: [], nodes: [], edges: [] }, null, true);
}
export function refresh(old, selected = null, full = false) {
  if (old.schemaVersion !== 1) throw new Error('Unsupported graph schema; rebuild the index');
  if (old.version !== VERSION) full = true;
  const config = old.config.vproject ? configuration(old.config.root, old.config) : old.config;
  if (config.manifestHash !== old.config.manifestHash) full = true;
  const current = inventory(config), previous = new Map(old.files.map(f => [f.full.toLowerCase(), f]));
  const targets = !full && selected ? new Set(selected.map(p => normalized(path.resolve(old.config.root, p)).toLowerCase())) : null;
  if (targets) for (const file of targets) if (!previous.has(file) && !current.some(f => f.full.toLowerCase() === file)) throw new Error(`File is outside the configured roots, excluded, or not .verse: ${file}`);
  let extracted = 0, reused = 0, removed = 0;
  const files = [];
  for (const info of current) {
    const prior = previous.get(info.full.toLowerCase());
    const bytes = fs.readFileSync(info.full), digest = hash(bytes);
    if (!full && prior && (prior.hash === digest || targets && !targets.has(info.full.toLowerCase()))) { files.push(prior); reused++; continue; }
    if (targets && !targets.has(info.full.toLowerCase()) && !prior) continue;
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    files.push({ ...info, hash: digest, result: parseVerse(text, info.sourceFile, info) }); extracted++;
  }
  for (const prior of old.files) if (!current.some(f => f.full.toLowerCase() === prior.full.toLowerCase())) {
    if (targets && !targets.has(prior.full.toLowerCase())) files.push(prior); else removed++;
  }
  const graph = resolveGraph(files, config);
  const labels = new Map((old.nodes || []).filter(n => n.semanticLabels).map(n => [n.id, n.semanticLabels]));
  for (const node of graph.nodes) if (labels.has(node.id)) node.semanticLabels = labels.get(node.id);
  graph.metadata.refresh = { extracted, reused, removed };
  return graph;
}

export function resolveGraph(files, config = {}) {
  const nodes = files.flatMap(f => f.result.nodes).map(n => ({ ...n }));
  const references = files.flatMap(f => f.result.references);
  const imports = files.flatMap(f => f.result.imports);
  const bindings = files.flatMap(f => f.result.bindings);
  const notes = files.flatMap(f => f.result.notes || []);
  const diagnostics = files.flatMap(f => f.result.diagnostics);
  const byId = new Map(nodes.map(n => [n.id, n])), byName = new Map(), children = new Map(), byOwnerBindings = new Map(), importsByOwner = new Map();
  for (const n of nodes) {
    if (!byName.has(n.label)) byName.set(n.label, []); byName.get(n.label).push(n);
    if (n.parent) { if (!children.has(n.parent)) children.set(n.parent, []); children.get(n.parent).push(n); }
  }
  for (const b of bindings) { if (!byOwnerBindings.has(b.owner)) byOwnerBindings.set(b.owner, []); byOwnerBindings.get(b.owner).push(b); }
  for (const imp of imports) { if (!importsByOwner.has(imp.source)) importsByOwner.set(imp.source, []); importsByOwner.get(imp.source).push(imp); }
  const edges = [], unresolved = [], seenEdges = new Set();
  function edge(source, target, relation, confidence, extra = {}) {
    const e = { source, target, relation, confidence, ...extra };
    const key = JSON.stringify(e); if (!seenEdges.has(key)) { seenEdges.add(key); edges.push(e); }
  }
  function ancestors(node) { const out = []; while (node) { out.push(node); node = byId.get(node.parent); } return out; }
  function ownerModulePath(n) {
    if (n.kind !== 'module') return n.modulePath || '';
    if (n.qualifier) return n.qualifier;
    const mp = n.modulePath || '';
    const idx = mp.lastIndexOf('/');
    return idx > 0 ? mp.slice(0, idx) : '';
  }
  function visibleImports(context) { return ancestors(context).flatMap(n => importsByOwner.get(n.id) || []).map(i => i.path.startsWith('/') ? i.path : `${i.modulePath}/${i.path}`.replace(/\/+/g, '/')); }
  function lookup(name, context, kinds = null) {
    // Explicit (/domain/Module:)Name and Module.Name qualifiers are retained.
    const explicit = name.match(/^\(([^)]+):\)(.+)$/);
    const clean = explicit ? explicit[2] : name;
    const pieces = clean.split('.'), label = pieces.at(-1);
    let candidates = (byName.get(label) || []).filter(n => n.kind !== 'file' && (!kinds || kinds(n)));
    if (explicit) return candidates.filter(n => n.modulePath === explicit[1] || ownerModulePath(n) === explicit[1] || `${n.modulePath}/${byId.get(n.parent)?.label}` === explicit[1]);
    if (pieces.length > 1) candidates = candidates.filter(n => n.qualifiedName?.endsWith(clean) || n.modulePath?.endsWith('/' + pieces.slice(0, -1).join('/')) || ownerModulePath(n).endsWith('/' + pieces.slice(0, -1).join('/')));
    for (const scope of ancestors(context)) {
      const local = candidates.filter(n => n.parent === scope.id);
      if (local.length) return local;
    }
    const sameModule = candidates.filter(n => (n.modulePath === context.modulePath || ownerModulePath(n) === context.modulePath) && ['module', 'file'].includes(byId.get(n.parent)?.kind));
    if (sameModule.length) return sameModule;
    const paths = visibleImports(context);
    return candidates.filter(n => ['module', 'file'].includes(byId.get(n.parent)?.kind) && (paths.includes(n.modulePath) || paths.includes(ownerModulePath(n)) || n.modulePath === '/Verse.org/Verse'));
  }
  function unwrapTypeAliases(types, visited = new Set()) {
    const out = [];
    for (const t of types) {
      if (visited.has(t.id)) continue; visited.add(t.id);
      if (t.kind === 'type_alias' && t.type) {
        const resolved = lookup(typeName(t.type), t, container);
        if (resolved.length) { out.push(...unwrapTypeAliases(resolved, visited)); continue; }
      }
      out.push(t);
    }
    return out;
  }
  function typeName(text) {
    if (!text) return '';
    let type = text.replace(/^\?/, '');
    if (type.startsWith('[]') || type.startsWith('[')) return type;
    const explicit = type.match(/^\([^)]*:\)[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*/);
    if (explicit) return explicit[0];
    return type.match(/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*/)?.[0] || '';
  }
  const baseCache = new Map();
  function bases(n) {
    if (!baseCache.has(n.id)) baseCache.set(n.id, (n.bases || []).flatMap(b => lookup(typeName(b), n, container)));
    return baseCache.get(n.id);
  }
  function members(types, name, visited = new Set()) {
    const result = [];
    for (const type of unwrapTypeAliases(types)) {
      if (visited.has(type.id)) continue; visited.add(type.id);
      const own = (children.get(type.id) || []).filter(n => n.label === name);
      if (own.length) result.push(...own);
      else if (type.kind === 'module') {
        const sub = (byName.get(name) || []).filter(n => n.kind !== 'file' && (ownerModulePath(n) === type.modulePath || (n.kind !== 'module' && n.modulePath === type.modulePath && ['module', 'file'].includes(byId.get(n.parent)?.kind))));
        if (sub.length) result.push(...sub);
      } else result.push(...members(bases(type), name, visited));
    }
    return result;
  }
  function classOf(n) { return ancestors(n).find(p => ['class', 'interface', 'struct'].includes(p.kind)); }
  function variable(name, context, offset) {
    const locals = (byOwnerBindings.get(context.id) || []).filter(b => b.name === name && b.start <= offset && offset < b.end);
    if (locals.length) return locals.sort((a, b) => b.start - a.start)[0];
    const parameter = [...(context.parameters || []), context.receiver].filter(Boolean).find(p => p.name === name);
    if (parameter) return parameter;
    const cls = classOf(context);
    const field = cls ? members([cls], name).filter(n => n.kind === 'field') : [];
    if (field.length === 1) return field[0];
    return lookup(name, context, n => ['variable', 'constant', 'field'].includes(n.kind))[0];
  }
  function splitChain(expr) {
    const result = []; let depth = 0, s = 0;
    for (let i = 0; i < expr.length; i++) {
      if ('([{'.includes(expr[i])) depth++;
      else if (')]}'.includes(expr[i])) depth--;
      else if (expr[i] === '.' && !depth) { result.push(expr.slice(s, i)); s = i + 1; }
    }
    result.push(expr.slice(s)); return result;
  }
  function splitCallArgs(segment) {
    const openIdx = segment.search(/[(\[]/);
    if (openIdx < 0) return [];
    const open = segment[openIdx], close = open === '(' ? ')' : ']';
    const closeIdx = segment.lastIndexOf(close);
    if (closeIdx <= openIdx + 1) return [];
    const inner = segment.slice(openIdx + 1, closeIdx);
    const out = []; let depth = 0, s = 0;
    for (let i = 0; i < inner.length; i++) {
      if ('([{'.includes(inner[i])) depth++;
      else if (')]}'.includes(inner[i])) depth--;
      else if (inner[i] === ',' && !depth) { out.push(inner.slice(s, i).trim()); s = i + 1; }
    }
    if (s < inner.length) out.push(inner.slice(s).trim());
    return out;
  }
  function resolveReturnType(fn, segment, context, unwrapIterable = false) {
    let rt = fn.returnType || '';
    if (!rt) return [];
    if (unwrapIterable) {
      const gen = rt.match(/^generator\((.+)\)$/);
      if (gen) rt = gen[1];
      else if (rt.startsWith('[]')) rt = rt.slice(2);
    }
    const baseRt = typeName(rt);
    const paramIdx = (fn.parameters || []).findIndex(p => p.name === baseRt);
    if (paramIdx >= 0) {
      const args = splitCallArgs(segment);
      if (args[paramIdx]) return lookup(typeName(args[paramIdx]), context, container);
    }
    return lookup(baseRt, fn, container);
  }
  function receiverTypes(expr, context, offset, depth = 0, unwrapIterable = false) {
    if (!expr || depth > 8) return [];
    const chain = splitChain(expr); let types = [];
    for (let j = 0; j < chain.length; j++) {
      const segment = chain[j], name = segment.match(/^[A-Za-z_]\w*/)?.[0]; if (!name) return [];
      const invoked = /[([{]/.test(segment), indexed = segment.includes('[');
      const isLast = j === chain.length - 1;
      if (j === 0) {
        if (name === 'Self') { const cls = classOf(context); types = cls ? [cls] : []; continue; }
        const local = variable(name, context, offset);
        if (local) {
          let type = local.type;
          if (local.iteration && local.iterable) {
            const iterable = variable(local.iterable, context, Math.max(0, local.start - 1));
            type = iterable?.type;
            if (!type) {
              const iterTypes = receiverTypes(local.iterable, context, Math.max(0, local.start - 1), depth + 1, true);
              if (iterTypes.length) { types = iterTypes; continue; }
              const factory = local.iterable.match(/^([A-Za-z_]\w*)\(/)?.[1];
              const defs = factory ? lookup(factory, context, callable) : [];
              if (defs.length === 1) type = defs[0].returnType;
            }
          }
          if (local.iteration || indexed) {
            const gen = type?.match(/^generator\((.+)\)$/);
            if (gen) type = gen[1];
            else type = type?.startsWith('[]') ? type.slice(2) : type?.replace(/^\[[^\]]*\]/, '');
          }
          if (type) types = lookup(typeName(type), context, container);
          else if (local.init && local.init.text !== expr) types = receiverTypes(local.init.text, context, offset, depth + 1, isLast && unwrapIterable);
          else types = [];
        } else {
          let matches = lookup(name, context, invoked ? callable : container);
          if (!matches.length && invoked && classOf(context)) matches = members([classOf(context)], name).filter(callable);
          types = matches.flatMap(n => container(n) ? [n] : resolveReturnType(n, segment, context, isLast && unwrapIterable));
        }
      } else {
        const direct = members(types, name);
        let nextTypes = direct.flatMap(n => container(n) ? [n] : invoked ? resolveReturnType(n, segment, context, isLast && unwrapIterable) : lookup(typeName(n.type), n, container));
        if (!nextTypes.length && invoked) {
          const unwrapped = unwrapTypeAliases(types);
          const typeAndBases = new Set();
          const collectNames = ts => { for (const t of ts) { if (typeAndBases.has(t.label)) continue; typeAndBases.add(t.label); collectNames(bases(t)); } };
          collectNames(unwrapped);
          const ext = lookup(name, context, n => n.kind === 'extension').filter(n => typeAndBases.has(typeName(n.receiver?.type)));
          nextTypes = ext.flatMap(n => resolveReturnType(n, segment, context, isLast && unwrapIterable));
        }
        types = nextTypes;
      }
    }
    return [...new Map(types.map(t => [t.id, t])).values()];
  }
  function select(candidates, ref) {
    if (ref.arity === undefined || ref.relation !== 'calls') return candidates;
    return candidates.filter(n => {
      if (['class', 'struct', 'interface'].includes(n.kind)) return true;
      const ps = n.parameters || [], required = ps.filter(p => !p.optional).length;
      return ref.arity >= required && ref.arity <= ps.length;
    });
  }
  for (const n of nodes) if (n.parent) {
    edge(n.parent, n.id, 'contains', 'EXTRACTED');
    if (n.kind === 'method') edge(n.parent, n.id, 'method', 'EXTRACTED');
  }
  for (const imp of imports) {
    const context = byId.get(imp.source), modulePath = imp.path.startsWith('/') ? imp.path : `${imp.modulePath}/${imp.path}`.replace(/\/+/g, '/');
    const id = `module::${modulePath}`;
    if (!byId.has(id)) {
      const node = { id, label: imp.path, kind: 'module_reference', modulePath, external: true };
      nodes.push(node); byId.set(id, node);
      for (const n of nodes.filter(n => n.kind === 'module' && n.modulePath === modulePath)) edge(id, n.id, 'resolves_to', 'INFERRED');
      for (const n of nodes.filter(n => n.kind === 'file' && n.modulePath === modulePath)) edge(id, n.id, 'resolves_to', 'INFERRED');
    }
    edge(context.id, id, 'imports', 'EXTRACTED', { line: imp.line });
  }
  for (const ref of references) {
    const context = byId.get(ref.source);
    let candidates = [];
    if (ref.relation === 'inherits') candidates = lookup(typeName(ref.name), context, container);
    else if (ref.receiver) {
      const types = receiverTypes(ref.receiver, context, ref.offset);
      const allMembers = members(types, ref.name);
      // Skip array/map indexing on a member field (e.g. Wallet.Claimed[Index]).
      if (ref.style === '[' && allMembers.some(n => n.kind === 'field' && /^[?]?\[/.test(n.type || ''))) continue;
      candidates = allMembers.filter(callable);
      if (!candidates.length) {
        const typeNames = new Set();
        const collectNames = ts => { for (const t of unwrapTypeAliases(ts)) { if (typeNames.has(t.label)) continue; typeNames.add(t.label); collectNames(bases(t)); } };
        collectNames(types);
        const extended = lookup(ref.name, context, n => n.kind === 'extension');
        candidates = extended.filter(n => typeNames.has(typeName(n.receiver?.type)));
      }
    } else {
      const superCall = ref.name.match(/^\(super:\)(.+)$/);
      if (superCall) {
        const cls = classOf(context);
        if (cls) candidates = members(bases(cls), superCall[1]).filter(callable);
      } else {
      const local = variable(ref.name, context, ref.offset);
      // Brackets can be array/map access. Locals and parameters can also shadow functions.
      if (local && ref.style === '[' && /^[?]?\[/.test(local.type || '')) continue;
      if (local) {
        unresolved.push({ ...ref, status: 'dynamic', candidates: [], reason: 'Local value shadows this name; it may be an index or indirect call' }); continue;
      }
      const cls = classOf(context);
      if (cls) candidates = members([cls], ref.name).filter(callable);
      if (!candidates.length) candidates = lookup(ref.name, context, callable);
      }
    }
    candidates = [...new Map(select(candidates, ref).map(n => [n.id, n])).values()];
    if (candidates.length === 1) {
      const target = candidates[0];
      if (ref.relation === 'calls' && ref.style === '[' && ['class', 'interface'].includes(target.kind)) edge(ref.source, target.id, 'casts', 'INFERRED', { line: ref.line });
      else edge(ref.source, target.id, ref.relation, 'INFERRED', { line: ref.line, ...(ref.event ? { event: ref.event } : {}) });
    } else unresolved.push({ ...ref, status: candidates.length ? 'ambiguous' : 'unresolved', candidates: candidates.map(n => n.id) });
  }
  nodes.sort((a, b) => a.id.localeCompare(b.id));
  edges.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return { schemaVersion: 1, version: VERSION, config, nodes, edges, unresolved, diagnostics, notes, files, metadata: { files: files.length, nodes: nodes.length, symbols: nodes.filter(n => !['file', 'module_reference'].includes(n.kind)).length, edges: edges.length, unresolved: unresolved.length, diagnostics: diagnostics.length, notes: notes.length, parser: 'Verse structural parser (not Epic compiler)', generatedAt: new Date().toISOString() } };
}

export function findSymbol(graph, query, { exact = false, kind, file, external = true } = {}) {
  const lower = query.toLowerCase();
  return graph.nodes.filter(n => (external || !n.external) && (!kind || n.kind === kind) && (!file || n.sourceFile?.includes(posix(file))) && (exact ? [n.id, n.label, n.qualifiedName].includes(query) : [n.id, n.label, n.qualifiedName, ...(n.semanticLabels || [])].some(s => s?.toLowerCase().includes(lower))));
}
export function oneSymbol(graph, name) {
  const exactId = graph.nodes.find(n => n.id === name); if (exactId) return exactId;
  const matches = findSymbol(graph, name, { exact: true });
  if (matches.length !== 1) throw new Error(matches.length ? `Ambiguous symbol ${name}; use an ID from query:\n${matches.slice(0, 12).map(n => n.id).join('\n')}` : `Symbol not found: ${name}`);
  return matches[0];
}
export function neighbors(graph, name, direction, relations = ['calls']) {
  const symbol = oneSymbol(graph, name), ids = new Map(graph.nodes.map(n => [n.id, n]));
  return graph.edges.filter(e => relations.includes(e.relation) && e[direction === 'in' ? 'target' : 'source'] === symbol.id).map(e => ({ node: ids.get(e[direction === 'in' ? 'source' : 'target']), edge: e }));
}
export const callersOf = (g, n) => neighbors(g, n, 'in');
export const calleesOf = (g, n) => neighbors(g, n, 'out');
export const fileSymbols = (g, file) => g.nodes.filter(n => n.sourceFile === posix(file) && n.kind !== 'file');

function compactSig(node) {
  if (!node?.signature) return '';
  return node.signature.replace(/\s+/g, ' ').trim();
}
function matchFileQuery(sourceFile, fileFilter) {
  if (!sourceFile || !fileFilter) return false;
  const norm = posix(sourceFile).toLowerCase(), q = posix(fileFilter).toLowerCase();
  const base = norm.split('/').at(-1), stem = base.replace(/\.digest\.verse$|\.verse$/i, '');
  return norm === q || norm.endsWith('/' + q) || base === q || stem === q;
}
export function resolveTarget(graph, rawName, { projectOnly = false, exact = false } = {}) {
  const exactId = graph.nodes.find(n => n.id === rawName);
  if (exactId) return { status: 'ok', node: exactId, matches: [exactId] };
  let fileFilter = null, name = rawName;
  // Support FILE:SYMBOL (only when single ':' and not an explicit Verse (/path:)Name qualifier)
  if (!rawName.startsWith('(') && rawName.indexOf(':') > 0 && rawName.indexOf(':') === rawName.lastIndexOf(':')) {
    const [left, right] = rawName.split(':');
    if (left && right) { fileFilter = left; name = right; }
  }
  const clean = name.endsWith('()') ? name.slice(0, -2) : name;
  const pool = graph.nodes.filter(n => !['file', 'module_reference'].includes(n.kind) && (!projectOnly || !n.external) && (!fileFilter || matchFileQuery(n.sourceFile, fileFilter)));
  let matches = pool.filter(n => n.qualifiedName === clean || n.label === clean);
  if (!matches.length && clean.includes('.')) matches = pool.filter(n => n.qualifiedName?.endsWith('.' + clean));
  if (!matches.length && !exact) {
    const lower = clean.toLowerCase();
    matches = pool.filter(n => n.qualifiedName?.toLowerCase() === lower || n.label?.toLowerCase() === lower);
    if (!matches.length && clean.includes('.')) matches = pool.filter(n => n.qualifiedName?.toLowerCase().endsWith('.' + lower));
  }
  // Prefer project symbols when a bare name collides with external digests and projectOnly wasn't forced off
  if (matches.length > 1 && !fileFilter && !exact) {
    const proj = matches.filter(n => !n.external);
    if (proj.length === 1) matches = proj;
  }
  // Prefer exact qualifiedName match over bare label matches
  if (matches.length > 1) {
    const qExact = matches.filter(n => n.qualifiedName === clean);
    if (qExact.length === 1) matches = qExact;
  }
  if (matches.length === 1) return { status: 'ok', node: matches[0], matches };
  if (matches.length > 1) {
    const sameSymbol = matches.every(m => m.qualifiedName === matches[0].qualifiedName && m.sourceFile === matches[0].sourceFile);
    return { status: sameSymbol ? 'overloads' : 'ambiguous', node: null, matches };
  }
  return { status: 'not_found', node: null, matches: [] };
}
function memberSummary(node) {
  return { id: node.id, kind: node.kind, label: node.label, qualifiedName: node.qualifiedName, line: node.line, endLine: node.endLine, location: shortLocation(node), signature: compactSig(node) };
}
export function definitions(graph, names, { exact = false, projectOnly = false, members = false, memberLimit = 80 } = {}) {
  const childrenByParent = new Map();
  if (members) {
    for (const n of graph.nodes) {
      if (!n.parent) continue;
      if (!childrenByParent.has(n.parent)) childrenByParent.set(n.parent, []);
      childrenByParent.get(n.parent).push(n);
    }
  }
  return names.map(query => {
    const res = resolveTarget(graph, query, { projectOnly, exact });
    const formatNode = n => {
      const entry = { id: n.id, kind: n.kind, label: n.label, qualifiedName: n.qualifiedName, file: n.sourceFile, shortFile: shortFile(n.sourceFile), line: n.line, endLine: n.endLine, location: shortLocation(n), signature: compactSig(n), bases: n.bases || [], external: !!n.external };
      if (members && ['class', 'interface', 'struct', 'module', 'enum'].includes(n.kind)) {
        const kids = (childrenByParent.get(n.id) || []).slice().sort((a, b) => (a.line || 0) - (b.line || 0));
        entry.totalMembers = kids.length;
        entry.members = kids.slice(0, memberLimit).map(memberSummary);
      }
      return entry;
    };
    return { query, status: res.status, matches: res.matches.slice(0, 20).map(formatNode), totalMatches: res.matches.length };
  });
}
export function explainSymbol(graph, name, { relations = ['calls', 'subscribes', 'constructs', 'casts', 'inherits'], projectOnly = false, memberLimit = 60, subclassLimit = 25 } = {}) {
  const res = resolveTarget(graph, name, { projectOnly });
  if (res.status !== 'ok') return { query: name, status: res.status, matches: res.matches.slice(0, 12).map(n => ({ id: n.id, kind: n.kind, qualifiedName: n.qualifiedName, location: shortLocation(n) })) };
  const node = res.node, byId = new Map(graph.nodes.map(n => [n.id, n]));
  const relSet = new Set(relations);
  const incoming = [], outgoing = [], subclasses = [];
  for (const e of graph.edges) {
    if (e.target === node.id && e.relation === 'inherits') {
      const src = byId.get(e.source);
      if (src) subclasses.push({ id: src.id, kind: src.kind, qualifiedName: src.qualifiedName, location: shortLocation(src), external: !!src.external });
    }
    if (!relSet.has(e.relation)) continue;
    if (e.target === node.id) {
      const src = byId.get(e.source);
      if (src) incoming.push({ relation: e.relation, confidence: e.confidence, line: e.line, event: e.event, node: { id: src.id, kind: src.kind, qualifiedName: src.qualifiedName, location: shortLocation(src) } });
    }
    if (e.source === node.id) {
      const tgt = byId.get(e.target);
      if (tgt) outgoing.push({ relation: e.relation, confidence: e.confidence, line: e.line, event: e.event, node: { id: tgt.id, kind: tgt.kind, qualifiedName: tgt.qualifiedName, location: shortLocation(tgt), signature: compactSig(tgt) } });
    }
  }
  // Prefer project subclasses first so massive Epic base classes stay compact and actionable
  subclasses.sort((a, b) => Number(a.external) - Number(b.external) || a.qualifiedName.localeCompare(b.qualifiedName));
  const kids = graph.nodes.filter(n => n.parent === node.id).sort((a, b) => (a.line || 0) - (b.line || 0));
  const unresolvedHere = (graph.unresolved || []).filter(u => u.source === node.id).map(u => ({ relation: u.relation, receiver: u.receiver || '', name: u.name, line: u.line, status: u.status }));
  return {
    query: name,
    status: 'ok',
    symbol: { id: node.id, kind: node.kind, label: node.label, qualifiedName: node.qualifiedName, file: node.sourceFile, shortFile: shortFile(node.sourceFile), line: node.line, endLine: node.endLine, location: shortLocation(node), signature: compactSig(node), bases: node.bases || [], specifiers: node.specifiers || [], attributes: node.attributes || [], external: !!node.external },
    totalSubclasses: subclasses.length,
    subclasses: subclasses.slice(0, subclassLimit),
    totalMembers: kids.length,
    members: kids.slice(0, memberLimit).map(memberSummary),
    totalIncoming: incoming.length,
    incoming: incoming.slice(0, 50),
    totalOutgoing: outgoing.length,
    outgoing: outgoing.slice(0, 50),
    unresolved: unresolvedHere
  };
}
export function fileOutline(graph, fileQuery) {
  const fileNodes = graph.nodes.filter(n => n.kind === 'file');
  let matches = fileNodes.filter(n => n.sourceFile === posix(fileQuery));
  if (!matches.length) matches = fileNodes.filter(n => matchFileQuery(n.sourceFile, fileQuery));
  if (!matches.length) {
    const lower = posix(fileQuery).toLowerCase();
    matches = fileNodes.filter(n => posix(n.sourceFile).toLowerCase().includes(lower));
  }
  if (matches.length !== 1) return { query: fileQuery, status: matches.length ? 'ambiguous' : 'not_found', matches: matches.slice(0, 12).map(n => ({ file: n.sourceFile, shortFile: shortFile(n.sourceFile) })) };
  const f = matches[0], byId = new Map(graph.nodes.map(n => [n.id, n]));
  const depthOf = n => { let d = 0, cur = byId.get(n.parent); while (cur && cur.kind !== 'file') { d++; cur = byId.get(cur.parent); } return d; };
  const syms = graph.nodes.filter(n => n.sourceFile === f.sourceFile && n.kind !== 'file').sort((a, b) => (a.line || 0) - (b.line || 0) || (a.column || 0) - (b.column || 0));
  return {
    query: fileQuery,
    status: 'ok',
    file: f.sourceFile,
    shortFile: shortFile(f.sourceFile),
    lineCount: f.endLine || 0,
    symbols: syms.map(n => ({ id: n.id, kind: n.kind, label: n.label, qualifiedName: n.qualifiedName, line: n.line, endLine: n.endLine, depth: depthOf(n), signature: compactSig(n), attributes: n.attributes || [] }))
  };
}
export function affectedOf(graph, name, { depth = 3, relations = ['calls', 'subscribes', 'constructs', 'inherits'], projectOnly = false } = {}) {
  const res = resolveTarget(graph, name, { projectOnly });
  if (res.status !== 'ok') return { query: name, status: res.status, matches: res.matches.slice(0, 12).map(n => ({ id: n.id, kind: n.kind, qualifiedName: n.qualifiedName, location: shortLocation(n) })) };
  const target = res.node, byId = new Map(graph.nodes.map(n => [n.id, n])), relSet = new Set(relations);
  const incomingByTarget = new Map();
  for (const e of graph.edges) {
    if (!relSet.has(e.relation)) continue;
    if (!incomingByTarget.has(e.target)) incomingByTarget.set(e.target, []);
    incomingByTarget.get(e.target).push(e);
  }
  const visited = new Set([target.id]), queue = [{ id: target.id, hop: 0 }], impacted = [];
  for (let i = 0; i < queue.length; i++) {
    const { id, hop } = queue[i];
    if (hop >= depth) continue;
    for (const e of incomingByTarget.get(id) || []) {
      const src = byId.get(e.source);
      if (!src || (projectOnly && src.external)) continue;
      const via = byId.get(id);
      impacted.push({ hop: hop + 1, relation: e.relation, line: e.line, event: e.event, via: via?.qualifiedName || id, node: { id: src.id, kind: src.kind, qualifiedName: src.qualifiedName, location: shortLocation(src) } });
      if (!visited.has(src.id)) { visited.add(src.id); queue.push({ id: src.id, hop: hop + 1 }); }
    }
  }
  return { query: name, status: 'ok', depth, target: { id: target.id, kind: target.kind, qualifiedName: target.qualifiedName, location: shortLocation(target) }, impacted };
}
export function subclassesOf(graph, baseName, { projectOnly = false, method = null } = {}) {
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  const baseRes = resolveTarget(graph, baseName, { projectOnly: false });
  const seedIds = new Set(baseRes.matches.map(n => n.id));
  // Also match unresolved inherits references by name (for source-only indexes without digests)
  const inheritAdj = new Map();
  for (const e of graph.edges) {
    if (e.relation !== 'inherits') continue;
    if (!inheritAdj.has(e.target)) inheritAdj.set(e.target, []);
    inheritAdj.get(e.target).push(e.source);
  }
  const found = new Set(), queue = [...seedIds];
  for (const n of graph.nodes) {
    if ((n.bases || []).some(b => b === baseName || b.endsWith(':' + baseName) || b.endsWith('.' + baseName))) {
      if (!found.has(n.id)) { found.add(n.id); queue.push(n.id); }
    }
  }
  for (let i = 0; i < queue.length; i++) {
    for (const childId of inheritAdj.get(queue[i]) || []) {
      if (!found.has(childId)) { found.add(childId); queue.push(childId); }
    }
  }
  const childrenByParent = new Map();
  if (method) {
    for (const n of graph.nodes) {
      if (!n.parent) continue;
      if (!childrenByParent.has(n.parent)) childrenByParent.set(n.parent, []);
      childrenByParent.get(n.parent).push(n);
    }
  }
  const items = [...found].map(id => byId.get(id)).filter(n => n && (!projectOnly || !n.external)).sort((a, b) => (a.sourceFile || '').localeCompare(b.sourceFile || '') || (a.line || 0) - (b.line || 0)).map(n => {
    const entry = { id: n.id, kind: n.kind, label: n.label, qualifiedName: n.qualifiedName, file: n.sourceFile, shortFile: shortFile(n.sourceFile), line: n.line, location: shortLocation(n), bases: n.bases || [] };
    if (method) {
      const m = (childrenByParent.get(n.id) || []).find(c => c.label === method);
      entry.method = m ? { id: m.id, label: m.label, line: m.line, location: shortLocation(m), signature: compactSig(m) } : null;
    }
    return entry;
  });
  return { base: baseName, projectOnly, method, count: items.length, subclasses: items };
}
export function importersOf(graph, target) {
  const byId = new Map(graph.nodes.map(n => [n.id, n])), lower = target.toLowerCase();
  const modRefs = new Map(graph.nodes.filter(n => n.kind === 'module_reference').map(n => [n.id, n]));
  const matches = [];
  for (const e of graph.edges) {
    if (e.relation !== 'imports') continue;
    const mod = modRefs.get(e.target), src = byId.get(e.source);
    if (!mod || !src) continue;
    const mp = (mod.modulePath || mod.label || '').toLowerCase();
    if (mp === lower || mp.endsWith('/' + lower) || mp.includes(lower)) {
      matches.push({ sourceFile: src.sourceFile, shortFile: shortFile(src.sourceFile), line: e.line, importPath: mod.modulePath || mod.label, external: !!src.external });
    }
  }
  matches.sort((a, b) => a.shortFile.localeCompare(b.shortFile) || (a.line || 0) - (b.line || 0));
  return { target, count: matches.length, importers: matches };
}
export function importCycles(graph, { projectOnly = true } = {}) {
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  const modTargets = new Map();
  for (const e of graph.edges) {
    if (e.relation !== 'resolves_to') continue;
    if (!modTargets.has(e.source)) modTargets.set(e.source, []);
    const tgt = byId.get(e.target);
    if (tgt && (!projectOnly || !tgt.external)) modTargets.get(e.source).push(tgt.sourceFile || tgt.id);
  }
  const adj = new Map();
  for (const e of graph.edges) {
    if (e.relation !== 'imports') continue;
    const src = byId.get(e.source);
    if (!src || (projectOnly && src.external) || !src.sourceFile) continue;
    const targets = modTargets.get(e.target) || [];
    for (const tf of targets) {
      if (tf === src.sourceFile) continue;
      if (!adj.has(src.sourceFile)) adj.set(src.sourceFile, new Set());
      adj.get(src.sourceFile).add(tf);
    }
  }
  const canonical = cycle => {
    let best = cycle;
    for (let i = 1; i < cycle.length; i++) {
      const rot = [...cycle.slice(i), ...cycle.slice(0, i)];
      if (rot.join('|') < best.join('|')) best = rot;
    }
    return best.join(' -> ');
  };
  const seen = new Set(), cycles = [];
  for (const start of [...adj.keys()].sort()) {
    const stack = [[start, [start]]];
    while (stack.length) {
      const [cur, trail] = stack.pop();
      if (trail.length > 8) continue;
      for (const next of adj.get(cur) || []) {
        if (next === start && trail.length >= 2) {
          const key = canonical(trail);
          if (!seen.has(key)) { seen.add(key); cycles.push([...trail, start]); }
        } else if (!trail.includes(next)) stack.push([next, [...trail, next]]);
      }
    }
  }
  cycles.sort((a, b) => a.length - b.length || a.join('|').localeCompare(b.join('|')));
  return { count: cycles.length, cycles };
}
export function listNotes(graph, { tag = null, projectOnly = true } = {}) {
  const projFiles = new Set((graph.files || []).filter(f => !f.external).map(f => f.sourceFile));
  let items = (graph.notes || []).filter(n => !projectOnly || projFiles.has(n.sourceFile));
  if (tag) { const t = tag.toLowerCase(); items = items.filter(n => n.tag === t); }
  return { count: items.length, notes: items.map(n => ({ ...n, shortFile: shortFile(n.sourceFile), location: `${shortFile(n.sourceFile)}:${n.line}` })) };
}
export function architectureReport(graph, { topN = 10 } = {}) {
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  const projFiles = (graph.files || []).filter(f => !f.external);
  const extFiles = (graph.files || []).filter(f => f.external);
  const projNodes = graph.nodes.filter(n => !n.external && !['file', 'module_reference'].includes(n.kind));
  const degree = new Map();
  const fileAdj = new Map(projFiles.map(f => [f.sourceFile, new Set()]));
  const meaningful = new Set(['calls', 'subscribes', 'constructs', 'casts', 'inherits']);
  for (const e of graph.edges) {
    if (!meaningful.has(e.relation)) continue;
    const s = byId.get(e.source), t = byId.get(e.target);
    if (s && !s.external) degree.set(s.id, (degree.get(s.id) || 0) + 1);
    if (t && !t.external) degree.set(t.id, (degree.get(t.id) || 0) + 1);
    if (s?.sourceFile && t?.sourceFile && !s.external && !t.external && s.sourceFile !== t.sourceFile) {
      fileAdj.get(s.sourceFile)?.add(t.sourceFile);
      fileAdj.get(t.sourceFile)?.add(s.sourceFile);
    }
  }
  const hubs = [...degree.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN).map(([id, deg]) => {
    const n = byId.get(id);
    return { id, kind: n.kind, qualifiedName: n.qualifiedName, location: shortLocation(n), degree: deg };
  });
  // Group project files into connected subsystems (or folder groups when isolated)
  const visited = new Set(), subsystems = [];
  for (const f of projFiles.map(x => x.sourceFile).sort()) {
    if (visited.has(f)) continue;
    const comp = [], q = [f]; visited.add(f);
    for (let i = 0; i < q.length; i++) {
      comp.push(q[i]);
      for (const nb of fileAdj.get(q[i]) || []) if (!visited.has(nb)) { visited.add(nb); q.push(nb); }
    }
    const label = comp.length === 1 ? (comp[0].includes('/') ? comp[0].split('/')[0] : comp[0]) : `${comp[0].split('/')[0]} (${comp.length} linked files)`;
    subsystems.push({ label, files: comp.sort() });
  }
  const devices = subclassesOf(graph, 'creative_device', { projectOnly: true, method: 'OnBegin' }).subclasses;
  const components = subclassesOf(graph, 'component', { projectOnly: true, method: 'OnBeginSimulation' }).subclasses;
  const entities = subclassesOf(graph, 'entity', { projectOnly: true }).subclasses;
  const cycles = importCycles(graph, { projectOnly: true }).cycles;
  const unresCounts = new Map();
  for (const u of graph.unresolved || []) {
    const src = byId.get(u.source);
    if (src?.external) continue;
    const key = `${u.relation}:${u.receiver ? u.receiver + '.' : ''}${u.name} (${u.status})`;
    unresCounts.set(key, (unresCounts.get(key) || 0) + 1);
  }
  const unresolvedHotspots = [...unresCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN).map(([key, count]) => ({ key, count }));
  const notes = listNotes(graph, { projectOnly: true });
  return {
    summary: { projectFiles: projFiles.length, externalFiles: extFiles.length, projectSymbols: projNodes.length, totalSymbols: graph.metadata?.symbols || 0, edges: graph.edges.length, unresolved: (graph.unresolved || []).length, diagnostics: (graph.diagnostics || []).length, notes: notes.count },
    devices: devices.map(d => ({ name: d.qualifiedName, location: d.location, onBegin: d.method?.location || null })),
    components: components.map(c => ({ name: c.qualifiedName, location: c.location, onBeginSimulation: c.method?.location || null })),
    entities: entities.map(e => ({ name: e.qualifiedName, location: e.location })),
    hubs,
    subsystems,
    cycles,
    unresolvedHotspots,
    notes: notes.notes
  };
}
export function shortestPath(graph, from, to, { relations = null, directed = false } = {}) {
  const start = oneSymbol(graph, from).id, target = oneSymbol(graph, to).id;
  const adj = new Map();
  for (const e of graph.edges) {
    if (relations && !relations.includes(e.relation)) continue;
    if (!adj.has(e.source)) adj.set(e.source, []); adj.get(e.source).push([e.target, e]);
    if (!directed) { if (!adj.has(e.target)) adj.set(e.target, []); adj.get(e.target).push([e.source, e]); }
  }
  const queue = [start], visited = new Map([[start, null]]);
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i]; if (here === target) break;
    for (const [next, edge] of adj.get(here) || []) if (!visited.has(next)) { visited.set(next, { from: here, edge }); queue.push(next); }
  }
  if (!visited.has(target)) return null;
  const result = { nodes: [target], edges: [] }; let n = target;
  while (visited.get(n)) { const entry = visited.get(n); result.edges.unshift(entry.edge); result.nodes.unshift(entry.from); n = entry.from; }
  return result;
}
export function graphDiff(before, after) {
  const a = new Map(before.nodes.map(n => [n.id, n])), b = new Map(after.nodes.map(n => [n.id, n]));
  const key = e => JSON.stringify([e.source, e.target, e.relation]);
  const ae = new Map(before.edges.map(e => [key(e), e])), be = new Map(after.edges.map(e => [key(e), e]));
  return { newNodes: after.nodes.filter(n => !a.has(n.id)), removedNodes: before.nodes.filter(n => !b.has(n.id)), changedNodes: after.nodes.filter(n => a.has(n.id) && JSON.stringify(n) !== JSON.stringify(a.get(n.id))), newEdges: [...be].filter(([k]) => !ae.has(k)).map(([, e]) => e), removedEdges: [...ae].filter(([k]) => !be.has(k)).map(([, e]) => e) };
}
export function labelNodes(graph, labels) {
  if (!labels || typeof labels !== 'object' || Array.isArray(labels)) throw new Error('Labels must be an object mapping exact symbol IDs to string arrays');
  const ids = new Map(graph.nodes.map(n => [n.id, n]));
  for (const [id, values] of Object.entries(labels)) if (!ids.has(id) || !Array.isArray(values) || values.some(v => typeof v !== 'string')) throw new Error(`Invalid labels or unknown symbol ID: ${id}`);
  for (const [id, values] of Object.entries(labels)) ids.get(id).semanticLabels = [...new Set(values)];
  return graph;
}
export function status(graph) {
  const config = graph.config.vproject ? configuration(graph.config.root, graph.config) : graph.config;
  const manifestChanged = config.manifestHash !== graph.config.manifestHash;
  const current = inventory(config), indexed = new Map(graph.files.map(f => [f.full.toLowerCase(), f]));
  const added = [], changed = [];
  for (const f of current) {
    const old = indexed.get(f.full.toLowerCase());
    if (!old) added.push(f.sourceFile); else if (hash(fs.readFileSync(f.full)) !== old.hash) changed.push(f.sourceFile);
  }
  const present = new Set(current.map(f => f.full.toLowerCase()));
  const removed = graph.files.filter(f => !present.has(f.full.toLowerCase())).map(f => f.sourceFile);
  return { fresh: !manifestChanged && graph.version === VERSION && !added.length && !changed.length && !removed.length, manifestChanged, added, changed, removed, ...graph.metadata };
}

export function exportContext(graph, { projectOnly = false } = {}) {
  const included = graph.nodes.filter(n => !projectOnly || !n.external);
  const idMap = new Map(included.map((n, i) => [n.id, `symbol-${i + 1}`]));
  const externalFiles = new Map();
  const displayFile = file => {
    if (!file) return undefined;
    if (!path.isAbsolute(file) && !/^[A-Za-z]:\//.test(file)) return file;
    if (!externalFiles.has(file)) externalFiles.set(file, `external-${externalFiles.size + 1}/${file.split('/').at(-1)}`);
    return externalFiles.get(file);
  };
  const nodes = included.map(n => {
    const copy = { ...n, id: idMap.get(n.id), sourceFile: displayFile(n.sourceFile) };
    if (n.parent) copy.parent = idMap.get(n.parent);
    if (n.sourceLocation) copy.sourceLocation = `${copy.sourceFile}:${n.line}`;
    return copy;
  });
  return { format: 'versify-context-1', version: VERSION, note: 'Static navigation snapshot, not compiler validation. Source text, symbols and package paths may contain private information; review before sharing. Physical root paths and cached expressions are omitted.', nodes, edges: graph.edges.filter(e => idMap.has(e.source) && idMap.has(e.target)).map(e => ({ ...e, source: idMap.get(e.source), target: idMap.get(e.target) })), diagnostics: graph.diagnostics.filter(d => !projectOnly || graph.files.some(f => !f.external && f.sourceFile === d.sourceFile)).map(d => ({ ...d, sourceFile: displayFile(d.sourceFile) })), unresolvedCount: graph.unresolved.filter(r => idMap.has(r.source)).length };
}
