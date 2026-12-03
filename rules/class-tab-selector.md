---
description: 新控件禁止复用既有 tab class，选择器须用属性限定或独立 class
condition:
  - 'class\s*=\s*["''](?:[^"'']*\s)?tab(?:\s[^"'']*)?["'']'
  - 'querySelectorAll[^\n]{0,20}\.tab\b'
scope: 'tool:edit(*.{html,js,ts,tsx,jsx,vue}), tool:write(*.{html,js,ts,tsx,jsx,vue})'
interruptMode: never
repeatMode: after-gap
---

给页面加新控件时不要复用既有 tab 的 class：新按钮若也是 `class="tab"`，会被 `querySelectorAll('.tab')` 一起绑定 tab 点击逻辑，点击后把 `cur` 设为 undefined，整页卡片被隐藏。

正确做法：选择器用 `.tab[data-t]` 之类属性限定，或给新控件独立 class；改完用无头截图验证点击行为。
条件只匹配独立的 `tab` class token，`nav-tab`/`tab-pane` 等 BEM 变体不触发。