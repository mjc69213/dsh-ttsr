---
description: 日志/控制台输出不得带密码、令牌、证件号、手机号等敏感字段
condition:
  - '(?i)(?:log|logger|LOG|LOGGER|System\.(?:out|err))\.(?:trace|debug|info|warn|error|fatal|print|printf)[^\n]{0,160}\b(password|passwd|pwd|token|secret|accesskey|idcard|mobile|phone)\b\s*[=:)]'
  - '(?i)(?:log|logger|LOG|LOGGER|System\.(?:out|err))\.(?:trace|debug|info|warn|error|fatal|print|printf)[^\n]{0,200}\b(getPassword|getToken|getSecret|getPwd|getMobile|getIdCard)\s*\('
scope: 'tool:edit(*.java), tool:write(*.java)'
interruptMode: never
repeatMode: after-gap
---

敏感数据不得进入响应、日志或注释。

- 日志只打 ID、状态、耗时等非敏感值；需要排查用户时打脱敏标识（后四位、哈希前缀）。
- 不要把 `getPassword()`/`getToken()` 之类的结果直接塞进日志或异常消息。
- 异常信息不得回传堆栈或 SQL 原文到前端；错误码 + 提示语即可。
- 核对本次新增/改动的打印语句是否含口令、令牌、证件号、手机号、密钥。
- `LOG`/`LOGGER`/`logger` 与 `System.out.printf` 同样适用；本规则只提醒，不阻断。