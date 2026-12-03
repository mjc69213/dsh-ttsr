---
description: 写入用户常用目录的直系文件前先确认不覆盖原件（按路径触发，覆盖 write）
# write 的 matcherDigest 只返回 content，路径不进匹配文本，所以路径判定只能走 globs。
condition:
  - '(?s)[\s\S]*'
globs:
  - '**/Downloads/*.{md,txt,json,csv,html,ps1,py,xlsx,pdf,docx,pptx,png,jpg}'
  - '**/Desktop/*.{md,txt,json,csv,html,ps1,py,xlsx,pdf,docx,pptx,png,jpg}'
  - '**/Documents/*.{md,txt,json,csv,html,ps1,py,xlsx,pdf,docx,pptx,png,jpg}'
  - '**/OneDrive/*.{md,txt,json,csv,html,ps1,py,xlsx,pdf,docx,pptx,png,jpg}'
scope: 'tool:write'
interruptMode: never
repeatMode: after-gap
---

写入用户常用目录（Downloads、Desktop、Documents、OneDrive）的直系文件前，先确认目标不是既有原件。

- 输入输出同扩展名时必须加可区分后缀，或先备份原件再写。
- 最终交付件放源文件同目录、同名时不加后缀；临时件放临时目录，备份放独立的日期目录并写清单。
- `*` 不跨 `/`，所以上述目录的子目录内正常写入不触发本规则。
- 执行 `write` 前先 `Test-Path`/`Get-Item` 目标：存在则先备份或改用可区分后缀，不存在才直接写。
- 本规则只能事后提醒（`write` 的匹配文本里没有路径，无法在执行前判定）：落点必须在写之前定清楚，别依赖它兜底。