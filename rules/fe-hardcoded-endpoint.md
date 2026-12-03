---
description: 前端接口地址必须读配置，禁止写死 host 或绝对 URL
condition:
  - '(baseURL|baseUrl|apiBase|API_BASE|BASE_URL)\s*[:=]\s*["'']https?://[^"'']+'
  - 'axios\.(get|post|put|delete|request)\s*\(\s*["'']https?://'
  - 'fetch\s*\(\s*["'']https?://'
scope: 'tool:edit(*.{js,mjs,cjs,ts,tsx,jsx,vue}), tool:write(*.{js,mjs,cjs,ts,tsx,jsx,vue})'
interruptMode: never
repeatMode: after-gap
---

业务请求复用项目的 HTTP 客户端，接口地址读配置。

- 只写相对路径（`/api/user/list`），主机与端口来自 `baseURL`/环境变量；本地联调地址放 `.env.local`，不进源码。源码里写死任何绝对地址（含 localhost/127.0.0.1）都会提醒，开发配置除外。
- 页面不直接 `fetch`/`axios` 绝对地址；跨环境差异用配置，不用条件分支写死 IP。
- 改接口路径时同步核对调用方与代理/网关配置。
- 命中后：改成相对路径 + 配置来源。确为对外服务地址（第三方回调、示例页、文档站）时说明用途即可继续，不必强行改写——本规则只提醒，不丢弃本轮。