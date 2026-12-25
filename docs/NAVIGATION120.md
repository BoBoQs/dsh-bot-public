# UI120：Bot入口与多页面

UI119 / 5ee8f780f4386d728e068dce2a1538b9e3bb14bde7fcbca80568a819db7b45d4 是冻结基线。纯UI版本，原生110 / 最低APK1704110。正式页source/DSH_v17.4.120.html，4段脚本、399顶层函数，比119净少152个。

## 单一入口

handleTopBarPointerDown/Move/Up仍独占顶部pointer。稳定的当前Bot：两次短按（单次≤260ms、间隔≤330ms、同slot/距离≤18px）切换多页面；长按3000ms打开原aa01UpdateMenu。非当前Bot沿原单击选区，横向拖动仍由topDeckMotion与currentPoolSlot消费。归档/数据当前Bot的双击通过同一有限滚筒作业afterSettle回到会话池，然后打开多页面；不是另起轮询/等待循环。

cancelTopBotPress撤销唯一计时；超过7px、松手、pointercancel、lostpointercapture、多指、失焦、pagehide、后台或换区均取消。长按释放不成为双击。菜单仍走DSHNative原导入/APK/刷新率方法；contextmenu不抢长按。__DSH_APP_MENU__.close先关更新菜单，再消费多页面返回，原生代码未改。

## 唯一多页面owner

spaceOverviewState只有idle/opening/open/closing；spaceOverviewProgress、browsePosition和有限RAF只是显示姿态。activeSpaceId只在选择卡片的400ms结束后提交，浏览不改业务归属。renderSpaceOverviewProgress对真实C02和两个静态预览投影；没有页面克隆、截图、第二个F01、光学液滴或临时文字副本。透明的source卡命中层承接真实预览交互，C02在总览中inert，避免缩小的输入控件误操作。

开关沿DSHMotion.large400，浏览沿small320及同源progress；逆向收回按剩余距离接续。退出旧内容、标签和任务提示最多80ms，400ms几何不被整体加速；背景蓝色/银霜白沿同一几何进度混合，避免零帧跳色。F01只在该父卡内投影透明度，原DOM/光学/IME不创建新owner。resetSpaceOverview单点撤所有概览作业、指针、样式和inert；窗口尺寸沿已有scheduleSessionGeometryRefresh重排，后台直接归稳，减少动态效果无等待。

saveActiveSpaceViewState/restoreActiveSpaceViewState仍保存当前页面内草稿、光标、mentions、composerIntent和阅读位置；wb工作区、消息、附件、任务来源与服务守卫保留。任务提示继续可定位团队消息且不自动执行任务。

## 明确删除

正式页不含AA02、session-fission/liquid层、lens复制、分裂/自由下落/回融/旧session deck、原生标题遮罩、SpaceDropletMaterial、P6–P18拓扑/求解器/质量变量/手势状态/RAF/timer。没有旧函数别名或隐藏空壳；release/check_frontend改验当前owner，并拒绝旧符号复活。

F01实时液态玻璃、Bot球面回头/横距/弱后台/缓存、连续DOM曲面、A04/D02及MotionPolicy未随液滴退役删除。51份其他生产文件（包括原生110、光学/motion模块、服务/控制器）原字节保持。399函数中363个保留函数在按当前owner正名后token一致；详细变更函数表与删除引用证明见navigation120-scope.json。

115–119交接记录25份、21份直接调用已退役API的旧测试均按原路径/字节无损封存，见archive/INDEX及navigation120-archives.json。历史PRISM材料及永久预防记录不改，不重接当前页。后续应运行当前测试，旧下拉断言只对相应冻结版本成立。
