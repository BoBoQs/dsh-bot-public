# Android 宿主说明（v17.4.366）

本目录为 DSH Bot 的 Android WebView 宿主源码（`io.dsh.customui`，`versionCode: 1704366`）。

- 已同步编译好的公开体验包位于仓库 `dist/DSH_UI_v17.4.366.apk`（内置 v17.4.366 界面）与签名界面热更新包 `dist/DSH_UI_v17.4.366.zip`。
- 公开源码仓库**不包含**签名私钥与密码文件。如需自行重新编译 APK 或签发新界面包，请自备签名密钥并传入 `tools/build_apk.py` / `tools/build_ui_bundle.py`；使用新证书签名的 APK 与原包签名不同，安装前需先卸载旧包。
- 手机端使用：先安装 `dist/DSH_UI_v17.4.366.apk`；后续导入同签名界面更新包时，在应用内「本地库」右上角蓝色 `↑` 按钮选择未解压的 `.zip` 包即可。
