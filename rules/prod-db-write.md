---
description: 对 prod/生产 连接或库执行写操作一律先停，等用户确认
condition:
  - '(?i)"(connection|connectionName|database|schema|url)"\s*:\s*"[^"]*(prod|production|生产|线上)'
  - '(?i)\bUSE\s+(prod|production|生产|线上)\b'
scope: 'tool:bash'
interruptMode: always
repeatMode: always
---

线上库零写操作：即使声称"只读测试"也不允许。

- 命中后先停下，给出连接名/库名、语句原文、影响范围与回滚方案，等用户确认。
- 迁移/回滚脚本未经审阅不得执行；DDL 走测试库或经用户批准。
- 只认连接/库/schema/url 字段值或显式 `USE` 语句里的 prod/生产/线上；SQL 注释、表名或普通文本里的同词不再触发。
- 表名列名里的 `prod` 子串（如 `product`、`prod_report`）不触发；误报时说明"非线上库"并继续。
- 通过数据库 MCP、GUI 客户端等非 shell 入口执行时，同样遵守本规则。