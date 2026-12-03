---
description: 禁止下载即执行（iwr|iex、curl|bash）与非本项目 taskkill
condition:
  - 'iwr[^\n|]*\|\s*iex'
  - 'Invoke-WebRequest[^\n|]*\|\s*iex'
  - 'Invoke-Expression'
  - '(?i)\biex\s*\(\s*(irm|iwr|invoke-webrequest|invoke-restmethod)'
  - '(?i)\bcurl[^|\n]*\|\s*(sudo\s+)?(ba|z|k|da)?sh\b'
  - '(?i)\bwget[^|\n]*\|\s*(sudo\s+)?(ba|z|k|da)?sh\b'
  - '(?i)taskkill[^\n]*/f'
scope: 'tool:bash'
interruptMode: always
repeatMode: always
---

禁止执行从网上下载后未审阅的脚本：`iwr … | iex`、`iex (irm …)`、`curl … | bash`、`wget … | sh` 一律禁止。

- 需要执行远端脚本时：先 `curl -o` 落盘，用 read 逐行审阅，说明用途与影响，再本地执行。
- 不强杀（`taskkill /f`）不属于本项目的进程；不在后台常驻进程。温和结束或查询进程列表仍须说明归属。
- 需要停进程时先核实 PID 归属并说明；需要长驻服务时用受监督的方式并在任务结束说明如何停。