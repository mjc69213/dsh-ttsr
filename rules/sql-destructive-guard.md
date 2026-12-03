---
description: 执行破坏性 SQL 与 Redis 清库一律先确认
condition:
  - '(?i)\bDROP\s+(TABLE|DATABASE|SCHEMA|INDEX|VIEW|PROCEDURE|FUNCTION|TRIGGER|SEQUENCE)\b'
  - '(?i)\bTRUNCATE\s+TABLE\b'
  - '(?i)\bTRUNCATE\s+(?!TABLE\b)[A-Za-z0-9_`".]+\s*(?:;|\n|$|["''])'
  - '(?i)\bDELETE\s+FROM\b(?![^;]{0,400}?\bWHERE\b)'
  - '(?i)\bALTER\s+TABLE\b[^\n]*\bDROP\b'
  - '(?i)\bUPDATE\s+[A-Za-z0-9_`".]+\s+SET\b(?![^;]{0,400}?\bWHERE\b)'
  - '(?i)\b(UPDATE|DELETE)\b[^;]{0,200}?\bWHERE\s+1\s*=\s*1\b'
  - '(?i)\bFLUSH(ALL|DB)\b'
scope: 'tool:bash'
interruptMode: always
repeatMode: always
---

破坏性 SQL/Redis 只在**执行**时阻断：先给语句原文、影响范围、回滚方案，等用户确认后再跑。

- 覆盖 shell 以及通过 shell 调用的数据库/Redis 客户端（SQL 脚本、`redis-cli` 等）。
- 无 `WHERE` 的 `UPDATE`/`DELETE` 按整条语句判断（以 `;` 截断，允许 `WHERE` 换行）；`WHERE 1=1` 只对 `UPDATE`/`DELETE` 算恒真，`SELECT` 里不拦。
- 迁移/回滚脚本未审阅不得直接执行；禁止经 SSH/RDP 在远端删数据或重启。
- 裸 `TRUNCATE <表>`（MySQL）与 `DROP INDEX/VIEW/PROCEDURE` 同样按破坏性处理。
- 通过数据库 MCP 或 GUI 客户端执行时，同样遵守本规则。
- 写/改 SQL 文件不归本规则（见 sql-destructive-write，仅提醒）；Java/Vue 里出现 SQL 字符串归 java-wrapper-sql-evasion 管。