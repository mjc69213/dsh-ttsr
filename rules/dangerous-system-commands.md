---
description: 磁盘/注册表/服务/计划任务/全局缓存与全局包安装属红线，先说明原因等用户决定
condition:
  - 'Format-Volume'
  - '\bdiskpart\b'
  - 'Remove-Partition|Resize-Partition|Initialize-Disk|Clear-Disk'
  - 'reg\s+(delete|add)\b'
  - 'schtasks\s+/delete'
  - 'Stop-Service|Disable-Service'
  - 'Set-ExecutionPolicy(?![\s\S]{0,80}-Scope\s+Process)'
  - 'npm\s+(i|install)\s+-g\b'
  - 'pip3?\s+install\s+--user'
  - 'docker\s+system\s+prune'
  - 'npm\s+cache\s+clean\s+--force'
  - 'pnpm\s+store\s+prune'
  - 'Remove-Item\s+(Env:|-Path\s+Env:)'
  - '\[Environment\]::SetEnvironmentVariable'
scope: 'tool:bash'
interruptMode: always
repeatMode: always
---

系统/磁盘/注册表/服务/环境变量/全局缓存属红线：不得自主执行。

- 需要时先说明为什么、影响范围、回滚方案，让用户决定是否提权。
- `Set-ExecutionPolicy -Scope Process` 属进程级、退出即失效，不在此列。
- 全局包安装（`npm i -g`、`pip install --user`）仅当用户明确要求。
- 环境变量改写属红线：`Remove-Item Env:`、`[Environment]::SetEnvironmentVariable` 先说明并等批准；进程内临时变量不受限。
- 禁止格式化、分区、挂载/卸载磁盘；禁止擅自改写 AI 代理或编辑器配置里的权限与守卫键。