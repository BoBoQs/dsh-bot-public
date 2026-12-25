# 当前模块索引（当前版本以 manifest 为准 / 原生124；130规则沿用）

先rg搜索符号，再读附近实现和调用点。72–95前端已被97恢复撤回，历史文档不是当前入口；本轮维护标准见docs/CODE_MAINTENANCE.md。

| 模块 | 当前入口 | 状态与验收 |
| --- | --- | --- |
| 正式页 | manifest.frontend | 一份自包含HTML、4段脚本，APK为主；浏览器不另做产品适配 |
| 启动入口 | html[data-entry-step]、jumpToStep、executeStep3Expansion、第二运行脚本尾部 | 默认3直入会话/无开场闪帧，1恢复配置；原配置DOM/业务/调试保留，is-entry-ready直接显示顶栏终态 |
| Bot/功能滚筒 | getTopBotPose、topBotMesh、prepareTopBotPaint、paintTopBot、projectTopDeck、projectPoolCylinder、preparePoolCylinder、makeTopDeckTween、settleTopDeck、handleTopBarPointer*、shiftPoolTrack、cancelTopBotPress | currentPoolSlot唯一选区；Bot/pool只存显示姿态，共用单有限RAF；后台强弱按depth、固定球体/顶点缓存；实时DOM连续曲面/实际位移取样范围；终态撤filter、多页面transform独立于横向translate；small320/large400/速度链保持；128三槽同屏/当前左上，原信息右上，176/220ms快速停稳，多圈/反向连续；沿原凹印椭圆，getTopBotPose保留回头/强弱；几何/命中见NAVIGATION130，116绘制缓存保持 |
| 会话/三空间 | openSpaceOverview、closeSpaceOverview、renderSpaceOverviewProgress、renderSpaceBrowsePosition | spaceOverviewState唯一owner；双击当前Bot，实时C02+两预览，400ms开关/320ms浏览，完整窗口/原生返回；草稿/消息/任务归属保持 |
| 多页面复位 | resetSpaceOverview、suspendSpaceNavigation | 单点撤有限RAF/拖动票据/样式与inert；无液滴/F01所有权转移或第二套IME owner；几何沿既有scheduleSessionGeometryRefresh |
| 当前凹印边界 | comp-AA01、space-overview-clip、pool-content-top/bottom、projectIMEComposer | AA01全窗口透明命中宿主；botOrbitNavigationBottom供F01/IME预算，控件沿四边safe；内容与凹印之间透明留空，C02外层clip |
| F01输入/功能 | f01ComposerGeometry、syncF01ComposerLayout、renderF01FocusState、setF01FunctionMode、renderF01FunctionPool | 原DOM/IME队列；f01ActivePoolIndex为0资料目录/1配置/2项目文件，三个底栏入口；统一320px菜单与原限高，无三档面积；F01_MENU123与f01_menu130_browser/input130_browser |
| F01配置/模式 | renderAgentConfig、wbSetConfig、getF01WorkModes、selectF01WorkMode、createF01WorkMode | 强度/权限直接选，原配置双向联动；标准/PTC/极简/创造（去掉旧对话/Agent菜单项），原生横滚/＋原位命名，本页与原消息快照，不擅造PTC策略 |
| F01模型/详情 | setF01ConfigDetail、cancelF01ModelPress、renderF01ModelList、selectF01Model、closeF01MenuDetail | 同一DOM局部放大上浮、菜单背景/列表双边真实blur；单击或450ms可取消长按/释放click消费、首排文字对齐，原生竖滚/原模型身份/工作区保护，Back先退详情 |
| F01目录/项目附件 | renderF01Workspace、wbSwitchF01Workspace、chooseProjectAttachment | 原目录/创建/selectedPath，删除重复路径显示，共享动作到底栏，项目文件选择入固定菜单；引用/重复/删除/迟到读取归属保护，无新dialog |
| F01材质 | f01-glass.js → sync_f01_glass.py | 预热统一终态，原生SVG实时背景/光学/project/8项10MiB缓存不变，不按菜单页重建 |
| C03阅读/红条 | c03ScrollViewport、c03Transcript、syncC03ScrollThumb、beginC03BorderDrag | 固定阅读窗；原scroll/gesture/停止timer仅控制Bot80ms快消/100ms停滚后120ms快显，撤旧F01下移，不增加owner |
| A04会话 | a04SessionUI、renderA04Sessions、setA04FolderExpanded、a04SelectOperation、a04Delete | folder.expanded唯一展开；operation单身份、rows缓存；异步原对象/取消保护；a04_sessions |
| A04融合卡 | .a04-section、.a04-section-tabs::before、a04SessionCount | 125原银霜白满屏且无外层影缝；计数左上、分类在右，创建/新会话/搜索同排、列表在凹印下；底片small320ms、业务context保持；input130_browser |
| A04项目库 | showA04Project、openA04Overview、setA04Organizing、setA04View | a04CurrentContext持有原71项目架，109共用融合外卡；进退清临时手势，业务/几何owner不变 |
| D02布局/IME | renderD02Page、wbD02UI、wbD02Geometry、wbD02ApplyLayout、wbD02InputLayout | Token聚焦原卡CSS满屏/工具右侧；展开仍原两卡几何及API编辑余高/InputFrame；仅一只RO，IME终态复用原字段滚动；input130_browser/d02_dashboard |
| API/余额 | wbRenderService、wbEditProfile、wbRenderProfiles、wbD02CloseEditor、wbD02QueryBalance | editor唯一身份；结果校验原对象/Key/地址，凭据变更才失效；连续列表无旧分页 |
| Token/柱图 | wbD02UsageData/Parts/Summary、UsageScale、UpdateUsageChart、UsageDetails | 六整数刻度、矩形微圆/清晰分段；调用全宽56/116邻项只移动；usage104 |
| 数位/测试 | wbD02ReadCounter/SetCounter、FitNumber、UsageTest/DistributeTest/BindUsageTest | 六处按位上下交替；450ms长按仅本页预览，BigInt守恒、轴/柱/调用联动 |
| 拓展/安装 | wbRenderPlugins、wbD02SyncPlugins、wbD02InstallVisual、wbPluginMutation | installJobs按区/id唯一；rows/滚动复用、预览取消和真实确认；邻卡60px不压缩 |
| 工作台/请求 | initializeWorkbench、wbExecuteMessage、stopWorkbenchResponse、receiveWorkbenchTask | 原key/AbortController，取消后迟到答案不能覆盖新作业 |
| 本机/演示 | wbStartBridge、wbConnectStandalone、wbConnectBridge、wbSwitchF01Workspace | APK独立本页工作夹/目录/Key预览；不探测Termux、不假造模型/真实插件；浏览器原同源接线保留。状态/字节仅本页，真实服务数据不迁移 |
| 119局部修正 | .a04-session-viewport伪元素、A04/date按压CSS、wbPluginCatalog/WB_D02_PLUGIN_EXAMPLES | 内部无线分界/两滑块恒高恒影，索引接原本页预览生命周期；interface119_browser/scope |
| 表面深度 | :root六depth token；原.a04-section/.d02-card/列表/胶囊/F01按钮/文件架CSS | 纯色薄厚/静态底影、原is-expanded浮起1px；原宽高/状态不改，depth117_browser/scope、DEPTH117 |
| 动效基础 | MotionPolicy.java → sync_motion.py → motion-policy.js/HTML | 400/320ms同曲线、渐显原值/渐消半程最多80ms；现有owner消费；MOTION_POLICY/FADE_POLICY |
| APK窗口/IME | MainActivity、SystemBarInsets、InsetsGeometry | 原生124，原窗口/透明常驻栏/safe边/adjustNothing/单队列逐方法保护；configurePage关闭非资产loopback回落 |
| 刷新率 | AdaptiveRefreshRate、RefreshRateWebView、WindowSurfaceFrameRate、AndroidWindowSurfaceRate | 单活动/期限，1.2s释放；主窗口producer只投影；69嵌入不可恢复；真实120尚未验收 |
| 更新/菜单 | AppUpdater/UpdatePolicy、UiUpdater/UiBundle、AssetRoute；initializeTopUpdateMenu | 同证书递增APK；UI验签/兼容/回退/AtomicFile；固定dsh-selected-ui.zip；长按前台Bot3000ms；双击开多页面，沿同一pointer owner取消；无dblclick叠监听 |
| 后端/控制器 | service/dsh_bridge.py、runtime/manager.py、tools/bootstrap.sh | 本轮逐字保护，不随UI清洗改变协议/凭据/数据/安装 |
| 维护门禁 | check_frontend.py、release.py、build_ui_bundle.py、build_apk.py | 语法/重复owner/模块和原生配置同步检查；cleanup108_scope/maintenance108 |
| 历史参考 | source/materials/prism-*、PRISM_V*_reference.zip、prepare_v128/bake_v128 | 未接入当前页面；原字节保留，sync_material拒绝重接 |

