# dsh-ttsr

**Time Traveling Stream Rules** — a rule engine for DeepSeek Harness that checks tool calls and displays rule notices or blocks matching calls. Rules can be managed in Settings and changes take effect on the next tool call.

## Install

```sh
dsh plugin --profile <profile> add github:mjc69213/dsh-ttsr
```

Point `rulesDir` / `rulesDirs` at your own directory to override or extend the bundled set (see [Configuration](#configuration)); a configured rule file with the same name shadows the bundled one. For per-rule changes without touching files, use the **settings page** described below.

Each rule file is YAML front-matter plus a markdown body:

```yaml
---
description: 破坏性 SQL 落地前需确认
condition:            # regex list, OR semantics — checked against the tool call arguments
  - '(?i)\bDROP\s+TABLE\b'
scope: 'tool:edit(*.{sql,xml}), tool:write(*.{sql,xml})'
globs:                # optional path restriction, e.g. '**/secrets/*.env'
interruptMode: always # always = block the call; never = allow + inject an advisory notice
repeatMode: after-gap # always = every hit; after-gap = once until a non-matching call resets
---
正文会作为 deny 原因 / 提醒注入给模型。
```

## What it does

1. On every tool call, `tools/pre-execute` matches the rules against the call.
2. **interruptMode: always** → the call is **denied**; the rule body is returned to the model as the deny reason.
3. **interruptMode: never** → the call runs; the rule body is injected as an **advisory user message** (`tools/post-execute` → `additionalContexts`), so the model sees it on its next step.
4. `repeatMode: after-gap` rules fire once per agent session and stay quiet until a call that does *not* match them resets the suppression.
5. The effective rule library (bundled `rules/` + user overrides) is **reloaded before every tool call** by a stat-only signature check, so a settings-page edit or an edited rule file takes effect on the next call in every running session. `config` itself is read once at startup, so `cordis.patch.yml` changes still need a Host restart.

## Settings page

The plugin registers **设置 → TTSR 规则** (`settings.section`, order 61) with the same interaction shape as the auto-approval black/white list:

- list all effective rules with counts (total / enabled / blocking / custom), a source badge (内置、内置已覆盖、自定义), and a blocking/advisory badge;
- toggle any rule, edit every rule field, add a custom rule, or delete one — no Host restart, the next tool call sees the change;
- **恢复默认** drops an override or removes a custom rule, returning to the bundled copy.

`client.js` serves the page; the data contract is `GET/POST /api/ttsr/rules` (`op: upsert | remove | reset`). Bundled Markdown files are never rewritten: user changes are stored as overrides in `~/.dsh/ttsr/rules.json`, with an entry keyed by rule id overriding fields of the same-id bundled rule. `remove` on a bundled rule writes `enabled: false` (the rule remains visible and restorable), while `remove` on a custom rule deletes it.

## Rule library

[`rules/`](rules) contains the bundled starter rules. Review and adjust them for your environment in Settings. Custom rule directories can be configured with `rulesDirs`.

## Matching semantics

- `write` → conditions match **`content` only** (the path never enters the match text — use `globs` for path control).
- everything else (`pwsh` / `win_bash` / `edit` / MCP tools) → conditions match **`JSON.stringify(arguments)`**, so anchors like `"command":` or `"connection":` work as-is.
- Leading inline flags `(?i)`, `(?m)`, `(?s)` are supported; `(?u)`/`(?x)` are ignored.
- `globs` support `*`, `**`, `?`, `{a,b}`, `[...]`; paths are compared case-insensitively with `/` separators.
- A rule with `globs` but no extractable path never fires (conservative).

## Tool-name mapping

omp tool names → DSH tool names:

| rule scope | DSH tool |
|---|---|
| `bash` | `pwsh`, `win_bash`, `terminal`, `shell` |
| `todo` | `todo_write` (note: `todo_write` takes a full `todos` array, so `no-scope-narrow`'s `"op":"rm"` condition never matches) |
| `write` / `edit` / `read` | same names |
| `mcp__magpie_<server>_<tool>` | proxied `mcp__magpie__call_tool` with `{name:"<server>__<tool>"}` — matched automatically, and the proxy's **inner** `arguments` are what the conditions see (same match text omp gets) |
| `mcp__magpie_web_search_web_fetch` | also matches the native `web_fetch` / `read_page` tools |

Extra mappings: add `toolAliases` in the patch config.

## Configuration (`cordis.patch.yml`)

```yaml
- insert:
    - id: ttsr
      name: 'dsh-ttsr'
      config:
        rulesDirs:                        # optional; checked BEFORE rules/, first match on an id wins
          - '~/.omp/agent/rules'          # keep omp's live library authoritative
          - 'D:/shared/agent-rules'
        rulesDir: '~/.omp/agent/rules'    # single-directory shorthand for rulesDirs
        useBundledRules: false            # ignore the bundled rules/ entirely
        disabledRules: ['dangerous-system-commands', 'ps-inline-ascii']
        userStorePath: '~/.dsh/ttsr/rules.json'   # settings-page overrides (default shown)
        toolAliases:
          bash: ['pwsh', 'win_bash']
```

## Known deviations from omp

- **`astCondition` is ignored.** No JS AST matcher ships with DSH; rules that declare one still run on their `condition` regex (the file's own fallback) and warn once at startup. `java-no-annotation-sql` therefore can fire on annotation SQL inside comments/strings.
- **`scope: text` / `thinking` is inert** — DSH has no pre-turn text gate. Rules relying only on them warn at startup; both shipped text-scope rules (`no-secret-literal`, `stop-patching-structural-failure`) also declare tool scopes and remain enforced there.
- **`interruptMode: always` denies the single call and the turn continues** (omp aborts and discards the whole turn). Deny reasons carry the same body, so the model steers the same way.
- **`scope: text` matches cost no extra turn here** — advisory notices ride the tool result as `additionalContexts`, not a follow-up turn.
- Argument-key drift: rules whose conditions anchor on an omp-only argument field (e.g. todo `"op"`) never fire under DSH's schema — that fails open silently, so audit such rules when a tool's schema differs.

## Testing

Run `npm test` from the repository to check the parser, settings API, override store, and hot reload.

The plugin has no runtime dependencies. See [LICENSE](LICENSE) and [NOTICE](NOTICE) for attribution.