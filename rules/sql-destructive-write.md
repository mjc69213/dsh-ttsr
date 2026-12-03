---
description: 写/改含 DROP/TRUNCATE/无 WHERE 写/恒真条件的 SQL 时做提醒（不阻断）
condition:
  - '(?i)\bDROP\s+(TABLE|DATABASE|SCHEMA|INDEX|VIEW|PROCEDURE|FUNCTION|TRIGGER|SEQUENCE)\b'
  - '(?i)\bTRUNCATE\s+TABLE\b'
  - '(?i)\bTRUNCATE\s+(?!TABLE\b)[A-Za-z0-9_`".]+\s*(?:;|\n|$|["''])'
  - '(?i)\bDELETE\s+FROM\b(?![^;]{0,400}?\bWHERE\b)'
  - '(?i)\bALTER\s+TABLE\b[^\n]*\bDROP\b'
  - '(?i)\bUPDATE\s+[A-Za-z0-9_`".]+\s+SET\b(?![^;]{0,400}?\bWHERE\b)'
  - '(?i)\b(UPDATE|DELETE)\b[^;]{0,200}?\bWHERE\s+1\s*=\s*1\b'
scope: 'tool:edit(*.{sql,xml}), tool:write(*.{sql,xml})'
interruptMode: never
repeatMode: after-gap
---

正在写/改破坏性 SQL。落地前确认三点：

- 这是用户要求的改动，且语句带限定条件（`WHERE`、具体表名），不是占位符或恒真条件。
- 有回滚语句或备份（迁移前备份并验证可恢复）。
- 审阅过的迁移脚本才允许执行；执行走测试库或经用户批准。

无 `WHERE` 的判断按整条语句（以 `;` 截断，`WHERE` 换行仍算有）；`WHERE 1=1` 只在 `UPDATE`/`DELETE` 时提醒。裸 `TRUNCATE <表>`（MySQL）与 `DROP INDEX/VIEW/PROCEDURE` 同样提醒。若只是阅读/引用该脚本，说明"仅阅读"即可。Java/Vue 里出现 SQL 字符串归 java-wrapper-sql-evasion 管；执行时硬拦见 `sql-destructive-guard`。