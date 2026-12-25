# UI130 / APK124 维护规范

当前正式页4脚本/415顶层函数。currentPoolSlot是唯一选区；topDeckMotion只保存显示姿态并持有单有限导航RAF；spaceOverviewState持有多页面身份。原生124仍是唯一IME/窗口/刷新率/更新入口，不为纯UI虚增APK。

updateBotOrbitGeometry只按稳定完整窗口和安全区计算凹印、三槽与命中逆变换，不读取IME制造Bot/卡头避让。projectTopDeck和projectPoolCylinder在原同一RAF投影，停稳撤曲面filter。不能恢复已删除projectBotOrbitContent、botOrbitAngleAtX、轨道内容mask或读数消隐。连续拖动不限制为一格；快速手势预算共享small/large×.55，普通卡仍320/400ms。

C03沿现有scroll/gesture owner记录实际上下文滚动，只给compE01投影c03-is-reading。渐消80ms、停滚确认100ms后渐显120ms；不移动输入框、标题或阅读窗，不恢复c03-is-scrolling的82px位移，也不增闲置轮询。IME/换池/多页面/后台沿原复位入口清理。

setA04View只投影原a04-library-mode、inert/aria-hidden；两页DOM保留，通过CSS opacity/translate接续过渡。文件夹expanded、rows和项目身份沿原业务。syncA04SessionViewport保持38px行高，键盘只限制内部滚动窗口；API字段保持52px，wbD02InputLayout/wbD02ApplyLayout仍唯一InputFrame/固定预算入口。

:root统一control/list radius、control height、content inset/relief与原depth tokens。真实列表阴影用scroll padding、overflow-clip-margin留绘制余量，不能用同色盖片或伪边线遮盖。F01原DOM和实时光学整体保持；内部原生滚动不等于元素压缩或静止阴影误裁。

当前必要测试：tests/*130*和UiBundleReleaseCheck.java；8份报告见VALIDATION。scope保护397函数token及54其他生产文件；全局滚动状态语句有本轮明确调整，不能宣称所有脚本逐字相同。旧129和114/115测试按原路径无损封存，历史坐标断言不作当前验收。

改动先定位原定义/调用点，禁止追加同名覆盖、第二套状态或监听。永久预防记录保留原字节，私钥/凭据/真实数据不入包。后续从冻结130复制递增，依次check_frontend、必要测试、签名验签、release seal/build；不得改已交付同版本。

132修复后的当前门禁：不能替换导航owner接口来接Bot素材；原有导航函数需全部存在。新UI签名必须匹配signing.json登记的原证书。使用130导航回归比较130导航/DOM/CSS与其他生产文件，使用release_browser检查实际APK启动握手；语法通过不能代表运行通过。历史130报告已归档，当前验证看VALIDATION及qa132-verification.json。
