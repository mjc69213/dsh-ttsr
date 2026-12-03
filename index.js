/**
 * TTSR — Tool-call-Time Safety Rules for DeepSeek Harness.
 *
 * Port of the omp `ttsr` rule engine: markdown rule files (YAML front-matter +
 * body) are matched against the *arguments* of a tool call before it runs.
 *
 *   - interruptMode: always  -> the call is denied, the rule body is fed back to the model
 *   - interruptMode: never   -> the call runs, the rule body is injected as an advisory notice
 *   - repeatMode: always     -> fires on every matching call
 *   - repeatMode: after-gap  -> fires once, then stays quiet until a call that does not
 *                               match this rule resets it (per agent session)
 *
 * Rules come from the `rules/` directory bundled with this package, plus any `rulesDirs` you
 * configure (those take precedence on id collisions), plus a user override store at
 * `~/.dsh/ttsr/rules.json` that the settings page writes (enable/disable, edit, custom rules).
 * The library is re-read whenever any rule file or the store changes, so an edit applies to the
 * next tool call in every session — no Host restart, no new session needed.
 * Zero runtime dependencies: the front-matter parser and the glob compiler are local,
 * because a profile-installed bundle cannot rely on third-party packages being resolvable.
 *
 * @module dsh-ttsr
 */
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'ttsr'
/** The settings routes need the host web server; cordis waits for it before applying. */
export const inject = ['webServer']

const LOG = '[ttsr]'
/** Rules shipped with this package — the plugin is self-contained, omp need not be installed. */
export const BUNDLED_RULES_DIR = fileURLToPath(new URL('./rules', import.meta.url))
/** omp's own library, kept as a documented opt-in via `rulesDir` / `rulesDirs`. */
export const COMPANION_RULES_DIR = join(homedir(), '.omp', 'agent', 'rules')
/** User overrides written by the settings page: edits of existing rules, custom rules, disables. */
export const USER_STORE_PATH = join(homedir(), '.dsh', 'ttsr', 'rules.json')
/** HTTP route the settings page talks to (see client.js). */
export const RULES_ROUTE = '/api/ttsr/rules'
/** Rule ids are file-name safe and stable across the store and the md library. */
const RULE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
/** Reason / notice bodies are truncated so one rule cannot flood the context. */
const MAX_BODY_CHARS = 4000
/** Digests longer than this are not scanned (a 4 MB file write should not regex-match for seconds). */
const MAX_DIGEST_CHARS = 2_000_000
/** Pending advisory reminders are keyed by callId; this bounds the map if post-execute never runs. */
const MAX_PENDING = 512

/** Rule tool name -> DSH tool names. Unknown DSH tool names simply never match (fail-open). */
export const DEFAULT_TOOL_ALIASES = {
  bash: ['pwsh', 'win_bash', 'terminal', 'shell'],
  todo: ['todo_write'],
}

/** Argument fields that carry a target file path, in precedence order. */
const PATH_KEYS = ['file_path', 'path', 'notebook_path', 'target', 'filename']

/* ------------------------------------------------------------------ parsing */

const LEADING_FLAG = /^\(\?([a-zA-Z]+)\)/

/**
 * Translate one `(?flags)`-prefixed condition pattern into a JS RegExp.
 * omp conditions only put flags at the very start, which JS expresses as trailing flags.
 * `u` / `x` have no JS equivalent for these patterns and are dropped.
 */
function compileCondition(source) {
  let pattern = String(source)
  let flags = ''
  for (;;) {
    const match = LEADING_FLAG.exec(pattern)
    if (!match) break
    for (const char of match[1]) if ('ims'.includes(char) && !flags.includes(char)) flags += char
    pattern = pattern.slice(match[0].length)
  }
  return new RegExp(pattern, flags)
}

function unquoteScalar(value) {
  const text = String(value).trim()
  if (text.length >= 2 && text.startsWith("'") && text.endsWith("'")) return text.slice(1, -1).replace(/''/g, "'")
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    return text
      .slice(1, -1)
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .replace(/\\r/g, '')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\')
  }
  return text
}

