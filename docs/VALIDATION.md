# 本轮验证记录 (v17.4.366)

## 1. 界面与交互验证（v17.4.360 → v17.4.366）
- 测试环境：Headless Chromium 移动端视口仿真 + 用户 Android 真机实测反馈迭代。
- 已验证项：
  - `v17.4.360`：移除 WebView 下高开销 SVG `<feDisplacementMap>` 滤镜，恢复 120Hz 轻量化通透磨砂底栏胶囊。
  - `v17.4.362`：方案 A 精简顶栏、BOT 列表 120Hz 左滑展开「置顶 / 重命名 / 删除」（移除重复 `⋯` 按钮）、搜索态自动隐藏中枢卡片、无框轻量职位标签、可折叠 `42px` 中枢筛选条。
  - `v17.4.363` ~ `v17.4.366`：全站由「五圆桌中枢」简化为「中枢」；落地统一设计语言的「灵动中枢岛」（`36px` 高度、`9999px` 胶囊圆角、冰蓝雾白半透明磨砂表面、`6.5px` 呼吸指示灯），打通主列表顶栏 `#dshHubIsland`、展开态浮层 `#dshHubIslandPopover`（近 3 条后台协作实时摘要 + 点击跳转 + 就地审批）与中枢二级页 `.mr-top-hub-pill` 三场景视觉统一；清除 `#a04TopBrandTitle` / `#dshCompactHubPill` 隐形占位导致的文字挤压问题；底部 Toast 移至底部胶囊上方（`bottom: 78px`）。

## 2. 工程门禁、基线与签名验证
- `python3 tools/check_frontend.py`：通过
- `python3 tools/check_baseline.py`（标准环境与禁用第三方 `cryptography` 的纯标准库/OpenSSL 降级环境双测）：通过（支持 APK Signature Scheme v2/v3 证书 SHA-256 校验与 UI 热更包核验）
- `python3 tools/release.py verify`：通过（`manifest.json` 全部文件 SHA-256 与 `releaseId` 100% 匹配）
- APK 产物：`dist/DSH_UI_v17.4.366.apk`（`versionCode: 1704366`，V3 签名，统一开发证书指纹 `a68b10e3f745df85b290110f9e9e802ecfe312ff2d521220881bbe85fb6e12ae`）
- UI 热更包：`dist/DSH_UI_v17.4.366.zip`（与 `source/DSH_v17.4.366.html` 哈希一致，可直接导入）

## 3. 未覆盖项（据实声明）
- `v17.4.366` 同步编译的新宿主 APK 真机首次覆盖安装：待用户真机安装验收
- 真实外部大模型 API Key 联网请求与计费接口：未测
