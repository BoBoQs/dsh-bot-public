# 固定顶栏、完整绘制与边界对齐（107起）

本轮从冻结106派生，依据11105.mp4录屏定位：长距离滚动让AA01整段上移、三空间白卡跨安全区被截断，三池近上下边界位置不同。

## 实际修正

| 对象 | 统一位置 |
| --- | --- |
| AA01宿主 | safeTop + 4px；111叠层顶栏由--topbar-height定义62px（110为50px、107为38px） |
| 三池首内容 | AA01底边 + 10px；111为safeTop + 76px，由同一height token推导 |
| A04/D02主要内容底边、F01底边 | 窗口高度 - safeBottom - 10px |
| C03末条消息 | F01顶边上方8px，底部阅读padding消费实际F01高度/IME位移 |

--page-content-gap仍10px，--topbar-lift为6px；--pool-content-top/bottom统一三池边距，原写死76/28、58/14等不再分散。调试标签放在共享内容线前一行；AA01标签独立补偿6px，避免随宿主抬起而额外进入状态栏。横向位置与几何尺寸沿基线。

AA01的c03-reading-offset/reset样式、激活、恢复快照、菜单门槛及入场重置帧均撤除；c03CanMoveComposer和既有C03手势继续负责F01阅读避让，不能因取消顶栏避让顺带取消输入框避让。液滴起点仍由原几何测量读取实际AA01，没有第二套坐标修正。

C03阅读padding只读原projectIMEComposer的F01实高与IME位移；原sessionF01ResizeObserver/height transitionend沿原scheduleSessionGeometryRefresh排一次既有视口帧，RO内不写阅读尺寸，无新观察器/RAF/timer/IME或滚动owner。修复高度动画结束后旧111px缓存仍用于89px输入框导致的22px多余空缺；不能只在键盘包到达时更新。

## 真实沉浸

APK106已经采用全窗口WebView、透明常驻系统栏。本轮问题在页面三空间绘制层仍有clip-path:inset(系统安全区)，现沿原space-overview-clip取消该裁切，保留真实窗口外沿的overflow约束。卡片材质/阴影可连续穿过系统栏区域；安全区仅用于控件、阅读和内容内距。没有加入同色背景盖片、伪导航条、额外底部面板或改变原生系统栏。

真实卡片已有圆角/自身裁切继续保留，消息原阅读窗/输入真实光学采样保持。不能通过让安全区变0、剪短整页、隐藏顶栏/输入框或把材质涂成背景同色通过验收。

## 验证与边界

layout107_browser.cjs对冻结106做负对照：真实长滚动owner中原顶栏会移动，107固定抬高6px；三种手机窗口、三池10px/末框8px；模拟原生IME和液滴取消；真实侧卡下拉像素、现有卡片材质的受控跨边界姿态与非纯色诊断画面同时验证上下系统区连续。诊断仅在测试，不进入产品。

native_system_bars_browser.cjs验证3种完整窗口和IME；motion106_browser.cjs继续验证400/320时钟/39组快渐消保护；更新菜单浏览器验证9窗口/槽位组合；51份源/原生/材质/工具/后端文件逐字节保护。真实Android系统栏/指尖手感/键盘/FPS仍需手机确认。