/** Split on a separator that is not nested inside quotes, brackets or braces. */
function splitTopLevel(text, separator) {
  const parts = []
  let depth = 0
  let quote = ''
  let current = ''
  for (const char of text) {
    if (quote) {
      current += char
      if (char === quote) quote = ''
      continue
    }
    if (char === "'" || char === '"') {
      quote = char
      current += char
      continue
    }
    if ('([{'.includes(char)) depth += 1
    else if (')]}'.includes(char)) depth -= 1
    if (char === separator && depth <= 0) {
      parts.push(current)
      current = ''
      continue
    }
    current += char
  }
  parts.push(current)
  return parts.map((part) => part.trim()).filter((part) => part !== '')
}

const TOP_LEVEL_KEY = /^([A-Za-z_][A-Za-z0-9_-]*):(.*)$/
const LIST_ITEM = /^\s*-\s?(.*)$/

/**
 * Minimal YAML front-matter reader: the subset the rule files actually use
 * (scalar values, block lists, flow lists, and `|` / `>` block scalars).
 * @returns {{ meta: Record<string, string | string[]>, body: string }}
 */
export function parseFrontMatter(source) {
  const lines = String(source).replace(/^\uFEFF/, '').split(/\r?\n/)
  if ((lines[0] ?? '').trim() !== '---') return { meta: {}, body: source }
  let end = -1
  for (let index = 1; index < lines.length; index += 1) {
    const trimmed = lines[index].trim()
    if (trimmed === '---' || trimmed === '...') {
      end = index
      break
    }
  }
  if (end < 0) return { meta: {}, body: source }

  const meta = {}
  let index = 1
  while (index < end) {
    const line = lines[index]
    if (!line.trim() || line.trimStart().startsWith('#')) {
      index += 1
      continue
    }
    const match = TOP_LEVEL_KEY.exec(line)
    if (!match) {
      index += 1
      continue
    }
    const key = match[1]
    const rest = match[2].trim()
    if (rest === '') {
      // block list / nested mapping: consume the indented region below the key
      const items = []
      let scan = index + 1
      while (scan < end) {
        const next = lines[scan]
        if (!next.trim()) {
          scan += 1
          continue
        }
        if (!next.startsWith(' ')) break
        const item = LIST_ITEM.exec(next)
        if (item) items.push(unquoteScalar(item[1]))
        else if (items.length) items[items.length - 1] += ' ' + next.trim()
        else items.push(unquoteScalar(next.trim()))
        scan += 1
      }
      meta[key] = items.length ? items : ''
      index = scan
      continue
    }
    if (rest === '|' || rest === '>' || rest === '|-' || rest === '>-') {
      const parts = []
      let scan = index + 1
      while (scan < end && (!lines[scan].trim() || lines[scan].startsWith(' '))) {
        parts.push(lines[scan].trim())
        scan += 1
      }
      meta[key] = rest.startsWith('|') ? parts.join('\n') : parts.filter(Boolean).join(' ')
      index = scan
      continue
    }
    if (rest.startsWith('[') && rest.endsWith(']')) {
      meta[key] = splitTopLevel(rest.slice(1, -1), ',').map(unquoteScalar)
      index += 1
      continue
    }
    meta[key] = unquoteScalar(rest)
    index += 1
  }
  return { meta, body: lines.slice(end + 1).join('\n') }
}

/* --------------------------------------------------------------------- glob */

const REGEX_META = /[.*+?^${}()|[\]\\]/g

function escapeLiteral(text) {
  return text.replace(REGEX_META, '\\$&')
}

/** Translate a glob body (no anchoring) into a regex source string. */
function translateGlob(pattern) {
  let out = ''
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index]
    if (char === '*') {
      if (pattern[index + 1] === '*') {
        if (pattern[index + 2] === '/') {
          out += '(?:.*\\/)?'
          index += 2
        } else {
          out += '.*'
          index += 1
        }
      } else out += '[^/]*'
      continue
    }
    if (char === '?') {
      out += '[^/]'
      continue
    }
    if (char === '{') {
      const close = pattern.indexOf('}', index)
      if (close < 0) {
        out += '\\{'
        continue
      }
      const alts = pattern.slice(index + 1, close).split(',')
      out += `(?:${alts.map((alt) => translateGlob(alt.trim())).join('|')})`
      index = close
      continue
    }
    if (char === '[') {
      const close = pattern.indexOf(']', index)
      if (close < 0) {
        out += '\\['
        continue
      }
      let body = pattern.slice(index + 1, close)
      if (body.startsWith('!')) body = '^' + body.slice(1)
      out += `[${body}]`
      index = close
      continue
    }
    out += escapeLiteral(char)
  }
  return out
}

