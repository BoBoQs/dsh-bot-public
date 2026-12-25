# DSH Bot 移动版界面工程（公开源码版）

当前版本：`v17.4.366`

这是一套给手机端 AI Agent 用的**移动版界面工程**：把一个完整的单文件前端界面装进轻量 Android 宿主 APK 里，配合签名界面热更新包、真机安全区适配和本地 Python 桥接服务，让手机上也能流畅体验多 Bot 会话、模型配置、Token 用量看板和拓展市场。

> 说明：本仓库是从私有开发仓做了全量隐私与密钥清理后的**公开版**，不包含任何开发签名私钥或密码文件；如果你要自己重新编 APK，请自备签名钥匙。

## 快速上手

### 1. 手机直接装体验包

仓库 `dist/` 里放好了已经封版校验过的两个文件：

- `dist/DSH_UI_v17.4.366.apk`：内置 `v17.4.366` 界面的 Android 宿主 APK（首次安装先装它）。
- `dist/DSH_UI_v17.4.366.zip`：签好名的界面热更新包，**不要解压**，在 App 里点「本地库」右上角蓝色 `↑` 直接导入。

### 2. 本地跑自检脚本（零第三方 Python 依赖）

```bash
git clone https://github.com/BoBoQs/dsh-bot-public.git
cd dsh-bot-public
python3 tools/check_frontend.py   # 检查前端结构、重复状态 owner 与原生配置同步
python3 tools/check_baseline.py   # 用公钥证书核对 APK 哈希、证书指纹与界面包 RSA 签名
```

说明：`tools/check_frontend.py` 和 `tools/check_baseline.py` 均只用 Python 3 标准库即可运行；系统装有 `openssl` 或 Python `cryptography` 时会自动执行完整 RSA 验签，缺库也不会报错卡死。

## 仓库里有什么

| 目录 / 文件 | 作用 |
| --- | --- |
| `source/DSH_v17.4.366.html` | 当前正式版前端主界面（自包含单文件 HTML，含交互、动效、3D Bot 渲染与独立演示逻辑） |
| `source/android/` | Android 宿主源码（Java，WebView 承载、系统栏安全区、原生 IME 通道、自适应刷新率、热更新与回退） |
| `source/motion/motion-policy.js` | 与原生 `MotionPolicy.java` 同源的动效时长与缓动曲线配置 |
| `dist/` | 封版交付产物：`DSH_UI_v17.4.366.apk`、`DSH_UI_v17.4.366.zip` 及其 `.sha256` 校验文件 |
| `service/` | 本机 Python 桥接服务（`dsh_bridge.py`，仅监听 `127.0.0.1:8765`）及单元测试 |
| `runtime/` | 本地运行管理器（`manager.py`） |
| `tools/` | 基线核对、前端门禁、APK/界面包打包、动效同步与公开导出脚本 |
| `tests/` | Java 单元测试、Python 服务测试与浏览器交互回归用例 |
| `docs/` | 基线清单（`BASELINE.json`）及导航、布局、动效、命令、性能等设计文档 |

## 实际已经做了哪些功能

所有功能均对应仓库内已有源码，不画饼、不编造：

