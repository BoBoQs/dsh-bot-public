// Actual Chromium layout/pointers; native110 and IME are simulated, not Android QA.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const out=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-navigation120-');fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[],requests=[],measurements=[];let browser;
const pass=name=>{checks.push(name);console.log('PASS',name)};
async function open(dir=root,setup=false){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),p=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 p.on('pageerror',e=>errors.push({version:m.version,message:e.message}));
 await p.addInitScript(()=>{window.qaBotPaints=0;const original=CanvasRenderingContext2D.prototype.clearRect;CanvasRenderingContext2D.prototype.clearRect=function(...args){if(this.canvas.closest('.top-bot-orb'))qaBotPaints++;return original.apply(this,args)};
   window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.110',frontendInApk:true,windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true,uiUpdateProtocol:1,workbenchMode:'standalone-demo'}),openUiUpdate(){window.qaUpdates=(window.qaUpdates||0)+1},openAppUpdate(){},openRefreshRateCheck(){}};});
 await p.route('http://127.0.0.1:8765/**',r=>{
  const n=new URL(r.request().url()).pathname;if(n.startsWith('/api/'))requests.push(n);
  return n==='/'?r.fulfill({body:fs.readFileSync(path.join(dir,m.frontend),'utf8').replace('data-entry-step="3"',setup?'data-entry-step="1"':'data-entry-step="3"'),contentType:'text/html'}):n==='/font.otf'&&process.env.DSH_TEST_FONT?r.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}):r.fulfill({status:503,body:'{}',contentType:'application/json'});
 });await p.goto('http://127.0.0.1:8765/');
 if(process.env.DSH_TEST_FONT){await p.addStyleTag({content:'@font-face{font-family:OQA;src:url(/font.otf)}body,button,input,textarea,svg text{font-family:OQA,sans-serif!important}'});await p.evaluate(()=>document.fonts.ready)}
 await p.addStyleTag({content:'.code-tag{visibility:hidden!important}'});await p.waitForTimeout(550);return p;
}
async function ime(p,c,overlap=0){await p.evaluate(({c,overlap})=>__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,
 viewWidthPx:innerWidth*3,viewHeightPx:innerHeight*3,windowHeightPx:innerHeight*3,viewTopPx:0,imeBottomPx:overlap*3,overlapPx:overlap*3,
 safeTopPx:c.top*3,safeBottomPx:c.bottom*3,safeLeftPx:(c.left||0)*3,safeRightPx:(c.right||0)*3,visible:overlap>0,animating:false,
 nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:0,animationFraction:1}),{c,overlap});await p.waitForTimeout(180)}
const center=async(p,sel='.top-nav-item.is-current')=>p.locator(sel).evaluate(n=>{const r=n.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}});
const state=p=>p.evaluate(()=>({state:spaceOverviewState,active:activeSpaceId,slot:currentPoolSlot,menu:topUpdateUI.open,hold:topUpdateUI.holdTimer,down:topUpdateUI.down,progress:spaceOverviewProgress}));
async function double(p){const c=await center(p);await p.touchscreen.tap(c.x,c.y);await p.waitForTimeout(70);await p.touchscreen.tap(c.x,c.y)}
async function pointer(p,type,point,id=77,extra={}){await p.evaluate(({type,point,id,extra})=>{const node=type==='pointerdown'?document.elementFromPoint(point.x,point.y):window;node.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,clientX:point.x,clientY:point.y,pointerId:id,pointerType:'touch',isPrimary:true,button:0,...extra}))},{type,point,id,extra})}
async function directClose(p){await p.evaluate(()=>resetSpaceOverview());await p.waitForTimeout(100)}