const globCache = new Map()

function globToRegExp(glob) {
  const cached = globCache.get(glob)
  if (cached) return cached
  const normalized = String(glob).replace(/\\/g, '/')
  const body = translateGlob(normalized)
  // A pattern without a separator is a basename pattern: `*.java` must match `a/b/C.java`.
  const source = normalized.includes('/') ? `^${body}$` : `^(?:.*\\/)?${body}$`
  const compiled = new RegExp(source, 'i')
  globCache.set(glob, compiled)
  return compiled
}

/** Case- and slash-insensitive glob test, matching omp's path semantics on Windows. */
export function pathMatchesGlob(filePath, glob) {
  return globToRegExp(glob).test(String(filePath).replace(/\\/g, '/'))
}

/* -------------------------------------------------------------------- rules */

/**
 * `scope: tool:edit(*.java), tool:write(*.java)` -> typed entries.
 * `text` / `thinking` entries are parsed but inert in this port (see README).
 */
export function parseScope(scope) {
  const entries = []
  for (const part of splitTopLevel(String(scope ?? ''), ',')) {
    const tool = /^tool:\s*(.+)$/i.exec(part)
    if (tool) {
      const call = /^([^()]+)\((.*)\)$/.exec(tool[1].trim())
      entries.push({
        kind: 'tool',
        tool: call ? call[1].trim() : tool[1].trim(),
        argGlobs: call ? splitTopLevel(call[2], ',').map((glob) => globToRegExp(glob)) : [],
      })
      continue
    }
    const kind = part.trim().toLowerCase()
    if (kind === 'text' || kind === 'thinking') entries.push({ kind })
    else entries.push({ kind: 'unknown', raw: part })
  }
  return entries
}

function asList(value) {
  if (Array.isArray(value)) return value
  if (value === undefined || value === null || value === '') return []
  return [String(value)]
}

/**
 * Build one rule from a file. Returns `null` when the file carries nothing this
 * port can act on; parse problems are reported through `warnings` instead of throwing.
 */
/**
 * The plain-object form of a rule — what the md front-matter parses to and what the user store
 * holds. Kept on the compiled rule so the settings page can round-trip a rule without re-parsing.
 */
export const RULE_FIELDS = ['id', 'description', 'scope', 'condition', 'globs', 'interruptMode', 'repeatMode', 'body', 'enabled']

/** Keep only the known fields with a meaningful value, so a partial override merges cleanly. */
export function pickRuleFields(value) {
  const out = {}
  for (const key of RULE_FIELDS) {
    const item = value?.[key]
    if (item === undefined || item === null) continue
    out[key] = key === 'id' ? String(item).trim() : item
  }
  return out
}

/**
 * Compile one rule spec (from front-matter or from the user store) into the matcher shape.
 * Returns null when the spec cannot be enforced; a human-readable reason goes into `warnings`.
 */
