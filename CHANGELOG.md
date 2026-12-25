# 发布记录

Version: 17.4.366

## 17.4.366（已封板）

基线：17.4.300 / e184e9293a4f7909c8e290c2905c91bd436ede7850fda67cd007436e7999df29。

1. **统一左上角「中枢」灵动岛设计语言**：主会话页顶栏 `#dshHubIsland`、速览浮层 `#dshHubIslandPopover` 与中枢全屏子页 `.mr-top-hub-pill` 统一采用 36px 高度、9999px 圆角、冰蓝雾白半透明磨砂胶囊与 6.5px 呼吸灯，支持后台实时轮播、列表头像微光联动与就地批准清忆；全站由「五圆桌中枢」简化为「中枢」。
2. **精简顶栏与左滑操作栏**：BOT 列表移除重复 `⋯` 占位按钮，改为 120Hz 按住左滑展开「置顶 / 重命名 / 删除」；搜索态自动隐藏中枢卡片；弱化角色标签为无框轻量样式；Toast 移至底部胶囊上方（`bottom: 78px`）。
3. **120Hz 轻量磨砂玻璃与折叠中枢条**：移除 WebView 下高开销 SVG 置换滤镜，恢复底部胶囊 120Hz 轻量通透磨砂玻璃与零闪动拖切；中枢子页 `24席` 默认折叠为 42px 单行筛选条。
4. **APK、清单与基线脚本同步**：同步编译 V3 签名 `dist/DSH_UI_v17.4.366.apk`（`versionCode=1704366`）与 `dist/DSH_UI_v17.4.366.zip`；全量更新 `manifest.json`、`docs/BASELINE.json` 及根目录交接文档至 `17.4.366`；升级 `tools/check_baseline.py` 支持 APK v2/v3 签名解析与无 `cryptography` 第三方依赖的降级校验。

历史见 `docs/HISTORY.md`。
