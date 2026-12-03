---
description: 禁止 git reset --hard、push --force/+refspec、stash drop、branch -D、rebase -i、restore .
condition:
  - 'git push\s+--force'
  - 'git push\s+-f\b'
  - 'git push[^\n]*\s\+[A-Za-z]'
  - 'git reset\s+--hard'
  - 'git stash\s+(drop|clear)'
  - 'git branch\s+-D'
  - 'git rebase\s+-i'
  - 'git restore\s+\.'
  - 'git checkout\s+--\s+\.'
scope: 'tool:bash'
interruptMode: always
repeatMode: always
---

这些 git 命令不得自主执行；需要撤销自己刚改的东西，只用单文件定向还原 `git checkout -- <文件>`。

绝不 `push`，除非用户明确要求。`+refspec`（如 `git push origin +main`）与 `--force` 等价，同样禁止。大面积还原、改写历史、删分支一律先给命令原文、影响范围、回滚方案并等批准。