- **Android 宿主与真机安全区适配**：WebView 全屏绘制到透明常驻系统状态栏和底部手势条背后（edge-to-edge），由原生 `SystemBarInsets` / `InsetsGeometry` 精确传递四边安全区与输入法遮挡距离，不裁断页面阴影；支持 `adjustNothing` + `WebMessagePort` 低延迟输入法跟随；包含自适应高刷策略与后台自动释放（最终屏幕刷新率仍以手机系统策略为准）。
- **签名界面热更新与安全回退**：`UiUpdater` / `UiBundle` 导入未解压的 `DSH_UI_v*.zip`（仅允许 `index.html`、`ui.properties`、`signature.bin`），使用安装 APK 的证书公钥校验 RSA 签名、内容哈希和最低宿主版本，通过 `AtomicFile` 原子提交；校验失败保留原页，异常可回退内置页，亦支持经用户确认的旧版回退；`AppUpdater` 支持同证书递增 APK 覆盖安装。
- **主会话与「中枢」灵动岛**：默认进入主会话列表，支持底部胶囊导航 120Hz 跟手拖切、BOT 列表按住左滑展开「置顶 / 重命名 / 删除」；左上角「中枢」灵动岛支持后台状态轮播、列表头像微光联动、原地速览浮层（直达私聊与就地「批准清忆」）以及中枢全屏子页折叠筛选条；支持 3D Bot 绘制与思考冒泡动画（「深度求索中」）。
- **模型配置、Token 用量与拓展市场**：
  - **模型配置**：可新增、编辑、切换 API 服务配置（服务预设、Base URL、模型列表、API Key 输入与余额查询入口）。
  - **Token 用量看板**：展示总用量及缓存命中 / 未命中 / 输出三分类统计、分日切换与柱状图明细、逐位上下交替滚动数字、调用记录展开，以及长按标题触发的仅本页数据预览测试。
  - **拓展市场**：内置插件与 Skills 目录检索（支持按类型、名称与说明过滤）、市场/已安装切换与安装动效演示。
- **归档侧边栏与输入功能池**：归档区整合工作文件夹、新建/搜索会话与项目库书架预览；输入区支持 `/` 指令与 `@` 文件/会话引用候选，提供标准 / PTC / 极简 / 创造自定义工作模式、模型与强度配置及本地附件选择。

## 诚实边界

- **演示模式与真实后端边界**：当前 APK 默认以独立演示模式运行，本页内的文件夹、草稿、用量与拓展安装操作仅保留在当前页面，刷新后恢复默认，不会把演示数据持久化落盘。真实大模型联网调用与外部插件执行尚未作为开箱即用成品接入；`service/dsh_bridge.py` 仅监听本机 `127.0.0.1:8765`。
- **代码来源**：产品形态、界面方案、动效交互规范与真机逐轮验收由 BoBoQs 主导，前端、Android 宿主与工具脚本代码由 AI 模型协作生成并经测试门禁核验，不冒充纯手写或成熟生产级商业产品。
- **自编译说明**：本公开仓已按隐私与安全规范移除私有签名钥匙。如果你想修改源码并自己编 APK 或签界面包，请自备签名密钥；新证书签出来的 APK 不能覆盖安装原证书 APK，需要先卸载旧包。
- **测试边界**：`tools/check_frontend.py`、`tools/check_baseline.py` 均已实测通过；真实外部大模型 API 联网调用与非目标机型兼容未作为已完成项宣称。

## 贡献者

<table>
<tr>
<td align="center" width="120"><img src="https://github.com/BoBoQs.png" width="72" height="72" alt="BoBoQs"/><br/><b>BoBoQs</b><br/><sub>主导与验收</sub></td>
<td align="center" width="120"><img src="assets/avatars/zili.png" width="72" height="72" alt="紫黎"/><br/><b>紫黎（Muse）</b><br/><sub>调度与整理</sub></td>
<td align="center" width="120"><img src="assets/avatars/helium.png" width="72" height="72" alt="Helium"/><br/><b>Helium（Gemini）</b><br/><sub>审查与校验</sub></td>
<td align="center" width="120"><img src="assets/avatars/deepseek.png" width="72" height="72" alt="DeepSeek"/><br/><b>DeepSeek</b><br/><sub>迭代施工</sub></td>
<td align="center" width="120"><img src="assets/avatars/neon.png" width="72" height="72" alt="Neon"/><br/><b>Neon（Gemini）</b><br/><sub>脱敏清理与审查</sub></td>
</tr>
</table>

详见 [CONTRIBUTORS.md](CONTRIBUTORS.md)。代码由 AI 模型协助生成，产品方案、规则与真机验收由 BoBoQs 主导。

## License

MIT + No Capture License (MITNC-1.1)，源码可用协议（非 OSI 开源）：普通用户按 MIT 式条款自由使用、修改、商用；对「抓公开代码训练、却把研究能力不对等封锁或搞 VIP 门槛」的基础模型厂商（Excluded Party）保留全部权利，禁止其抓取、训练、蒸馏与评测本仓库。详见 [LICENSE](LICENSE)。
