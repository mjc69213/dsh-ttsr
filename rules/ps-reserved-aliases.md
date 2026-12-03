---
description: PowerShell 函数名避开 kill/rm/ls/cat/gc/where/curl 等既有别名
condition:
  - '(?m)^\s*function\s+(kill|rm|ls|cat|gc|where|curl)\b'
scope: 'tool:edit(*.ps1), tool:write(*.ps1)'
interruptMode: never
repeatMode: after-gap
---

PowerShell 函数名要避开已有别名（Alias 会静默接管，调用结果不是你以为的那个函数）。

`kill`、`rm`、`ls`、`cat`、`gc`、`where`、`curl` 等一律改名，例如 `Remove-ThingSafe`，或加项目前缀。