---
description: 禁止用空 Wrapper 执行 update/delete（未限定范围）
condition:
  - '(?i)\.(delete|remove|update)\s*\([^;\n]{0,120}new\s+\w*Wrapper\s*(<[^>]*>)?\s*\(\s*\)(?![^;\n]{0,40}\.\s*(eq|ne|in|notIn|gt|ge|lt|le|like|between|isNull|isNotNull|orderBy|last|apply|and|or)\s*\()'
scope: 'tool:edit(*.java), tool:write(*.java)'
interruptMode: always
repeatMode: always
---

更新与删除必须限定范围：空 `Wrapper` 等于全表操作。

- 至少给出主键或等值条件（`eq(Entity::getId, id)`、`lambdaQuery().eq(...)`）。
- 行内链式 `new LambdaUpdateWrapper<T>().eq(...)` 视为已限定，不拦。
- 批量操作要么显式列出 ID 集合，要么在 Service 层明确"全表"语义并说明原因。
- 多步写操作由 Service 明确事务边界；关联筛选/排序影响结果时在分页前完成，并核对总数与稳定排序。