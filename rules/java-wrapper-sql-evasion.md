---
description: Java 里用 Wrapper 拼接或整段 SQL 字符串绕过注解铁律
condition:
  - '(?i)\.(last|apply|inSql|notInSql|exists|having)\s*\(\s*"[^"]{0,200}\b(select|insert|update|delete|from|where)\b'
  - '(?i)"\s*(select\s+[^"]{0,200}\sfrom|delete\s+from|update\s+\w+\s+set|insert\s+into)\b'
scope: 'tool:edit(*.java), tool:write(*.java)'
interruptMode: always
repeatMode: always
---

SQL 不进 Java 代码文本，注解和字符串都不进。

- `wrapper.last()` / `apply()` / `inSql()` / `exists()` / `having()` 里拼 SQL 片段＝绕过铁律，改走 Lambda Wrapper 的 `eq/like/in/orderBy` 等 API。
- 整段 SQL 放进字符串（含格式化拼接）同样禁止；复杂查询进 XML mapper。
- 例外：注释或文档里引用 SQL 说明问题——这时确认"仅注释"，不要写成可执行字符串。