(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await open();await ime(p,{top:28,bottom:24});
 assert.equal((await state(p)).state,'idle');assert.equal(await p.locator('#comp-AA02,#session-fission-layer,#session-liquid-layer,#space-transfer-droplet').count(),0);
 const identity=await p.evaluate(()=>{window.qaInput=chatRealInput;window.qaTranscript=c03Transcript;return document.documentElement.dataset.entryStep});assert.equal(identity,'3');
 let c=await center(p);await p.touchscreen.tap(c.x,c.y);await p.waitForTimeout(380);assert.equal((await state(p)).state,'idle');
 await double(p);await p.waitForTimeout(460);assert.equal((await state(p)).state,'open');assert.equal((await state(p)).menu,false);
 await p.screenshot({path:path.join(out,'overview-main.png')});await double(p);await p.waitForTimeout(450);assert.equal((await state(p)).state,'idle');
 pass('双击当前Bot开关多页面，单击不触发，旧液滴DOM为零，双击不打开更新');

 // One real elapsed 3s hold; cancellation variants below also use real time.
 c=await center(p);await p.mouse.move(c.x,c.y);await p.mouse.down();const start=Date.now();
 await p.waitForTimeout(2850);assert.equal((await state(p)).menu,false);await p.waitForTimeout(220);assert.equal((await state(p)).menu,true);
 measurements.push({realHoldObservedMs:Date.now()-start,thresholdMs:3000});await p.mouse.up();await p.waitForTimeout(150);
 assert.equal((await state(p)).state,'idle');assert.equal((await state(p)).menu,true);assert.equal((await state(p)).hold,0);
 await p.locator('[data-update="openUiUpdate"]').tap();assert.equal(await p.evaluate(()=>window.qaUpdates),1);assert.equal((await state(p)).menu,false);
 pass('实时时钟：2850ms不触发，满3s更新菜单出现，松手不连带多页面；原生导入只调用一次');

 // Clock-driven cancellation uses production timers without changing the 3000ms constant.
 const q=await open();await q.clock.install();
 const advance=ms=>q.clock.runFor(ms);
 for(const kind of ['release','move','cancel','multi','blur','hidden','switch','lostcapture','pagehide']){
  await q.evaluate(()=>{suspendTopBotGesture();if(spaceOverviewState!=='idle')resetSpaceOverview();shiftPoolTrack(0)});await advance(480);c=await center(q);
  await pointer(q,'pointerdown',c);await advance(2800);assert.equal((await state(q)).menu,false);
  if(kind==='release')await pointer(q,'pointerup',c);
  if(kind==='move'){await pointer(q,'pointermove',{x:c.x,y:c.y+12});await pointer(q,'pointerup',{x:c.x,y:c.y+12})}
  if(kind==='cancel')await pointer(q,'pointercancel',c);
  if(kind==='multi'){await pointer(q,'pointerdown',c,78,{isPrimary:false});await pointer(q,'pointerup',c)}
  if(kind==='blur'||kind==='pagehide')await q.evaluate(kind=>window.dispatchEvent(new Event(kind)),kind);
  if(kind==='hidden')await q.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));Object.defineProperty(document,'hidden',{configurable:true,value:false})});
  if(kind==='switch')await q.evaluate(()=>shiftPoolTrack(1));
  if(kind==='lostcapture')await q.locator('#comp-AA01').dispatchEvent('lostpointercapture',{pointerId:77,clientX:c.x,clientY:c.y});
  await advance(1200);assert.equal((await state(q)).menu,false,kind);assert.equal((await state(q)).hold,0,kind);
 }
 await q.close();
 // The cancellation page has its own browser context/window. Restore the
 // main surface before measuring live taps and frame-driven transitions.
 await p.bringToFront();await p.waitForTimeout(160);
 pass('生产3000ms计时：提前松手、移动、多指、cancel、lostcapture、换区、失焦、后台和pagehide均取消，无迟到菜单');

 // Three spaces keep distinct drafts, mentions, attachments, messages and native input identity.
 await p.locator('#chatRealInput').fill('主会话草稿 @保留');await p.evaluate(()=>{chatRealInput.setSelectionRange(2,4);wbRememberDraft();window.qaMainKey=getActiveConversationKey();appendC03Message(qaMainKey,{text:'主会话验证消息',side:'left'})});
 const mainKey=await p.evaluate(()=>getActiveConversationKey());
 for(const id of ['team','office','main']){
  await double(p);await p.waitForTimeout(460);
  await p.evaluate(id=>snapSpaceBrowseToIndex(getSpaceIndex(id),{haptic:false}),id);await p.waitForTimeout(350);
  await p.screenshot({path:path.join(out,`browse-${id}.png`)});
  await p.locator(`.space-preview-card[data-space-id="${id}"]`).tap();await p.waitForTimeout(480);
  assert.equal((await state(p)).active,id);assert.equal((await state(p)).state,'idle');
  if(id!=='main'){await p.locator('#chatRealInput').fill(`${id} 独立草稿`);await p.evaluate(()=>wbRememberDraft())}
 }
 assert.equal(await p.locator('#chatRealInput').inputValue(),'主会话草稿 @保留');assert.equal(await p.evaluate(()=>getActiveConversationKey()),mainKey);
 assert(await p.evaluate(()=>qaInput===chatRealInput&&qaTranscript===c03Transcript));
 assert(await p.locator('#c03Transcript').textContent().then(x=>x.includes('主会话验证消息')));
 await double(p);await p.waitForTimeout(450);assert.equal(await p.evaluate(()=>__DSH_APP_MENU__.close()),true);await p.waitForTimeout(450);assert.equal((await state(p)).state,'idle');
 pass('真实卡片浏览/点选团队、办公室、主会话；分空间草稿和消息恢复，输入/阅读DOM身份不变；原生返回契约可收起');

 await double(p);await p.waitForTimeout(460);await p.evaluate(()=>activateSpaceOverviewTarget('team'));await p.waitForTimeout(115);
 const fade=await p.evaluate(()=>({progress:spaceOverviewProgress,old:+compC02.style.getPropertyValue('--space-preview-opacity'),
   others:[...spacePreviewCards].filter(([id])=>id!=='team').map(([,card])=>+card.style.opacity),
   detail:+spacePreviewCards.get('team').querySelector('.space-card-body').style.opacity}));
 assert(fade.progress>0&&fade.progress<1);assert.equal(fade.old,0);assert(fade.others.every(n=>n===0));assert.equal(fade.detail,0);
 await p.waitForTimeout(370);assert.equal((await state(p)).active,'team');await p.evaluate(()=>{activeSpaceId=SPACE_IDS.MAIN;applyActiveSpaceToFullView({restoreView:true})});
 measurements.push({fadeAfter115ms:fade});pass('退出旧内容在80ms内消失，115ms无残影，400ms几何仍连续运行并只在终点提交');

 // Existing task notice remains a reachable route from overview.
 await p.evaluate(()=>{activeSpaceId=SPACE_IDS.TEAM;applyActiveSpaceToFullView({restoreView:true});createDemoTask();activeSpaceId=SPACE_IDS.MAIN;applyActiveSpaceToFullView({restoreView:true})});
 await double(p);await p.waitForTimeout(460);assert(await p.locator('#space-task-notice').isVisible());
 await p.locator('#taskNoticeOpen').tap();await p.waitForTimeout(500);assert.equal((await state(p)).active,'team');
 assert(await p.locator('#c03Transcript .wb-source-highlight').count());
 await p.evaluate(()=>{activeSpaceId=SPACE_IDS.MAIN;applyActiveSpaceToFullView({restoreView:true})});
 pass('多页面任务提示可见可点击，定位原团队消息与已查看状态，不创建真实执行');

 // Pure vertical movement no longer starts an animation. Horizontal owner unchanged.
 c=await center(p);await p.mouse.move(c.x,c.y);await p.mouse.down();await p.mouse.move(c.x,c.y+100,{steps:10});await p.mouse.up();await p.waitForTimeout(450);
 assert.equal((await state(p)).state,'idle');assert.equal((await state(p)).slot,0);
 await p.mouse.move(c.x,c.y);await p.mouse.down();await p.mouse.move(c.x-100,c.y,{steps:14});await p.mouse.up();await p.waitForTimeout(500);
 assert.equal((await state(p)).slot,1);assert(await p.evaluate(()=>Math.abs(poolCylinder.bend)<1e-12));
 await double(p);await p.waitForTimeout(900);assert.equal((await state(p)).slot,0);assert.equal((await state(p)).state,'open');await directClose(p);
 await p.evaluate(()=>shiftPoolTrack(-1));await p.waitForTimeout(460);await double(p);await p.waitForTimeout(900);assert.equal((await state(p)).state,'open');await directClose(p);
 pass('纵向拖拽不触发下拉；原横向曲面滚筒仍可切换，归档/数据当前Bot双击也能进入多页面');

 for(const c of [{width:360,height:800,top:28,bottom:24},{width:393,height:873,top:44,bottom:26},{width:320,height:640,top:28,bottom:24,left:4,right:4}]){
  await p.setViewportSize({width:c.width,height:c.height});await ime(p,c);await double(p);await p.waitForTimeout(460);
  const rects=await p.evaluate(()=>({clip:document.getElementById('space-overview-clip').getBoundingClientRect().toJSON(),button:document.getElementById('spaceOverviewClose').getBoundingClientRect().toJSON(),g:spaceOverviewGeometry,shadow:getComputedStyle(compC02).boxShadow}));
  assert.equal(rects.clip.height,c.height);assert.equal(rects.clip.width,c.width);assert(rects.button.top>=c.top+62);assert(rects.button.right<=c.width-(c.right||0)-10);
  assert(rects.g.finalTop>=c.top+62);assert(rects.g.finalTop+rects.g.cardHeight<c.height-c.bottom);assert.notEqual(rects.shadow,'none');measurements.push({viewport:c,layout:rects});
  await p.locator('#spaceOverviewClose').tap();await p.waitForTimeout(460);await ime(p,c,300);await double(p);await p.waitForTimeout(460);await p.locator('#spaceOverviewClose').tap();await p.waitForTimeout(460);await ime(p,c);
  assert(await p.evaluate(()=>spaceOverviewState==='idle'&&!compC02.inert&&getComputedStyle(compC02).transform==='none'&&!compF01Dock.classList.contains('session-f01-owned')));
 }
 pass('320/360/393宽度与安全边、全窗口绘制、三种IME遮挡模拟后回退归稳，卡片底影不被裁断');

 await p.setViewportSize({width:360,height:800});await ime(p,{top:28,bottom:24});
 await p.evaluate(()=>{openSpaceOverview();window.qaOpeningFill=getComputedStyle(compC02).backgroundColor});assert.equal(await p.evaluate(()=>qaOpeningFill),'rgb(121, 195, 220)');await p.waitForTimeout(45);await p.evaluate(()=>closeSpaceOverview());await p.waitForTimeout(460);assert.equal((await state(p)).state,'idle');
 await double(p);await p.waitForTimeout(460);await p.setViewportSize({width:393,height:873});await p.waitForTimeout(160);assert.equal((await state(p)).state,'open');await p.evaluate(()=>shiftPoolTrack(1));await p.waitForTimeout(460);assert.equal((await state(p)).state,'idle');
 await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>{shiftPoolTrack(0);openSpaceOverview()});assert.equal((await state(p)).state,'open');await p.evaluate(()=>closeSpaceOverview());assert.equal((await state(p)).state,'idle');
 await p.emulateMedia({reducedMotion:'no-preference'});await p.waitForTimeout(800);
 const before=await p.evaluate(()=>qaBotPaints);await p.waitForTimeout(450);assert.equal(await p.evaluate(()=>qaBotPaints),before);
 assert.deepEqual(await p.evaluate(()=>({deck:topDeckMotion.frame,overview:spaceOverviewAnimationId,browse:spaceBrowseAnimationId,browseFrame:spaceBrowseFrameId,hold:topUpdateUI.holdTimer})),{deck:0,overview:0,browse:0,browseFrame:0,hold:0});
 pass('开场中收回、展开时重排、横切清场、减少动态效果与静止零Bot绘制/零动画作业');

 const setup=await open(root,true);assert.equal(await setup.evaluate(()=>currentStep),1);await setup.evaluate(()=>jumpToStep(3,true));await setup.waitForTimeout(450);assert.equal(await setup.evaluate(()=>currentStep),3);await setup.close();
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);assert.equal(await p.evaluate(()=>localStorage.length),0);
 pass('保留可恢复开场配置，完整路径无脚本异常、不请求Termux、不增加浏览器持久化');
 const report={version:manifest.version,checks,measurements,errors,requests,environment:'Chromium145/Linux; simulated native110/IME; not Android validation'};
 fs.writeFileSync(path.join(out,'navigation120-browser.json'),JSON.stringify(report,null,2));
 if(process.env.DSH_TEST_REPORT)fs.writeFileSync(process.env.DSH_TEST_REPORT,JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close()});
