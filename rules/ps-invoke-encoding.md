---
description: PS 5.1 调本地 HTTP 传/收中文禁用 Invoke-RestMethod/WebClient，须字节收发（纯下载除外）
condition:
  - 'Invoke-RestMethod(?![\s\S]{0,200}-OutFile)'
  - 'WebClient(?![\s\S]{0,120}DownloadFile)'
  - 'Invoke-WebRequest(?![\s\S]{0,200}(-OutFile|RawContentStream))'
scope: 'tool:bash, tool:edit(*.ps1), tool:write(*.ps1)'
interruptMode: never
repeatMode: after-gap
---

PS 5.1 调本地 HTTP API 传/收中文有两件必做事：

- 请求体：`[Text.Encoding]::UTF8.GetBytes($json)` 发字节，`ContentType 'application/json; charset=utf-8'`。
- 响应：`RawContentStream.ToArray()` 经 `UTF8.GetString` 解码后再 `ConvertFrom-Json`。

直接 `Invoke-RestMethod` / `WebClient` 在响应缺 charset 时按 Latin-1 解码，中文变 `å¼æº` 并污染下游 JSON。纯文件下载（`-OutFile`、`DownloadFile`）不涉及解析，不在本规则内。另：`.ps1` 一律带 BOM 落盘；ParserError 行号错位且看不出缺陷时先怀疑编码，别重构逻辑。