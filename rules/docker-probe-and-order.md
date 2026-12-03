---
description: Docker 判活用 docker info 轮询，禁止 docker desktop status（无引擎时阻塞 900s）
condition:
  - 'docker desktop status'
scope: 'tool:bash'
interruptMode: always
repeatMode: always
---

判活一律用 `docker info` 退出码轮询（每 5s 最多 40 次）。

`docker desktop status` 在无引擎时会阻塞到 900s，属误判活方式，直接换掉。

容器启动顺序与 vhdx 收缩顺序按所用 Docker Desktop 版本文档核对。