export function ruleFromSpec(spec, warnings) {
  const id = String(spec?.id ?? '').trim()
  if (!id) {
    warnings.push('rule without an id is ignored')
    return null
  }
  if (!spec.scope && !spec.condition && !spec.globs) return null

  const conditions = []
  for (const pattern of asList(spec.condition)) {
    try {
      conditions.push(compileCondition(pattern))
    } catch (error) {
      warnings.push(`${id}: unusable condition ${JSON.stringify(pattern)} (${error.message})`)
    }
  }
  if (!conditions.length && asList(spec.condition).length) return null

  const globs = asList(spec.globs).map((glob) => String(glob).replace(/\\/g, '/'))
  const entries = parseScope(spec.scope)
  const toolEntries = entries.filter((entry) => entry.kind === 'tool')
  if (!toolEntries.length) {
    warnings.push(`${id}: scope has no tool target (${spec.scope ?? 'none'}) — not enforced in DSH`)
  }
  if (spec.astCondition) warnings.push(`${id}: astCondition ignored (no JS AST matcher in DSH)`)

  const interrupt = String(spec.interruptMode ?? 'never').trim().toLowerCase()
  const repeat = String(spec.repeatMode ?? 'always').trim().toLowerCase()
  const scopeText = typeof spec.scope === 'string' ? spec.scope : asList(spec.scope).join(', ')
  return {
    id,
    description: String(spec.description ?? ''),
    conditions,
    globs,
    toolEntries,
    interruptMode: interrupt === 'always' ? 'always' : 'never',
    repeatMode: repeat === 'after-gap' ? 'after-gap' : 'always',
    body: String(spec.body ?? '').trim(),
    enabled: spec.enabled !== false,
    spec: pickRuleFields({ ...spec, id, description: String(spec.description ?? ''), scope: scopeText, condition: asList(spec.condition).map(String), globs, interruptMode: interrupt === 'always' ? 'always' : 'never', repeatMode: repeat === 'after-gap' ? 'after-gap' : 'always', body: String(spec.body ?? '').trim(), enabled: spec.enabled !== false }),
  }
}

/** Build one rule from a markdown file body (front-matter + text). */
export function buildRule(id, source, warnings) {
  const { meta, body } = parseFrontMatter(source)
  return ruleFromSpec({ ...meta, id, body }, warnings)
}

/** Walk `rulesDir` for `*.md` files. Sorted so that firing order is stable. */
export function loadRules(directory, disabled, warnings) {
  const files = []
  const walk = (dir, prefix) => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch (error) {
      warnings.push(`cannot read rules directory ${dir} (${error.code ?? error.message})`)
      return
    }
    for (const entry of entries) {
      const full = join(dir, entry.name)
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name
      if (entry.isDirectory()) walk(full, relative)
      else if (entry.isFile() && /\.md$/i.test(entry.name)) files.push({ full, relative })
    }
  }
  try {
    if (statSync(directory).isDirectory()) walk(directory, '')
    else warnings.push(`rulesDir is not a directory: ${directory}`)
  } catch (error) {
    warnings.push(`rulesDir unavailable: ${directory} (${error.code ?? error.message})`)
  }

  const skipped = new Set((disabled ?? []).map((item) => String(item).replace(/\\/g, '/').replace(/\.md$/i, '').toLowerCase()))
  const rules = []
  for (const file of files.sort((a, b) => (a.relative < b.relative ? -1 : 1))) {
    const id = file.relative.replace(/\\/g, '/').replace(/\.md$/i, '')
    if (skipped.has(id.toLowerCase()) || skipped.has(id.split('/').pop().toLowerCase())) continue
    let text
    try {
      text = readFileSync(file.full, 'utf8')
    } catch (error) {
      warnings.push(`${id}: unreadable (${error.code ?? error.message})`)
      continue
    }
    let rule
    try {
      rule = buildRule(id, text, warnings)
    } catch (error) {
      warnings.push(`${id}: failed to build (${error.message})`)
      continue
    }
    if (rule) rules.push(rule)
  }
  return rules
}

/**
 * Load and merge several rule directories. Earlier directories win on id collisions,
 * so a configured directory can override the bundled library instead of only extending it.
 */
export function loadRulesFromDirs(directories, disabled, warnings) {
  const seen = new Set()
  const merged = []
  for (const directory of directories) {
    for (const rule of loadRules(directory, disabled, warnings)) {
      if (seen.has(rule.id)) continue
      seen.add(rule.id)
      merged.push(rule)
    }
  }
  return merged
}

/** Read overrides; a damaged store must never be silently overwritten. */
export function readStore(path = USER_STORE_PATH) {
  let text
  try { text = readFileSync(path, 'utf8') } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
  const data = JSON.parse(text)
  if (!data || data.version !== 1 || !Array.isArray(data.rules)) throw new Error('invalid rules store format')
  return data.rules.map(pickRuleFields).filter((item) => item.id)
}

