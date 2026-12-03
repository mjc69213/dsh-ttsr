---
description: 源码/脚本不写死具体厂商模型 ID，改走配置或统一路由入口
condition:
  - '(?i)\b(deepseek-[a-z0-9]|qwen[0-9.]*[-:]|glm-[0-9]|kimi-[a-z0-9]|moonshot-[a-z0-9]|claude-(opus|sonnet|haiku|[0-9])|gpt-[0-9]|gemini-[0-9])'
scope: 'tool:edit(*.{ts,tsx,mjs,js,py,ps1,sh}), tool:write(*.{ts,tsx,mjs,js,py,ps1,sh})'
interruptMode: never
repeatMode: after-gap
---

生产代码、脚本和提示词不写死具体厂商模型名或 provider 名——换模型时不应改代码。

- 默认值与命令行参数都从配置、环境变量或统一的模型入口读取。
- 具体模型 ID 只放在配置/清单（`*.yml`、`*.json`、`*.toml`）或评测/测试样本里。
- 探针或临时试验写下的模型 ID，落地前必须改回配置入口。