---
description: 内联命令的 command 字段里同时出现中文与管道时禁止，中文长命令落盘 .ps1 带 BOM
# 判定必须限定在 command 字段：TTSR 匹配的是工具参数 JSON，而 `i`(intent) 按规范就是中文，
# 不限定字段会让每条 bash 调用误报。两个方向各一条，条件之间是 OR。
condition:
  - '"command"\s*:\s*"(?:[^"\\]|\\.)*[\u4e00-\u9fff](?:[^"\\]|\\.)*\|'
  - '"command"\s*:\s*"(?:[^"\\]|\\.)*\|(?:[^"\\]|\\.)*[\u4e00-\u9fff]'
scope: 'tool:bash'
interruptMode: never
repeatMode: after-gap
---

`command` 里同时含中文与 `|` 的内联命令会被传输编码搞乱，报带乱码的 ParserError（与 BOM 无关）。这类命令落盘 `.ps1`（带 BOM）再执行。

- 注释用英文；纯中文、无管道的内联命令实测在 bash 通道无害，不在本规则内。
- 路径用单引号，别用反引号绕过引号——反引号会吃掉闭合引号，把字符串续到下一行当成管道。
- 报 `ParserError` 且行号错位、文本看不出缺陷 → 先怀疑编码，别重构逻辑。