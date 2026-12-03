---
description: 递归/通配/跨语言递归删除一律阻断；单文件强制删除只提醒
condition:
  - 'Remove-Item[^\n]*-Recurse'
  - '(?i)\brm\s+-[A-Za-z]*r(?![^\n]*--cached)'
  - 'rm\s+--recursive'
  - '(?i)\bdel\s+/[sq]'
  - '(?i)\brd\s+/s'
  - '(?i)\brmdir\s+/s'
  - 'Clear-RecycleBin'
  - 'git clean\s+-[a-z]*[fd]'
  - '\[(System\.)?IO\.(Directory|File)\]::Delete'
  - 'shutil\.rmtree'
  - '(?i)\brimraf\s+(?!"?-)"?[^\s-]'
  - 'fs\.rm(Sync)?\([^\n]*recursive'
  - '(?i)\bfind\b[^\n]*-delete\b'
scope: 'tool:bash'
interruptMode: always
repeatMode: always
---

递归与通配删除一律阻断：`Remove-Item -Recurse`、`rm -r/-rf`、`del /s|/q`、`rd /s`、`Clear-RecycleBin`、`git clean -fd`、`[IO.*]::Delete`、`shutil.rmtree`、`rimraf <目标>`、`fs.rm(...,{recursive})`。

- 删除优先走回收站，或 `Move-Item` 到独立的日期备份目录并写清单；能移就不删。
- 单文件强制删除（`Remove-Item 单文件 -Force`、`rm -f`、`del 单文件`）不阻断，但同样优先回收站；本回合自建、已自检非唯一副本的单个临时文件可直接删，目录仍走回收站或 `Move-Item`。
- 索引操作不算删除：`git rm -r --cached <path>` 只改索引，放行；`rimraf --version` 这类查询也放行。
- 确需永久删除：先给绝对路径清单、文件数、总大小、回滚方案，等用户明确批准。
- >250 字符路径先移走；>260 会静默丢失且不可恢复。禁止通配符删除，禁止 `cd` 到上级再相对路径删。