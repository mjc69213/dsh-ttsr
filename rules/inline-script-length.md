---
description: 内联脚本超长或本有现成工具时，禁止内联执行、必须先落盘
condition:
  - '(?s)[\s\S]{800,}'
scope: 'tool:bash'
interruptMode: never
repeatMode: after-gap
---

优先使用现成的命令行工具、MCP 或专用软件，不轻易写脚本。

确需脚本时：先说明现有工具为何不够（一句话即可），再把脚本落盘为 `.ps1`/`.py` 后执行；禁止把长脚本直接内联进一条命令（本条命中阈值约 800 字符）。