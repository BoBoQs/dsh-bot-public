# UI113 三Bot顶栏

基线：冻结112 / 1e440577af691596f9d6001466c1d8e1313f51c6198219d3c07e8f63c13d01cc。正式源码由manifest.frontend定位；原生仍110/最低1704110。

## 职责与交互

| 原按钮 | Bot职责胶囊 | 原功能池 |
| --- | --- | --- |
| comp-A03 | 归档bot | A04工作文件夹/项目库 |
| comp-C01 | 会话bot | C02会话/F01，向下拉进入原三空间 |
| comp-D01 | 数据bot | D02模型配置/拓展市场/Token |

前台Bot正面居中；两侧后排Bot较小、略高，显示背缝而不显示眼睛。胶囊随各自Bot移动、文字不转向，当前胶囊银霜白，后排淡蓝。点击胶囊/球体或左右拖动切换，双击前台仍进入原更新菜单。短拖/取消回当前，拖动过程中可反向或重新按住接回。

## 单一状态与渲染链

currentPoolSlot唯一持有选区；topDeckMotion只存临时position/手势采样、DOM和有界画布缓存，不复制业务身份。原handleTopBarPointer*负责方向判定、纵向分流和取消；沿同一监听通道与单有限RAF，无静止表情循环。

getTopBotPose按三等分浅圆轨计算sin横向位移与cos深度，depth控制缩放/轻微纵向高差/z。头yaw用另一条连续曲线：后排约150度背向，前移时先转头，经过侧脸后正视；跨背后180度以同一球面连续衔接。朝向由当前连续position决定，快速反向不切换两套脸图或重置相位。身体没有rotateZ或滚动轴。

paintTopBot绘制48px球体、固定世界受光和底影；球面上的眼/眉/小嘴/背缝绕Y转动。采样多边形与z>=0半球裁切，侧脸五官沿球面压缩/消失，背面不会透眼。不用脸图淡入替换；基础回头时眼形轻微张开，暂不做丰富表情。Canvas最大96px，yaw/interest/DPR不变直接复用，不读页面背景或采集内容。

projectTopDeck只投影样式与画布；settleTopDeck按模3取最短路，消费small320与共享曲线，原功能池large400保持。归一化终态前后物理姿态相同。宽/安全边变化沿原scheduleSessionGeometryRefresh重排，防止旧坐标点击偏移；无额外RO/viewport监听。

## 原功能保护

AA01仍62px宿主/safeTop+4，内容顶/底10px边距不变。三个原button身份、titleBarText/tokenCounter节点及可访问描述保留。AA02平时隐藏，只供原纵向三空间；活动时隐藏会话Bot、继续原标题转移/回融，源宽按AA01宿主可用宽而非96px按钮约束。F01/IME、各功能池和独立演示不改owner。53份其他生产文件逐字保持。

## 验证入口

- tests/top_bot113_scope.py：对冻结112重放17处精确替换，保护生产文件/生成脚本/原DOM及永久预防记录，逐字核验95–99历史ZIP。
- tests/top_bot113_browser.cjs：实际Chromium像素/矩阵/鼠标/CDP触摸、反向/取消/重入、三宽度/安全边/减少动态效果、纵向进退、更新和模拟原生IME。
- c02_composer、d02_dashboard、a04_sessions：原业务回归；UiBundleReleaseCheck：生产Java解析器验签/兼容/破坏拒绝。

详见VALIDATION。Android真机/WebView手感和120Hz仍需实测。112固定z/不缩放/不循环旧规则已由本轮明确三Bot空间需求覆盖；真实多Agent和任务来访未实现。
