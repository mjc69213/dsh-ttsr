/**
 * dsh-ttsr — TTSR 规则设置页（浏览器端 bundle）
 *
 * 在 DSH 桌面端「设置」中注册一个分区页（settings.section）：
 *   id: 'dsh-ttsr.settings' / order: 61 / label: 'TTSR 规则'
 *
 * 功能（对齐 dsh-approval-gate 的自动审批设置页形态）：
 *   - 规则统计（总条数 / 启用 / 拦截 / 自定义）
 *   - 规则列表：启用开关 + id + 描述 + 模式徽标 + 来源徽标 + 展开箭头
 *   - 展开编辑：id / description / scope / condition / globs /
 *     interruptMode / repeatMode / body，保存前做 id 与正则前端校验
 *   - 新增 / 删除 / 恢复默认（丢弃覆盖，回落内置原版）
 *
 * 数据源：
 *   GET  /api/ttsr/rules  -> { ok, storePath, warnings, counts, rules }
 *   POST /api/ttsr/rules  -> { op:'upsert', rule } | { op:'remove', id } | { op:'reset', id }
 */
window.__ModuleLoader__.load({
  id: 'dsh-ttsr',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })
    const React = require('react')

    const CSS = `
.ts-set{box-sizing:border-box;width:100%;max-width:760px;padding:0 0 28px;color:var(--dsw-alias-label-primary);flex-direction:column;gap:12px;display:flex}
.ts-set-title{color:var(--dsw-alias-label-primary);margin:0;font-size:16px;font-weight:500;line-height:24px}
.ts-set-intro{color:var(--dsw-alias-label-tertiary);margin:0;font-size:14px;line-height:22px}
.ts-set-card{border:1px solid var(--dsw-alias-border-l2);border-radius:12px;flex-direction:column;gap:12px;padding:12px 14px;display:flex}
.ts-set-card-title{color:var(--dsw-alias-label-primary);align-items:center;gap:8px;font-size:14px;font-weight:500;line-height:20px;display:flex}
.ts-set-card-sub{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px;line-height:20px}
.ts-set-bar{flex-wrap:wrap;align-items:center;gap:8px;display:flex}
.ts-stat{box-sizing:border-box;flex:none;height:22px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-module-platform);border-radius:11px;align-items:center;padding:0 10px;font-size:12px;line-height:22px;display:inline-flex;white-space:nowrap}
.ts-stat b{color:var(--dsw-alias-label-primary);font-weight:500;margin-left:4px;font-variant-numeric:tabular-nums}
.ts-spacer{flex:1 1 auto}
.ts-set-btn{box-sizing:border-box;height:32px;color:var(--dsw-alias-label-primary);cursor:pointer;font:inherit;border:1px solid var(--dsw-alias-border-l2);background:transparent;border-radius:16px;justify-content:center;align-items:center;gap:4px;padding:0 14px;font-size:13px;line-height:20px;display:inline-flex;white-space:nowrap}
.ts-set-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.ts-set-btn:disabled{opacity:.4;cursor:default}
.ts-set-btn-primary{border:none;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}
.ts-set-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
.ts-set-btn-danger{color:var(--dsw-alias-state-error-primary)}
.ts-set-btn-danger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}
.ts-set-ok{color:var(--dsw-alias-state-success-primary);margin:0;font-size:13px;line-height:20px}
.ts-set-err{color:var(--dsw-alias-state-error-primary);margin:0;font-size:13px;line-height:20px}
.ts-set-warn{color:var(--dsw-alias-state-warn-label);margin:0;font-size:13px;line-height:20px}
.ts-set-empty{color:var(--dsw-alias-label-caption);margin:0;font-size:13px;line-height:20px;padding:4px 2px}
.ts-set-meta{color:var(--dsw-alias-label-caption);margin:0;font-size:12px;line-height:18px;word-break:break-all;font-family:var(--ds-font-family-code)}
.ts-list{flex-direction:column;gap:6px;display:flex}
.ts-item-wrap{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);border-radius:8px;overflow:hidden;display:flex;flex-direction:column}
.ts-item-wrap-open{border-color:var(--dsw-alias-state-business-primary)}
.ts-item{align-items:center;gap:8px;padding:8px 10px;min-width:0;display:flex}
.ts-item-id{flex:none;color:var(--dsw-alias-label-primary);font:500 12px/18px var(--ds-font-family-code);word-break:break-all}
.ts-item-desc{flex:1 1 auto;min-width:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ts-tag{box-sizing:border-box;flex:none;height:18px;border-radius:9px;align-items:center;padding:0 8px;font-size:11px;line-height:18px;display:inline-flex;letter-spacing:.02em;white-space:nowrap}
.ts-tag-red{color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-interactive-bg-hover-danger)}
.ts-tag-warn{color:var(--dsw-alias-state-warn-label);background:var(--dsw-alias-state-warn-tertiary)}
.ts-tag-green{color:var(--dsw-alias-state-success-primary);background:var(--dsw-alias-state-success-tertiary)}
.ts-tag-blue{color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-state-business-tertiary)}
.ts-tag-gray{color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-module-platform)}
.ts-switch{box-sizing:border-box;flex:none;width:34px;height:20px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-module-platform);cursor:pointer;padding:0;position:relative;align-items:center;display:inline-flex;transition:background .12s ease,border-color .12s ease}
.ts-switch-on{background:var(--dsw-alias-state-success-tertiary);border-color:var(--dsw-alias-state-success-primary)}
.ts-switch:disabled{opacity:.4;cursor:default}
.ts-switch-thumb{width:14px;height:14px;border-radius:50%;background:var(--dsw-alias-label-tertiary);margin-left:2px;transition:transform .12s ease,background .12s ease}
.ts-switch-on .ts-switch-thumb{background:var(--dsw-alias-state-success-primary);transform:translateX(14px)}
.ts-expand{flex:none;width:24px;height:24px;color:var(--dsw-alias-label-tertiary);cursor:pointer;background:transparent;border:none;border-radius:6px;align-items:center;justify-content:center;font-size:12px;line-height:16px;display:inline-flex;padding:0}
.ts-expand:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}
.ts-form{border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);padding:12px 10px;flex-direction:column;gap:10px;display:flex}
.ts-field{flex-direction:column;gap:4px;display:flex}
.ts-label{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.ts-input{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);height:32px;min-width:0;color:var(--dsw-alias-label-primary);font:inherit;border-radius:8px;outline:none;padding:0 10px;font-size:13px;line-height:20px;font-family:var(--ds-font-family-code);width:100%}
.ts-input:focus{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 18%, transparent)}
.ts-input::placeholder{color:var(--dsw-alias-label-caption)}
.ts-input[readonly]{color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-bg-module-platform)}
.ts-textarea{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);min-height:64px;min-width:0;color:var(--dsw-alias-label-primary);font:inherit;border-radius:8px;outline:none;padding:6px 10px;font-size:12px;line-height:18px;font-family:var(--ds-font-family-code);resize:vertical;width:100%}
.ts-textarea:focus{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 18%, transparent)}
.ts-textarea::placeholder{color:var(--dsw-alias-label-caption)}
.ts-grid2{grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;display:grid}
.ts-foot{flex-wrap:wrap;gap:8px;align-items:center;display:flex}
.ts-formerr{color:var(--dsw-alias-state-error-primary);margin:0;font-size:12px;line-height:18px}
.ts-hint{color:var(--dsw-alias-label-caption);margin:0;font-size:11px;line-height:16px}
`

    const API_PATH = '/api/ttsr/rules'
    const ID_PATTERN = /^[a-z0-9-]+$/
    const NEW_EDITOR_ID = '__new__'

    const INTERRUPT_OPTIONS = [
      { value: 'always', label: 'always — 拦截（拒绝本次调用）' },
      { value: 'never', label: 'never — 放行并注入提醒' },
    ]
    const REPEAT_OPTIONS = [
      { value: 'always', label: 'always — 每次命中都提醒' },
      { value: 'after-gap', label: 'after-gap — 仅在间隔后提醒' },
    ]

    function parseLines(text) {
      return String(text == null ? '' : text)
        .split(/\r?\n/)
        .filter(function (s) { return s.trim().length > 0 })
    }

    function sourceKind(rule) {
      if (rule && rule.custom) return 'custom'
      if (rule && rule.overridden) return 'overridden'
      if (rule && rule.bundled) return 'bundled'
      return 'custom'
    }

    function sourceBadge(rule) {
      const kind = sourceKind(rule)
      if (kind === 'overridden') {
        return React.createElement('span', { className: 'ts-tag ts-tag-blue', title: '内置规则已被本地覆盖修改' }, '内置·已覆盖')
      }
      if (kind === 'bundled') {
        return React.createElement('span', { className: 'ts-tag ts-tag-green', title: '来自内置 md 规则' }, '内置')
      }
      return React.createElement('span', { className: 'ts-tag ts-tag-gray', title: '本地新建的规则' }, '自定义')
    }

    function modeBadge(rule) {
      if (rule && rule.interruptMode === 'always') {
        return React.createElement('span', { className: 'ts-tag ts-tag-red', title: '命中即拦截' }, '拦截')
      }
      return React.createElement('span', { className: 'ts-tag ts-tag-warn', title: '放行但注入提醒' }, '提醒')
    }

    function toPayload(rule) {
      return {
        id: String(rule.id || ''),
        description: String(rule.description == null ? '' : rule.description),
        scope: String(rule.scope == null ? '' : rule.scope),
        condition: Array.isArray(rule.condition) ? rule.condition.slice() : [],
        globs: Array.isArray(rule.globs) ? rule.globs.slice() : [],
        interruptMode: rule.interruptMode === 'always' ? 'always' : 'never',
        repeatMode: rule.repeatMode === 'after-gap' ? 'after-gap' : 'always',
        body: String(rule.body == null ? '' : rule.body),
        enabled: rule.enabled !== false,
        custom: !!rule.custom,
        bundled: !!rule.bundled,
        overridden: !!rule.overridden,
      }
    }

    function ruleToDraft(rule) {
      return {
        id: String(rule.id || ''),
        description: String(rule.description == null ? '' : rule.description),
        scope: String(rule.scope == null ? '' : rule.scope),
        condition: (Array.isArray(rule.condition) ? rule.condition : []).join('\n'),
        globs: (Array.isArray(rule.globs) ? rule.globs : []).join('\n'),
        interruptMode: rule.interruptMode === 'always' ? 'always' : 'never',
        repeatMode: rule.repeatMode === 'after-gap' ? 'after-gap' : 'always',
        body: String(rule.body == null ? '' : rule.body),
        enabled: rule.enabled !== false,
        custom: !!rule.custom,
        bundled: !!rule.bundled,
        overridden: !!rule.overridden,
      }
    }

    function emptyDraft() {
      return {
        id: '',
        description: '',
        scope: '',
        condition: '',
        globs: '',
        interruptMode: 'never',
        repeatMode: 'after-gap',
        body: '',
        enabled: true,
        custom: true,
        bundled: false,
        overridden: false,
      }
    }

    // 行首内联标志由服务端解析，提交时保留原文。
    // 浏览器端 new RegExp 不认识裸 (?i)，故校验前先摘掉这些标志组，保存时原文照送。
    function stripInlineFlags(source) {
      return String(source).replace(/^(?:\(\?[imsux]+\))+/, '')
    }

    function validateDraft(draft, isNew) {
      const id = String(draft.id || '').trim()
      if (!id) return '规则 id 不能为空。'
      // 仅新建规则校验安全 id：已有规则 id 可能含大小写或嵌套路径，不得阻止保存。
      if (isNew) {
        if (!ID_PATTERN.test(id)) return '规则 id「' + id + '」不合法：新建规则只能使用小写字母、数字与连字符。'
      }
      const lines = parseLines(draft.condition)
      for (let i = 0; i < lines.length; i++) {
        try {
          new RegExp(stripInlineFlags(lines[i]))
        } catch (e) {
          return 'condition 第 ' + (i + 1) + ' 行「' + lines[i] + '」不是合法的正则表达式：' + String((e && e.message) || e)
        }
      }
      return null
    }

    function Switch(props) {
      return React.createElement('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': props.on ? 'true' : 'false',
        'aria-label': props.label,
        title: props.label,
        disabled: !!props.disabled,
        className: 'ts-switch' + (props.on ? ' ts-switch-on' : ''),
        onClick: props.onClick,
      }, React.createElement('span', { className: 'ts-switch-thumb' }))
    }

    // ================= 设置页：TTSR 规则管理（settings.section） =================
    function TtsrRulesSettings(props) {
      const [data, setData] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [feedback, setFeedback] = React.useState(null)
      const [expandedId, setExpandedId] = React.useState(null)
      const [isNew, setIsNew] = React.useState(false)
      const [draft, setDraft] = React.useState(emptyDraft)
      const [formError, setFormError] = React.useState(null)

      const load = function () {
        return fetch(API_PATH, { headers: { 'cache-control': 'no-cache' } })
          .then(function (r) { return r.json() })
          .then(function (res) {
            if (res && res.ok && Array.isArray(res.rules)) {
              setData(res)
              setError(null)
            } else {
              setError('加载规则失败：' + ((res && res.error) || JSON.stringify(res).slice(0, 200)))
            }
          })
          .catch(function (e) { setError('加载规则失败：' + String((e && e.message) || e)) })
      }
      React.useEffect(function () { load() }, [])

      const showFeedback = function (msg, ok) {
        setFeedback({ msg: String(msg), ok: ok !== false })
        setTimeout(function () { setFeedback(null) }, 4000)
      }

      const api = function (body) {
        setBusy(true)
        return fetch(API_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'cache-control': 'no-cache' },
          body: JSON.stringify(body),
        }).then(function (r) { return r.json() }).then(function (res) {
          if (res && res.ok) {
            return load().then(function () {
              showFeedback('操作成功')
              return res
            })
          }
          showFeedback((res && res.error) || '操作失败', false)
          return res
        }).catch(function (e) {
          showFeedback('请求失败：' + String((e && e.message) || e), false)
          return { ok: false, error: String((e && e.message) || e) }
        }).finally(function () { setBusy(false) })
      }

      const closeEditor = function () {
        setExpandedId(null)
        setIsNew(false)
        setDraft(emptyDraft())
        setFormError(null)
      }

      const openEditor = function (rule) {
        setDraft(ruleToDraft(rule))
        setIsNew(false)
        setExpandedId(rule.id)
        setFormError(null)
      }

      const startNew = function () {
        setDraft(emptyDraft())
        setIsNew(true)
        setExpandedId(NEW_EDITOR_ID)
        setFormError(null)
      }

      const setField = function (key, value) {
        setDraft(function (prev) { return Object.assign({}, prev, { [key]: value }) })
      }

      const toggleRule = function (rule) {
        if (busy) return
        const next = Object.assign({}, rule, { enabled: !(rule.enabled !== false) })
        api({ op: 'upsert', rule: toPayload(next) }).then(function (res) {
          if (res && res.ok && expandedId === rule.id) {
            setDraft(function (prev) { return Object.assign({}, prev, { enabled: next.enabled }) })
          }
        })
      }

      const saveDraft = function () {
        const problem = validateDraft(draft, isNew)
        if (problem) {
          setFormError(problem)
          return
        }
        if (isNew && data.rules.some(function (rule) { return rule.id === draft.id.trim() })) {
          setFormError('规则 id 已存在，请使用其他 id。')
          return
        }
        setFormError(null)
        const payload = Object.assign({}, draft, {
          id: isNew ? draft.id.trim() : draft.id,
          condition: parseLines(draft.condition),
          globs: parseLines(draft.globs),
        })
        api({ op: 'upsert', rule: toPayload(payload) }).then(function (res) {
          if (res && res.ok) closeEditor()
        })
      }

      const removeRule = function (rule) {
        const isBundled = !!rule.bundled
        const msg = isBundled
          ? '删除内置规则「' + rule.id + '」？该规则将被停用（仍显示在列表中），可通过恢复默认操作恢复。'
          : '删除规则「' + rule.id + '」？此操作不可恢复。'
        if (!window.confirm(msg)) return
        api({ op: 'remove', id: rule.id }).then(function (res) {
          if (res && res.ok && expandedId === rule.id) closeEditor()
        })
      }

      const resetRule = function (rule) {
        const msg = rule.custom
          ? '恢复默认将删除自定义规则「' + rule.id + '」，确定继续？'
          : '恢复规则「' + rule.id + '」的内置原版？你的本地覆盖修改将被丢弃。'
        if (!window.confirm(msg)) return
        api({ op: 'reset', id: rule.id }).then(function (res) {
          if (res && res.ok && expandedId === rule.id) closeEditor()
        })
      }

      if (!data) {
        return React.createElement('div', { className: 'ts-set' },
          React.createElement('div', { className: error ? 'ts-set-err' : 'ts-set-ok' }, error || '加载中…'),
          error ? React.createElement('button', { type: 'button', className: 'ts-set-btn', onClick: load }, '刷新') : null,
        )
      }

      const counts = data.counts || { total: 0, enabled: 0, blocking: 0, custom: 0 }
      const warnings = Array.isArray(data.warnings) ? data.warnings : []
      const rules = (Array.isArray(data.rules) ? data.rules : []).slice().sort(function (a, b) {
        return String(a && a.id || '').localeCompare(String(b && b.id || ''))
      })

      const renderForm = function (baseRule) {
        const showReset = !isNew && baseRule && (baseRule.overridden || baseRule.custom)
        return React.createElement('div', { className: 'ts-form' },
          React.createElement('div', { className: 'ts-field' },
            React.createElement('span', { className: 'ts-label' }, '规则 id'),
            React.createElement('input', {
              className: 'ts-input',
              value: draft.id,
              readOnly: !isNew,
              placeholder: '小写字母、数字与连字符，例如 my-rule',
              onChange: function (e) { setField('id', e.target.value) },
            }),
            isNew ? null : React.createElement('span', { className: 'ts-hint' }, '已有规则的 id 不可修改。'),
          ),
          React.createElement('div', { className: 'ts-field' },
            React.createElement('span', { className: 'ts-label' }, '描述'),
            React.createElement('input', {
              className: 'ts-input',
              value: draft.description,
              placeholder: '一句话说明这条规则拦什么',
              onChange: function (e) { setField('description', e.target.value) },
            }),
          ),
          React.createElement('div', { className: 'ts-field' },
            React.createElement('span', { className: 'ts-label' }, '作用域 scope'),
            React.createElement('input', {
              className: 'ts-input',
              value: draft.scope,
              placeholder: '例如 workspace / 全局',
              onChange: function (e) { setField('scope', e.target.value) },
            }),
          ),
          React.createElement('div', { className: 'ts-field' },
            React.createElement('span', { className: 'ts-label' }, '命中条件 condition（每行一条正则）'),
            React.createElement('textarea', {
              className: 'ts-textarea',
              value: draft.condition,
              placeholder: '每行一条正则表达式，可用 (?i) (?m) (?s) (?u) (?x) 内联标志',
              onChange: function (e) { setField('condition', e.target.value) },
            }),
            React.createElement('span', { className: 'ts-hint' }, '行首的 (?i)/(?m)/(?s)/(?u)/(?x) 及组合会原样保留并交给服务端判定。'),
          ),
          React.createElement('div', { className: 'ts-field' },
            React.createElement('span', { className: 'ts-label' }, '文件范围 globs（每行一条）'),
            React.createElement('textarea', {
              className: 'ts-textarea',
              value: draft.globs,
              placeholder: '每行一个 glob 模式',
              onChange: function (e) { setField('globs', e.target.value) },
            }),
          ),
          React.createElement('div', { className: 'ts-grid2' },
            React.createElement('div', { className: 'ts-field' },
              React.createElement('span', { className: 'ts-label' }, '中断模式 interruptMode'),
              React.createElement('select', {
                className: 'ts-input',
                value: draft.interruptMode,
                onChange: function (e) { setField('interruptMode', e.target.value) },
              }, INTERRUPT_OPTIONS.map(function (opt) {
                return React.createElement('option', { key: opt.value, value: opt.value }, opt.label)
              })),
            ),
            React.createElement('div', { className: 'ts-field' },
              React.createElement('span', { className: 'ts-label' }, '重复模式 repeatMode'),
              React.createElement('select', {
                className: 'ts-input',
                value: draft.repeatMode,
                onChange: function (e) { setField('repeatMode', e.target.value) },
              }, REPEAT_OPTIONS.map(function (opt) {
                return React.createElement('option', { key: opt.value, value: opt.value }, opt.label)
              })),
            ),
          ),
          React.createElement('div', { className: 'ts-field' },
            React.createElement('span', { className: 'ts-label' }, '提醒正文 body'),
            React.createElement('textarea', {
              className: 'ts-textarea',
              value: draft.body,
              placeholder: '命中时展示给用户的提醒内容',
              onChange: function (e) { setField('body', e.target.value) },
            }),
          ),
          formError ? React.createElement('p', { className: 'ts-formerr' }, formError) : null,
          React.createElement('div', { className: 'ts-foot' },
            React.createElement('button', {
              type: 'button', className: 'ts-set-btn ts-set-btn-primary', disabled: busy,
              onClick: saveDraft,
            }, '保存'),
            !isNew && baseRule ? React.createElement('button', {
              type: 'button', className: 'ts-set-btn ts-set-btn-danger', disabled: busy,
              onClick: function () { removeRule(baseRule) },
            }, '删除') : null,
            showReset ? React.createElement('button', {
              type: 'button', className: 'ts-set-btn', disabled: busy,
              onClick: function () { resetRule(baseRule) },
            }, '恢复默认') : null,
            React.createElement('button', {
              type: 'button', className: 'ts-set-btn', disabled: busy,
              onClick: closeEditor,
            }, '取消'),
            !isNew && baseRule && baseRule.bundled ? React.createElement('span', { className: 'ts-hint' },
              '内置规则删除后会停用并保留在列表中，可通过恢复默认操作恢复。') : null,
          ),
        )
      }

      return React.createElement('div', { className: 'ts-set' },
        React.createElement('h3', { className: 'ts-set-title' }, 'TTSR 规则'),
        React.createElement('p', { className: 'ts-set-intro' },
          '管理 TTSR（工具调用安全提醒）规则：命中 condition 的工具调用可被拦截（interruptMode=always）或放行并注入提醒（interruptMode=never）。修改即时生效（热更新）。'),

        // ---- 统计 + 操作 ----
        React.createElement('div', { className: 'ts-set-bar' },
          React.createElement('span', { className: 'ts-stat' }, '总条数', React.createElement('b', null, String(counts.total || 0))),
          React.createElement('span', { className: 'ts-stat' }, '启用', React.createElement('b', null, String(counts.enabled || 0))),
          React.createElement('span', { className: 'ts-stat' }, '拦截', React.createElement('b', null, String(counts.blocking || 0))),
          React.createElement('span', { className: 'ts-stat' }, '自定义', React.createElement('b', null, String(counts.custom || 0))),
          React.createElement('span', { className: 'ts-spacer' }),
          React.createElement('button', {
            type: 'button', className: 'ts-set-btn ts-set-btn-primary', disabled: busy,
            onClick: startNew,
          }, '新增规则'),
          React.createElement('button', {
            type: 'button', className: 'ts-set-btn', disabled: busy,
            onClick: load,
          }, '刷新'),
        ),

        warnings.length > 0
          ? React.createElement('div', { className: 'ts-set-warn' }, warnings.join('；'))
          : null,
        data.storePath ? React.createElement('p', { className: 'ts-set-meta' }, '规则库：' + data.storePath) : null,
        error ? React.createElement('p', { className: 'ts-set-err' }, error) : null,
        feedback
          ? React.createElement('div', { className: feedback.ok ? 'ts-set-ok' : 'ts-set-err' }, feedback.msg)
          : null,

        // ---- 新增规则表单 ----
        isNew && expandedId === NEW_EDITOR_ID
          ? React.createElement('div', { className: 'ts-set-card' },
              React.createElement('div', { className: 'ts-set-card-title' }, '新增规则'),
              renderForm(null),
            )
          : null,

        // ---- 规则列表 ----
        rules.length === 0
          ? React.createElement('div', { className: 'ts-set-empty' }, '暂无规则')
          : React.createElement('div', { className: 'ts-list' }, rules.map(function (rule) {
              const open = expandedId === rule.id
              return React.createElement('div', {
                className: 'ts-item-wrap' + (open ? ' ts-item-wrap-open' : ''),
                key: rule.id,
              },
                React.createElement('div', { className: 'ts-item' },
                  React.createElement(Switch, {
                    on: rule.enabled !== false,
                    disabled: busy,
                    label: (rule.enabled !== false ? '停用 ' : '启用 ') + rule.id,
                    onClick: function () { toggleRule(rule) },
                  }),
                  React.createElement('span', { className: 'ts-item-id' }, rule.id),
                  rule.description ? React.createElement('span', { className: 'ts-item-desc', title: rule.description }, rule.description) : null,
                  modeBadge(rule),
                  sourceBadge(rule),
                  React.createElement('span', { className: 'ts-spacer' }),
                  React.createElement('button', {
                    type: 'button',
                    className: 'ts-expand',
                    title: open ? '收起' : '编辑',
                    'aria-expanded': open ? 'true' : 'false',
                    'aria-label': (open ? '收起 ' : '展开编辑 ') + rule.id,
                    onClick: function () { if (open) closeEditor(); else openEditor(rule) },
                  }, open ? '▾' : '▸'),
                ),
                open ? renderForm(rule) : null,
              )
            })),
      )
    }

    const plugin = {
      inject: [],
      async apply(ctx) {
        const slots = ctx.get('slots')
        if (slots === undefined) return

        let styleEl = null
        try {
          styleEl = document.createElement('style')
          styleEl.setAttribute('data-plugin-css', 'dsh-ttsr')
          styleEl.textContent = CSS
          document.head.appendChild(styleEl)
        } catch (e) {
          console.error('[dsh-ttsr] 注入样式失败：' + String((e && e.message) || e))
        }
        ctx.effect(() => {
          return () => {
            if (styleEl && styleEl.parentNode) {
              try { styleEl.parentNode.removeChild(styleEl) } catch (e) {}
            }
          }
        })

        // 设置页：TTSR 规则管理（settings.section）
        slots.inject('settings.section', function () {
          return slots.register(
            { name: 'settings.section', id: 'dsh-ttsr.settings', order: 61, label: 'TTSR 规则' },
            function (props) { return React.createElement(TtsrRulesSettings, { slotsProps: props }) },
          )
        })
      },
    }

    exports.default = plugin
    exports.apply = plugin.apply
    exports.inject = plugin.inject
    return module.exports
  },
})