/** Persist the user override store with an atomic replacement. */
export function writeStore(rules, path = USER_STORE_PATH) {
  mkdirSync(dirname(path), { recursive: true })
  const payload = JSON.stringify({ version: 1, rules: rules.map(pickRuleFields).filter((item) => item.id) }, null, 2) + '\n'
  const temp = `${path}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(temp, payload, 'utf8')
  try { renameSync(temp, path) } catch (error) {
    try { unlinkSync(temp) } catch {}
    throw error
  }
}

/**
 * Apply the user store on top of the directory rules: an entry with a known id overrides that
 * rule field by field (`enabled: false` switches a bundled rule off), an unknown id adds a rule.
 * Disabled rules are kept in the result (flagged) so the settings page can switch them back on.
 */
export function mergeStoreRules(base, store, warnings) {
  const specs = base.map((rule) => rule.spec)
  for (const entry of store) {
    const at = specs.findIndex((spec) => spec.id === entry.id)
    if (at >= 0) specs[at] = { ...specs[at], ...entry }
    else specs.push(entry)
  }
  const out = []
  const seen = new Set()
  for (const spec of specs) {
    const rule = ruleFromSpec(spec, warnings)
    if (!rule || seen.has(rule.id)) continue
    seen.add(rule.id)
    out.push(rule)
  }
  return out
}

/** Cheap change detector for hot reload: mtimes/sizes of the store and every rule file. */
export function librarySignature(directories, storePath = USER_STORE_PATH) {
  const parts = []
  try {
    const stat = statSync(storePath)
    parts.push(`store:${stat.mtimeMs}:${stat.size}`)
  } catch {
    parts.push('store:none')
  }
  for (const directory of directories) {
    let entries
    try {
      entries = readdirSync(directory, { recursive: true, withFileTypes: true })
    } catch {
      parts.push(`${directory}:none`)
      continue
    }
    for (const entry of entries) {
      if (!entry.isFile() || !/\.md$/i.test(entry.name)) continue
      const full = join(entry.parentPath ?? directory, entry.name)
      try {
        const stat = statSync(full)
        parts.push(`${full}:${stat.mtimeMs}:${stat.size}`)
      } catch {
        parts.push(`${full}:?`)
      }
    }
  }
  return parts.join('|')
}

/**
 * Resolve the directories to read, in precedence order: configured `rulesDirs` / `rulesDir`
 * entries first, then the library bundled inside this package (`./rules`). The bundled copy is
 * always last so an explicit directory can shadow a rule of the same id, and so the plugin works
 * with no configuration at all. `useBundledRules: false` drops the bundled copy entirely.
 */
export function resolveRulesDirs(settings) {
  const configured = Array.isArray(settings.rulesDirs)
    ? settings.rulesDirs
    : settings.rulesDir
      ? [settings.rulesDir]
      : []
  const dirs = []
  for (const entry of configured) {
    const text = String(entry ?? '').trim()
    if (!text) continue
    const expanded = text.replace(/^~(?=[/\\]|$)/, homedir())
    const full = expanded.replace(/[/\\]+/g, sep)
    if (!dirs.includes(full)) dirs.push(full)
  }
  if (settings.useBundledRules !== false && !dirs.includes(BUNDLED_RULES_DIR)) dirs.push(BUNDLED_RULES_DIR)
  return dirs
}

/* ------------------------------------------------------------------ matching */

/** omp matches `write` against the new file content only; everything else against all arguments. */
export function digestOf(execution) {
  const args = execution.arguments
  if (execution.name === 'write' || execution.name === 'create_file') {
    return typeof args?.content === 'string' ? args.content : ''
  }
  // A proxied MCP call must be matched on the *inner* arguments, exactly as omp sees the
  // target tool's own parameter JSON; the proxy envelope (`name`, `arguments`) is DSH-only.
  if (proxiedName(execution)) {
    try {
      return JSON.stringify(args?.arguments ?? {})
    } catch {
      return String(args?.arguments ?? '')
    }
  }
  try {
    return JSON.stringify(args ?? {})
  } catch {
    return String(args ?? '')
  }
}

export function pathOf(execution) {
  const args = execution.arguments
  if (!args || typeof args !== 'object') return ''
  for (const key of PATH_KEYS) {
    const value = args[key]
    if (typeof value === 'string' && value) return value.replace(/\\/g, '/')
  }
  return ''
}

const collapse = (value) => String(value).toLowerCase().replace(/[_-]/g, '')

/**
 * The name a proxied MCP call actually targets: DSH routes every magpie tool through
 * `mcp__magpie__call_tool` with `{ name: "server__tool" }`, while rule scopes name the
 * flat tool. Returns '' when the call is not a proxy call.
 */
function proxiedName(execution) {
  if (!execution.name.startsWith('mcp__') || !execution.name.endsWith('call_tool')) return ''
  const args = execution.arguments
  if (args && typeof args === 'object' && typeof args.name === 'string') return args.name
  return ''
}

/**
 * A rule tool name matches the live tool when identical, when aliased, when the two differ
 * only by MCP name nesting, or when the live call proxies a tool whose name it names.
 */
function toolMatches(entry, execution, aliases) {
  const execName = execution.name
  if (entry.tool === execName) return true
  const configured = aliases[entry.tool]
  if (Array.isArray(configured) && configured.includes(execName)) return true
  const flat = collapse(entry.tool)
  if (!flat) return false
  if (collapse(execName) === flat) return true
  const inner = proxiedName(execution)
  if (!inner) return false
  const innerFlat = collapse(inner)
  return Boolean(innerFlat) && (innerFlat === flat || flat.endsWith(innerFlat))
}

export function ruleMatches(rule, execution, digest, path, aliases) {
  if (!rule.toolEntries.length) return false
  const scoped = rule.toolEntries.filter((entry) => toolMatches(entry, execution, aliases))
  if (!scoped.length) return false
  if (scoped.some((entry) => entry.argGlobs.length)) {
    if (!path) return false
    const ok = scoped.some(
      (entry) => !entry.argGlobs.length || entry.argGlobs.some((regexp) => regexp.test(path)),
    )
    if (!ok) return false
  }
  if (rule.globs.length) {
    if (!path) return false
    if (!rule.globs.some((glob) => pathMatchesGlob(path, glob))) return false
  }
  if (!rule.conditions.length) return true
  const text = digest.length > MAX_DIGEST_CHARS ? digest.slice(0, MAX_DIGEST_CHARS) : digest
  return rule.conditions.some((regexp) => regexp.test(text))
}

/* -------------------------------------------------------------------- state */

function newMessage(text, summary) {
  const random = Math.floor(Math.random() * 1e9).toString(36)
  return {
    id: `ttsr-${Date.now().toString(36)}-${random}`,
    role: 'user',
    content: [{ type: 'text', text }],
    source: { kind: 'ttsr', form: 'notice', summary },
  }
}

function renderBlock(rule) {
  const head = `TTSR rule "${rule.id}" blocked this tool call${rule.description ? `: ${rule.description}` : ''}.`
  const body = rule.body ? `\n\n${rule.body.slice(0, MAX_BODY_CHARS)}` : ''
  return `${head}${body}\n\nDo not retry this call unchanged. Pick a different approach, or explain to the user why the rule needs an exception.`
}

function renderReminder(rules) {
  const parts = rules.map((rule) => {
    const title = `TTSR rule "${rule.id}"${rule.description ? `: ${rule.description}` : ''}`
    return `${title}\n${rule.body.slice(0, MAX_BODY_CHARS)}`
  })
  return [
    'Advisory safety-rule notices for the tool call that just ran. The call was allowed; heed the guidance and adjust your next steps if it applies.',
    '',
    ...parts,
  ].join('\n')
}

/** Per-agent repeat suppression; the rule library itself is shared and hot-reloaded. */
class AgentState {
  constructor() {
    this.suppressed = new Set()
  }
}

/** Read a JSON request body (same shape the approval settings page uses). */
function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
      if (body.length > limit) {
        req.destroy(new Error('payload too large'))
        reject(new Error('payload too large'))
      }
    })
    req.on('error', (error) => reject(error))
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {})
      } catch (error) {
        reject(error)
      }
    })
  })
}

export function apply(ctx, config) {
  const settings = config && typeof config === 'object' ? config : {}
  const rulesDirs = resolveRulesDirs(settings)
  const aliases = { ...DEFAULT_TOOL_ALIASES, ...(settings.toolAliases && typeof settings.toolAliases === 'object' ? settings.toolAliases : {}) }
  const disabled = Array.isArray(settings.disabledRules) ? settings.disabledRules : []
  const storePath = typeof settings.userStorePath === 'string' && settings.userStorePath.trim() ? settings.userStorePath.trim() : USER_STORE_PATH

  /**
   * The rule library is reloaded whenever a rule file or the user store changes, so an edit
   * applies to the next tool call in every running session — no Host restart, no new session.
   * The signature check is stat-only; the library itself is only rebuilt when something moved.
   */
  let cache = null
  let revision = 0
  const library = (label) => {
    const signature = librarySignature(rulesDirs, storePath)
    if (cache && cache.signature === signature) return cache
    const warnings = []
    const disabledIds = new Set(disabled.map((id) => String(id).replace(/\\/g, '/').replace(/\.md$/i, '').toLowerCase()))
    const base = loadRulesFromDirs(rulesDirs, [], warnings)
    for (const rule of base) {
      if (disabledIds.has(rule.id.toLowerCase()) || disabledIds.has(rule.id.split('/').pop().toLowerCase())) {
        rule.spec.enabled = false
        rule.enabled = false
      }
    }
    let store
    try { store = readStore(storePath) } catch (error) {
      console.warn(`${LOG} cannot read rules store: ${error.message}`)
      if (cache) return cache
      warnings.push(`Cannot read rules store: ${error.message}`)
      store = []
    }
    const all = mergeStoreRules(base, store, warnings)
    const rules = all.filter((rule) => rule.enabled !== false)
    const blocking = rules.filter((rule) => rule.interruptMode === 'always').length
    console.log(`${LOG} ${label}: ${rules.length}/${all.length} rules active from ${rulesDirs.join(', ')} (${blocking} blocking)`)
    for (const warning of warnings) console.warn(`${LOG} ${warning}`)
    if (!rules.length) console.warn(`${LOG} ${label}: no rules loaded — nothing will be enforced`)
    revision += 1
    cache = { signature, rules, all, warnings, revision }
    return cache
  }
  const invalidate = () => {
    if (cache) cache.signature = null
  }

  const states = new WeakMap()
  const fallback = new AgentState()
  const pending = new Map()
  const stateFor = (agent) => {
    if (!agent || typeof agent !== 'object') return fallback
    let state = states.get(agent)
    if (!state) {
      state = new AgentState()
      states.set(agent, state)
    }
    return state
  }

  ctx.on('agent/created', ({ agent }) => {
    if (!agent || typeof agent !== 'object') return
    if (!states.has(agent)) states.set(agent, new AgentState())
  })

  ctx.on('tools/pre-execute', async (execution, next) => {
    if (!execution || typeof execution.name !== 'string') return next()
    const state = stateFor(execution.agent)
    const { rules, revision: currentRevision } = library('match')
    if (state.revision !== currentRevision) {
      state.suppressed.clear()
      state.revision = currentRevision
    }
    const digest = digestOf(execution)
    const path = pathOf(execution)
    const fired = []
    for (const rule of rules) {
      let matched = false
      try {
        matched = ruleMatches(rule, execution, digest, path, aliases)
      } catch (error) {
        console.warn(`${LOG} ${rule.id}: match failed (${error.message})`)
      }
      if (!matched) {
        state.suppressed.delete(rule.id)
        continue
      }
      if (state.suppressed.has(rule.id)) continue
      if (rule.repeatMode === 'after-gap') state.suppressed.add(rule.id)
      fired.push(rule)
    }

    const blocker = fired.find((rule) => rule.interruptMode === 'always')
    if (blocker) return { kind: 'deny', reason: renderBlock(blocker) }

    const reminders = fired.filter((rule) => rule.interruptMode === 'never')
    if (reminders.length && execution.callId) {
      if (pending.size >= MAX_PENDING) pending.delete(pending.keys().next().value)
      pending.set(execution.callId, reminders)
    }
    return next()
  })

  ctx.on('tools/post-execute', async (execution, _result, next) => {
    const reminders = execution?.callId ? pending.get(execution.callId) : undefined
    if (execution?.callId) pending.delete(execution.callId)
    const downstream = await next()
    if (!reminders?.length || !downstream || typeof downstream !== 'object') return downstream
    if (downstream.kind && downstream.kind !== 'accept') return downstream
    try {
      const summary = reminders.map((rule) => rule.id).join(', ')
      return {
        ...downstream,
        additionalContexts: [newMessage(renderReminder(reminders), summary), ...(downstream.additionalContexts ?? [])],
      }
    } catch (error) {
      console.warn(`${LOG} reminder injection failed (${error.message})`)
      return downstream
    }
  })

  /* ------------------------------------------------------------ settings page API */

  /** Rule view for the settings page: the plain spec plus origin flags. */
  const ruleView = (rule, baseIds, storedIds) => ({
    ...rule.spec,
    enabled: rule.enabled,
    custom: !baseIds.has(rule.id),
    bundled: baseIds.has(rule.id),
    overridden: baseIds.has(rule.id) && storedIds.has(rule.id),
  })

  const snapshot = () => {
    const lib = library('settings')
    const baseIds = new Set(loadRulesFromDirs(rulesDirs, [], []).map((rule) => rule.id))
    const storedIds = new Set(readStore(storePath).map((item) => item.id))
    const rules = [...lib.all]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((rule) => ruleView(rule, baseIds, storedIds))
    return {
      ok: true,
      storePath,
      warnings: lib.warnings,
      counts: {
        total: rules.length,
        enabled: rules.filter((rule) => rule.enabled).length,
        blocking: rules.filter((rule) => rule.enabled && rule.interruptMode === 'always').length,
        custom: rules.filter((rule) => rule.custom).length,
      },
      rules,
    }
  }

  /** Apply one settings-page operation to the user store. */
  const applyOp = (body) => {
    const op = String(body?.op ?? '')
    const store = readStore(storePath)
    const indexOfId = (id) => store.findIndex((item) => item.id === id)
    if (op === 'upsert') {
      const spec = pickRuleFields(body?.rule)
      if (!spec.id) return { ok: false, error: 'rule.id is required' }
      const existing = library('validation').all.find((rule) => rule.id === spec.id)
      if (!existing && !RULE_ID.test(spec.id)) return { ok: false, error: `invalid rule id: ${spec.id}` }
      const warnings = []
      const candidate = { ...(existing?.spec ?? {}), ...spec }
      for (const pattern of asList(candidate.condition)) {
        try { compileCondition(pattern) } catch (error) { return { ok: false, error: `invalid condition: ${error.message}` } }
      }
      if (!ruleFromSpec(candidate, warnings)) {
        return { ok: false, error: warnings[0] ?? 'rule needs a scope, a condition or globs to be enforceable' }
      }
      const at = indexOfId(spec.id)
      const merged = at >= 0 ? { ...store[at], ...spec } : spec
      if (at >= 0) store[at] = merged
      else store.push(merged)
      writeStore(store, storePath)
      return { ok: true, rule: merged }
    }
    if (op === 'remove') {
      const id = String(body?.id ?? '').trim()
      if (!id) return { ok: false, error: 'id is required' }
      const at = indexOfId(id)
      if (at >= 0) store.splice(at, 1)
      const baseIds = new Set(loadRulesFromDirs(rulesDirs, [], []).map((rule) => rule.id))
      if (baseIds.has(id)) store.push({ id, enabled: false })
      writeStore(store, storePath)
      return { ok: true }
    }
    if (op === 'reset') {
      const id = String(body?.id ?? '').trim()
      if (!id) return { ok: false, error: 'id is required' }
      const at = indexOfId(id)
      if (at >= 0) store.splice(at, 1)
      writeStore(store, storePath)
      return { ok: true }
    }
    return { ok: false, error: `unknown op: ${op}` }
  }

  if (ctx.webServer && typeof ctx.webServer.register === 'function') {
    ctx.webServer.register({
      kind: 'exact',
      path: RULES_ROUTE,
      handler: async (req, res) => {
        const send = (code, obj) => {
          res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-cache' })
          res.end(JSON.stringify(obj))
        }
        try {
          if (req.method === 'GET' || req.method === 'HEAD') return send(200, snapshot())
          if (req.method === 'POST') {
            const body = await readBody(req)
            const result = applyOp(body)
            if (!result.ok) return send(400, result)
            invalidate()
            return send(200, result)
          }
          return send(405, { ok: false, error: 'method not allowed' })
        } catch (error) {
          send(400, { ok: false, error: String(error?.message ?? error) })
        }
      },
    })
  }
}