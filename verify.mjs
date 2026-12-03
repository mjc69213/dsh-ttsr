/**
 * Self-check for the dsh-ttsr rule store, the settings-page routes and the hot reload.
 * Run: node verify.mjs  (or: npm test)
 */
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as ttsr from './index.js'

const dir = mkdtempSync(join(tmpdir(), 'ttsr-verify-'))
const storePath = join(dir, 'rules.json')
const results = []
const check = async (name, fn) => {
  try {
    await fn()
    results.push(`PASS  ${name}`)
  } catch (error) {
    results.push(`FAIL  ${name}: ${error.message}`)
    process.exitCode = 1
  }
}

/* ---------------------------------------------------------- bundled library */

const mdFiles = readdirSync(ttsr.BUNDLED_RULES_DIR).filter((name) => name.endsWith('.md'))
await check('bundled rule files load one-for-one', () => {
  const warnings = []
  const rules = ttsr.loadRulesFromDirs([ttsr.BUNDLED_RULES_DIR], [], warnings)
  assert.equal(rules.length, mdFiles.length)
  assert.deepEqual(warnings.filter((x) => !x.includes('astCondition ignored')), [])
  assert.ok(rules.some((rule) => rule.interruptMode === 'always'))
  assert.ok(rules.some((rule) => rule.interruptMode === 'never'))
})

/* ------------------------------------------------------------- store basics */

await check('store round-trips through disk', () => {
  ttsr.writeStore([{ id: 'verify-rule', enabled: false, body: 'x' }], storePath)
  const back = ttsr.readStore(storePath)
  assert.equal(back.length, 1)
  assert.equal(back[0].id, 'verify-rule')
  assert.equal(back[0].enabled, false)
})

await check('missing store is empty and broken store is rejected', () => {
  assert.deepEqual(ttsr.readStore(join(dir, 'nope.json')), [])
  const broken = join(dir, 'broken.json')
  writeFileSync(broken, '{not json', 'utf8')
  assert.throws(() => ttsr.readStore(broken))
})

/* -------------------------------------------------------- merge semantics */

const baseRules = ttsr.loadRulesFromDirs([ttsr.BUNDLED_RULES_DIR], [], [])
const baseId = baseRules[0].id

await check('a store entry disables a bundled rule without touching the others', () => {
  const warnings = []
  const merged = ttsr.mergeStoreRules(baseRules, [{ id: baseId, enabled: false }], warnings)
  const target = merged.find((rule) => rule.id === baseId)
  const other = merged.find((rule) => rule.id === baseRules[1].id)
  assert.equal(target.enabled, false)
  assert.equal(other.enabled, true)
  assert.equal(merged.length, baseRules.length)
})

await check('a store entry overrides a bundled rule field by field', () => {
  const merged = ttsr.mergeStoreRules(baseRules, [{ id: baseId, description: 'edited' }], [])
  const target = merged.find((rule) => rule.id === baseId)
  assert.equal(target.description, 'edited')
  assert.equal(target.scope, baseRules[0].scope)
})

await check('an unknown store id adds a custom rule', () => {
  const merged = ttsr.mergeStoreRules(baseRules, [{ id: 'verify-custom', scope: 'tool:todo_write(*)', condition: ['hello'], body: 'b' }], [])
  const custom = merged.find((rule) => rule.id === 'verify-custom')
  assert.ok(custom)
  assert.equal(custom.toolEntries.length, 1)
  assert.equal(merged.length, baseRules.length + 1)
})

/* --------------------------------------------------- engine + settings API */

const handlers = {}
const routes = []
const ctx = {
  on(event, fn) {
    ;(handlers[event] ||= []).push(fn)
  },
  webServer: {
    register(route) {
      routes.push(route)
      return () => {}
    },
  },
}
ttsr.apply(ctx, { userStorePath: storePath })

const preExecute = handlers['tools/pre-execute'][0]
const call = () => preExecute({ name: 'todo_write', arguments: { content: 'hello world' }, agent: {} }, async () => ({ kind: 'accept' }))

const fakeRes = () => {
  const res = { code: null, headers: null, body: null }
  res.writeHead = (code, headers) => { res.code = code; res.headers = headers }
  res.end = (body) => { res.body = body }
  return res
}
const fakeReq = (method, body = '') => ({
  method,
  on(event, cb) {
    if (event === 'data') cb(body)
    if (event === 'end') cb()
  },
})
const post = async (payload) => {
  const res = fakeRes()
  await routes[0].handler(fakeReq('POST', JSON.stringify(payload)), res)
  return { code: res.code, body: JSON.parse(res.body) }
}
const get = async () => {
  const res = fakeRes()
  await routes[0].handler(fakeReq('GET'), res)
  return { code: res.code, body: JSON.parse(res.body) }
}

await check('the settings route answers GET with the rule list', async () => {
  const { code, body } = await get()
  assert.equal(code, 200)
  assert.equal(body.ok, true)
  assert.equal(body.storePath, storePath)
  assert.ok(Array.isArray(body.rules))
  assert.equal(body.rules.length, baseRules.length)
  assert.equal(body.counts.total, baseRules.length)
  assert.ok(body.rules.every((rule) => typeof rule.id === 'string' && typeof rule.enabled === 'boolean'))
  assert.ok(body.rules.some((rule) => rule.bundled === true && rule.custom === false))
})

await check('a new blocking rule takes effect on the next tool call', async () => {
  const before = await call()
  assert.equal(before.kind, 'accept')
  const saved = await post({ op: 'upsert', rule: { id: 'verify-block', scope: 'tool:todo_write', condition: ['hello'], interruptMode: 'always', body: 'nope' } })
  assert.equal(saved.code, 200)
  assert.equal(saved.body.ok, true)
  const after = await call()
  assert.equal(after.kind, 'deny')
  assert.match(after.reason, /verify-block/)
})

await check('removing the rule restores the previous behaviour', async () => {
  const removed = await post({ op: 'remove', id: 'verify-block' })
  assert.equal(removed.code, 200)
  const after = await call()
  assert.equal(after.kind, 'accept')
})

await check('a bundled rule can be switched off and back on from the settings page', async () => {
  const target = baseRules.find((rule) => rule.interruptMode === 'always')
  await post({ op: 'upsert', rule: { id: target.id, enabled: false } })
  const listing = await get()
  const view = listing.body.rules.find((rule) => rule.id === target.id)
  assert.equal(view.enabled, false)
  assert.equal(view.overridden, true)
  await post({ op: 'reset', id: target.id })
  const restored = await get()
  assert.equal(restored.body.rules.find((rule) => rule.id === target.id).enabled, true)
})

await check('an invalid rule id is rejected with an error', async () => {
  const bad = await post({ op: 'upsert', rule: { id: 'not a valid id', scope: 'tool:todo_write(*)' } })
  assert.equal(bad.code, 400)
  assert.equal(bad.body.ok, false)
})

await check('an unknown op is rejected with an error', async () => {
  const bad = await post({ op: 'nope' })
  assert.equal(bad.code, 400)
})

rmSync(dir, { recursive: true, force: true })
for (const line of results) console.log(line)
console.log(`${results.filter((line) => line.startsWith('PASS')).length}/${results.length} checks passed`)