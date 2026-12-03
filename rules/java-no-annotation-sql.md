---
description: Java 数据访问禁止在 @Select/@Insert/@Update/@Delete 及 *Provider 注解中承载 SQL
condition:
  - '@Select\s*\('
  - '@Insert\s*\('
  - '@Update\s*\('
  - '@Delete\s*\('
  - '@SelectProvider\s*\('
  - '@InsertProvider\s*\('
  - '@UpdateProvider\s*\('
  - '@DeleteProvider\s*\('
scope: 'tool:edit(*.java), tool:write(*.java)'
interruptMode: always
repeatMode: always
---

项目规范：注解里不承载 SQL，SQL Provider 也算。

- 查询/写入走 MyBatis-Plus：`IService`/`ServiceImpl`（Mapper 继承 `BaseMapper`），条件用 `QueryWrapper`/`LambdaQueryWrapper`。
- 多表关联或复杂 SQL 进 XML mapper，不得因为复杂就改回注解 SQL，也不得用 `@SelectProvider` 绕过。
- 例外：无。确有非 CRUD 原生 SQL 时，先向用户说明并取得同意。