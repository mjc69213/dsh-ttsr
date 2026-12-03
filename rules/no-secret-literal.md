---
description: 密钥/令牌/私钥不入代码、命令、日志或回复（占位符除外）
condition:
  - '\bsk-(proj-)?(?!x{8,}|\.{3}|<|\$\{)[A-Za-z0-9_-]{16,}'
  - '\bghp_[A-Za-z0-9]{20,}'
  - '\bgithub_pat_[A-Za-z0-9_]{20,}'
  - '\bAKIA[0-9A-Z]{16}\b'
  - '\bxox[baprs]-[A-Za-z0-9-]{10,}'
  - '-----BEGIN [A-Z ]*PRIVATE KEY-----'
  - '(?i)(api[_-]?key|access[_-]?token|secret)\s*[:=]\s*["''](?!(?:x{8,}|<|\$\{|your|\.{3}|\*{3}|REDACTED|CHANGEME))([A-Za-z0-9_\-]{24,})["'']'
scope: 'tool:write, tool:edit, tool:bash, text'
interruptMode: never
repeatMode: after-gap
---

密钥只走环境变量/密钥管理，不落代码、脚本、命令、日志或回复正文。

- 用占位符：`${OPENAI_API_KEY}`、`os.environ["..."]`、`$env:...`。
- 回复里需要展示配置时，打码到前 4 位 + 长度，不要整串贴出。
- 发现已泄露：先 `rotate` 再改代码；不要只删掉那一行。
- `.env` 内容不得复制进对话、日志或提交；也不要整篇打印。
- 本规则只看字面量形态，读取 `.env` 到变量、使用 `.env.example` 是允许的。
- 占位符形态（`sk-xxxx…`、`${…}`、`<your-key>`、`your_api_key…`、`REDACTED`、`CHANGEME`）不触发；真实密钥仍提醒。