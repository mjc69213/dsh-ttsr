---
description: 禁止 @CrossOrigin("*") 这类全放开跨域；按环境白名单
condition:
  - '(?i)@CrossOrigin[^\n]{0,60}"\*"'
  - '(?i)setAllowedOrigins\s*\([^)]*"\*"'
  - '(?i)allowedOriginPatterns\s*\([^)]*"\*"'
  - '(?i)allowedOrigins\s*\([^)]*"\*"'
scope: 'tool:edit(*.java), tool:write(*.java)'
interruptMode: never
repeatMode: after-gap
---

跨域只按环境白名单放开，不用 `*`。

- 开发环境在配置里列具体地址（如 `http://localhost:5173`）；生产用网关/Nginx 统一处理。
- `allowCredentials(true)` 与 `*` 组合会被浏览器直接拒绝，且属安全隐患。
- Spring Security 的 `setAllowedOrigins`/`allowedOriginPatterns` 与 `WebMvcConfigurer` 的 `allowedOrigins("*")` 同样按全放开处理。
- 权限只控制入口展示，授权由后端校验；生产接口必须鉴权。