---
description: 前端 ID 全链路按字符串，禁止 parseInt/Number 转 ID
condition:
  - '(?i)parseInt\s*\([^\n]{0,40}\b(id|ID)\b'
  - 'parseInt\s*\([^\n]{0,40}\b\w*Id\b'
  - '(?i)\bNumber\s*\([^\n]{0,20}\b(id|ID)\b'
  - '\bNumber\s*\([^\n]{0,20}\b\w*Id\b'
scope: 'tool:edit(*.{js,mjs,cjs,ts,tsx,jsx,vue}), tool:write(*.{js,mjs,cjs,ts,tsx,jsx,vue})'
interruptMode: never
repeatMode: after-gap
---

ID 一律当字符串传递：后端 `Long` 超过 2^53 前端会丢精度。

- 比较、传参、URL 拼接都保持字符串，不做 `parseInt(row.id)`、`Number(x.id)`。
- 后端 JSON 序列化 Long 为字符串，前端类型声明同步为 `string`。
- 需要数值运算的是业务字段，不是主键。
- `parseInt`/`Number` 对 `id`、`row.id`、`userId`、`orderId` 等主键形态都提醒；业务计数字段（`count`、`total`）不在此列。