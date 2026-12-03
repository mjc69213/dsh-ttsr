---
description: 测试/验收输入必须取自现用真实数据格式，不得自造理想输入冒充交付
condition:
  - '[\s\S]*'
globs:
  - '**/{test,tests,__tests__,verify,probe,accept}/**'
  - '**/*.{spec,test}.*'
scope: 'tool:write, tool:edit'
interruptMode: never
repeatMode: after-gap
---

写/改测试、验收、探针脚本时：

- 输入夹具必须取自**现用真实数据格式**（真实计划、todo、请求体、配置），先读真实样本再构造夹具。
- 不得自造"理想化"输入（如手动补上真实数据里没有的标记/字段）然后宣称通过=交付。
- 隔离测试通过只算测试通过；宣布完成前必须用真实入口/真实格式跑一遍并核对结果。
- 真实数据与夹具不符时，修的是实现或夹具来源，不是把真实场景排除在验收外。