UI130最低APK1704124，当前原生/内置页124；旧106/110 APK历史保留。UiUpdater选择路径不变，现有APK124直接导入UI130；完整工程ZIP供交接。当前凹印/布局/验收见docs/NAVIGATION130.md；116曲面与113 Bot材料仍保留，旧布局断言不再适用。

120删除旧液滴/下拉DOM、CSS/光学变量/状态/函数及指向它们的事件；动态F01玻璃未删，PRISM历史材料未接入。维护门禁拒绝退役符号回流。当前navigation120_browser/scope；老导航测试按原字节封存于历史包，不能拿旧入口断言作新验收。

| 125凹印/融合布局 | botOrbitPoint/Route/Pointer、updateBotOrbitGeometry、botOrbitNavigationBottom | 椭圆与固定三槽安全区、三Bot同屏；功能图标只读姿态；原业务/材料与单RAF/IME保持；layout130_scope/input130_browser、layout130_scope、navigation130_browser/F01菜单回归 |
| 签名/基线/公开导出 | tools/check_baseline.py、tools/build_ui_bundle.py、tools/export_public.py、docs/BASELINE.json | 公钥基线身份核对与公开打包；公开仓不含私钥，自编译需自备密钥 |
| 交付物 | dist/（封版时自动生成签名界面包，另放宿主APK及其sha256）、docs/HISTORY.md | 解压即见；begin自动清旧界面包并把上一版摘要追加HISTORY；不再建按版本归档 |

代号标签/DICT/标签提示点击已删除，业务组件ID保留。满屏基底无外影/边框，展开的独立卡材料不变。A04工具容器pointer-events:none，真实按钮恢复命中；所有布局CSS集中在末尾单一块。

128固定输入：updateBotOrbitGeometry不再读取IME，三槽同屏；wbD02ApplyLayout按稳定池高度提前预留固定输入空间，字段52px/内部滚动，不移动Bot/卡头；原InputFrame保留键盘离场身份。414函数/54其他生产文件保护，几何及Bot横拖等距调整见layout130_scope/browser。

129：左侧紧凑三Bot/右侧信息统一列；槽位和胶囊连续投影，轮盘切线命中沿原pointer owner。320窄屏分类仅收起重复图标。内容高度和输入预算固定，所有生产材质/DOM/业务保护。

130：删除切池动态轨道mask/控件升降/读数消隐，projectBotOrbitContent与botOrbitAngleAtX退役。归档两页原DOM/inert沿small320/进160退80过渡；会话行38px、API字段52px、固定输入预算保持。根control/list radius、高度/内距/relief参数与真实影沟统一；同材料下提升气泡对比。8份130报告和具体范围见VALIDATION，4脚本/415函数、54其他生产文件保护。

132修复：131误删导航子系统导致启动失败；恢复130原定义。topBotMesh保留131三造型，prepareTopBotPaint/paintTopBot适配原canvas记录/连续yaw及背面遮挡，复用投影缓冲。其余DOM/CSS/导航/业务不变。当前签名UI132最低APK1704124；测试为原六组130浏览器回归与release_browser/scope、apk_signature、ui_release。当前证据集中在qa132-verification.json，旧130报告归档qa130-reports.zip；不把131旧通过声明当作事实。
