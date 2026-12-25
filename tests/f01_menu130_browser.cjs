// Actual Chromium layout/pointers; native124 and IME are simulated, not Android QA.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const out=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-f01-menu124-');fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[],requests=[],measurements=[];let browser;
const pass=name=>{checks.push(name);console.log('PASS',name)};
async function open(dir=root,setup=false){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),p=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 p.on('pageerror',e=>errors.push({version:m.version,message:e.message}));
 await p.addInitScript(()=>{window.qaBotPaints=0;const original=CanvasRenderingContext2D.prototype.clearRect;CanvasRenderingContext2D.prototype.clearRect=function(...args){if(this.canvas.closest('.top-bot-orb'))qaBotPaints++;return original.apply(this,args)};
   window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.124',frontendInApk:true,windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true,uiUpdateProtocol:1,workbenchMode:'standalone-demo'}),openUiUpdate(){window.qaUpdates=(window.qaUpdates||0)+1},openAppUpdate(){},openRefreshRateCheck(){}};});
 await p.route('http://127.0.0.1:8765/**',r=>{
  const n=new URL(r.request().url()).pathname;if(n.startsWith('/api/'))requests.push(n);
  return n==='/'?r.fulfill({body:fs.readFileSync(path.join(dir,m.frontend),'utf8').replace('data-entry-step="3"',setup?'data-entry-step="1"':'data-entry-step="3"'),contentType:'text/html'}):n==='/font.otf'&&process.env.DSH_TEST_FONT?r.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}):r.fulfill({status:503,body:'{}',contentType:'application/json'});
 });await p.goto('http://127.0.0.1:8765/');
 if(process.env.DSH_TEST_FONT){await p.addStyleTag({content:'@font-face{font-family:OQA;src:url(/font.otf)}body,button,input,textarea,svg text{font-family:OQA,sans-serif!important}'});await p.evaluate(()=>document.fonts.ready)}
 await p.waitForTimeout(550);return p;
}
async function ime(p,c,overlap=0){await p.evaluate(({c,overlap})=>__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,
 viewWidthPx:innerWidth*3,viewHeightPx:innerHeight*3,windowHeightPx:innerHeight*3,viewTopPx:0,imeBottomPx:overlap*3,overlapPx:overlap*3,
 safeTopPx:c.top*3,safeBottomPx:c.bottom*3,safeLeftPx:(c.left||0)*3,safeRightPx:(c.right||0)*3,visible:overlap>0,animating:false,
 nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:0,animationFraction:1}),{c,overlap});await p.waitForTimeout(180)}
const wait=async p=>{await p.waitForTimeout(460);await p.waitForFunction(()=>compF01.getAnimations().every(a=>a.playState!=='running'))};
const state=p=>p.evaluate(()=>({mode:f01ActivePoolIndex,height:compF01.offsetHeight,detail:f01ConfigDetail?.type||null,
  pressed:Boolean(f01ModelPress),jobs:topDeckMotion.frame,pools:f01FunctionPools.filter(n=>!n.inert).map(n=>n.id),glass:DSHF01Glass.inspect(),config:wbPlain(wbConfig()),dialogs:document.querySelectorAll('dialog[open]').length}));
const point=async(p,sel)=>p.locator(sel).evaluate(n=>{const r=n.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}});
const hit=async(p,sel)=>p.locator(sel).evaluate(n=>{const r=n.getBoundingClientRect();return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))});
async function hold(p){const c=await point(p,'#f01ModelTrigger');await p.mouse.move(c.x,c.y);await p.mouse.down();await p.waitForTimeout(475);await p.mouse.up();await wait(p)}
async function swipe(p,sel,axis,distance){const s=await p.context().newCDPSession(p),c=await point(p,sel);
 const start={x:c.x+(axis==='x'?Math.min(70,Math.abs(distance)/2):0),y:c.y+(axis==='y'?Math.min(60,Math.abs(distance)/2):0)};
 await s.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
 for(let i=1;i<=10;i++){await s.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x-(axis==='x'?distance*i/10:0),y:start.y-(axis==='y'?distance*i/10:0)}]});await p.waitForTimeout(12)}
 await s.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await s.detach();await p.waitForTimeout(250);
}
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});const p=await open();await ime(p,{top:28,bottom:24});await p.waitForFunction(()=>!DSHF01Glass.inspect().warming);
 await p.evaluate(()=>{window.qaInput=chatRealInput;window.qaShell=document.getElementById('f01InputShell')});
 for(const selector of['#btnAttach','#btnAgentConfig']){await p.locator(selector).tap();await wait(p);assert.equal((await state(p)).height,320);assert.equal((await state(p)).dialogs,0)}
 const visibleText=await p.locator('#f01FunctionPanel').textContent();assert(!/返回资料|本地演示|执行端未连接/.test(visibleText));
 assert.equal(await p.locator('#btnWorkspaceSelect,.wb-config-state,.f01-directory-return').count(),0);
 assert.deepEqual(await p.locator('#f01QuickMenu button').evaluateAll(xs=>xs.map(n=>n.id)),['btnSchedule','btnAttach','btnAgentConfig']);
 await p.screenshot({path:path.join(out,'configuration.png')});pass('去掉占位文字和返回资料条；菜单外框320px，原三个入口保持，不产生浮窗');


 const order=await p.locator('#f01ConfigSurface').evaluate(n=>[...n.children].map(n=>n.id||n.classList[0]));
 assert.deepEqual(order,['f01ModelArea','f01-reasoning-row','f01-permission-row','f01-mode-row']);
 assert.equal(await p.locator('#f01WorkspaceSelected,.f01-workspace-selected,.f01-workspace-footer').count(),0);
 assert.match(await p.locator('#f01ModelTrigger').getAttribute('aria-label'),/点击或长按/);
 assert.notEqual(await p.locator('#f01ModelTrigger').evaluate(n=>getComputedStyle(n,'::after').content),'none');
 await p.locator('#f01ModelTrigger').tap();await wait(p);
 const alignment=await p.evaluate(()=>{const label=document.querySelector('.f01-model-label'),text=document.createRange();text.selectNodeContents(label);
  const first=document.createRange();first.selectNodeContents(f01ModelList.querySelector('strong'));return{label:text.getBoundingClientRect().toJSON(),first:first.getBoundingClientRect().toJSON()}});
 assert(Math.abs(alignment.label.top-alignment.first.top)<1,'label/first model text baseline');measurements.push({alignment});
 await p.keyboard.press('Escape');await wait(p);
 pass('模型/强度顺序互换，右侧下拉提示可见，展开模型标签与首排文字对齐，重复当前路径DOM与引用已删除');
 assert.equal((await state(p)).config.workMode,'standard');
 const names=await p.locator('#f01ModeTrack button').allTextContents();assert.deepEqual(names.slice(0,4),['标准','PTC','极简','创造']);assert(!names.includes('对话')&&!names.includes('Agent'));assert.equal(names.length,4);
 assert.equal(await p.locator('#f01ModeTrack').evaluate(n=>getComputedStyle(n).overflowX),'auto');
 await p.locator('[data-f01-mode="creative"]').tap();assert.equal((await state(p)).config.workMode,'creative');
 assert.equal((await state(p)).height,320);assert.equal((await state(p)).dialogs,0);pass('只显示标准/PTC/极简/创造，移除对话/Agent；模式保留原生横滚，选择不改变外框');

 await p.locator('[data-f01-action="mode-new"]').tap();await p.waitForTimeout(100);assert.equal((await state(p)).detail,'mode-create');assert.equal(await p.locator('#f01ModeName').evaluate(n=>document.activeElement===n),true);
 await p.locator('#f01ModeCreate button[type=submit]').tap();assert(await p.locator('#f01ModeHint').textContent().then(s=>s.includes('1–12')));
 await p.locator('#f01ModeName').fill('标准');await p.locator('#f01ModeName').press('Enter');assert.equal(await p.locator('#f01ModeHint').textContent(),'名称已存在');
 await p.locator('#f01ModeName').fill('读码');await p.locator('#f01ModeName').press('Enter');await wait(p);let m=await state(p);const custom=m.config.workMode;
 assert.equal(m.detail,null);assert(m.config.customModes.some(n=>n.id===custom&&n.name==='读码'));assert.equal(await p.locator('#f01ModeTrack [aria-selected=true]').textContent(),'读码');assert.equal(m.height,320);assert.equal(m.dialogs,0);
 await p.setViewportSize({width:320,height:800});await ime(p,{top:28,bottom:24});await wait(p);
 await p.locator('#f01ModeTrack').evaluate(n=>n.scrollLeft=0);const initialX=await p.locator('#f01ModeTrack').evaluate(n=>n.scrollLeft);await swipe(p,'#f01ModeTrack','x',100);assert(await p.locator('#f01ModeTrack').evaluate(n=>n.scrollLeft)>initialX+10);await p.setViewportSize({width:360,height:800});await ime(p,{top:28,bottom:24});await wait(p);
 await p.locator('[data-f01-action="mode-new"]').tap();await p.locator('#f01ModeName').fill('不保存');await p.locator('[data-f01-action="mode-cancel"]').tap();assert.equal((await state(p)).config.customModes.length,1);
 pass('＋在菜单原位新增模式，名称校验/重名/保存/取消可用，原配置与选中项联动，无dialog');

 for(const [selector,key,value]of[['[data-f01-reasoning="low"]','reasoningLevel','low'],['[data-f01-permission="read-only"]','permissionMode','read-only']]){
  await p.locator(selector).tap();assert.equal((await state(p)).config[key],value);assert.equal((await state(p)).dialogs,0);
 }
 await p.evaluate(()=>{setF01FunctionMode(null);shiftPoolTrack(1);wbD02UI.focus='service';renderD02Page({reuse:true})});await wait(p);
 assert.equal(await p.locator('.d02-param-track[aria-label="推理"] [aria-checked=true]').textContent(),'低');assert.equal(await p.locator('.d02-param-track[aria-label="权限"] [aria-checked=true]').textContent(),'只读');
 await p.locator('.d02-param-track[aria-label="推理"] button').filter({hasText:'高'}).tap();assert.equal(await p.locator('#f01StrengthBadge').textContent(),'高');
 await p.evaluate(()=>shiftPoolTrack(0));await wait(p);await p.locator('#btnAgentConfig').tap();await wait(p);pass('权限和强度直接在菜单内选择；数据页配置双向联动、无弹出配置窗');

 await p.locator('#f01ModelTrigger').tap();await wait(p);assert.equal((await state(p)).detail,'models');await p.keyboard.press('Escape');await wait(p);
 let c=await point(p,'#f01ModelTrigger');await p.mouse.move(c.x,c.y);await p.mouse.down();await p.waitForTimeout(330);assert.equal((await state(p)).detail,null);await p.mouse.up();await wait(p);assert.equal((await state(p)).detail,'models');await p.keyboard.press('Escape');await wait(p);
 const cancelled=await point(p,'#f01ModelTrigger');await p.mouse.move(cancelled.x,cancelled.y);await p.mouse.down();await p.mouse.move(cancelled.x+12,cancelled.y);await p.mouse.up();await wait(p);assert.equal((await state(p)).detail,null,'cancelled drag must not become a click');
 await p.evaluate(()=>{wbState.profiles.qa={profileId:'qa',alias:'主配置',providerType:'deepseek',enabled:true,supportedModels:Array.from({length:15},(_,i)=>`Model-${i+1}`)};renderAgentConfig()});
 const oldRect=await p.locator('#f01ModelArea').boundingBox();await hold(p);m=await state(p);assert.equal(m.detail,'models');assert.equal(m.height,320);assert.equal(m.dialogs,0);assert.equal(await p.locator('#f01ModelList button').count(),16);
 const floating=await p.locator('#f01ModelArea').boundingBox();assert(floating.y<oldRect.y);assert(oldRect.y-floating.y<8);assert(floating.width>oldRect.width);assert.equal(await p.locator('.f01-model-label').textContent(),'模型');
 const optics=await p.evaluate(()=>({top:getComputedStyle(f01ModelFrame,'::before').backdropFilter,bottom:getComputedStyle(f01ModelFrame,'::after').backdropFilter,
 mask:getComputedStyle(f01ModelFrame,'::before').maskImage,background:getComputedStyle(f01ConfigSurface.querySelector('.f01-config-background')).filter,
 area:document.getElementById('f01ModelArea').getBoundingClientRect().toJSON(),menu:compF01.getBoundingClientRect().toJSON()}));
 assert.equal(optics.top,'blur(4px)');assert.equal(optics.bottom,'blur(4px)');assert(optics.mask.includes('linear-gradient'));assert.equal(optics.background,'blur(3px)');assert(optics.area.top>optics.menu.top);
 measurements.push({modelExpansion:optics});await p.screenshot({path:path.join(out,'models.png')});
 const scrollY=await p.locator('#f01ModelList').evaluate(n=>n.scrollTop);await swipe(p,'#f01ModelList','y',120);assert(await p.locator('#f01ModelList').evaluate(n=>n.scrollTop)>scrollY+15);
 await p.screenshot({path:path.join(out,'model-scroll.png')});
 await p.locator('[data-f01-model="Model-5"]').tap();await wait(p);assert.equal((await state(p)).config.modelId,'Model-5');assert.equal((await state(p)).config.providerProfileId,'qa');assert.equal((await state(p)).detail,null);
 pass('单击和450ms长按均打开原模型内页，同DOM轻微上浮放大、背景模糊，原生竖滚/双边blur/原身份选择保持');

 await hold(p);await p.locator('[data-f01-model="Model-5"]').press('ArrowDown');assert.equal(await p.evaluate(()=>document.activeElement.dataset.f01Model),'Model-6');
 await p.keyboard.press('Enter');await wait(p);assert.equal((await state(p)).config.modelId,'Model-6');assert.equal((await state(p)).detail,null);
 await p.locator('#f01ModelTrigger').press('Enter');await wait(p);assert.equal((await state(p)).detail,'models');await p.keyboard.press('Escape');await wait(p);assert.equal((await state(p)).detail,null);assert.equal((await state(p)).mode,1);
 await hold(p);const blurred=await p.locator('.f01-mode-row').boundingBox();await p.touchscreen.tap(blurred.x+5,blurred.y+8);await wait(p);assert.equal((await state(p)).detail,null);assert.equal((await state(p)).mode,1);
 await hold(p);assert.equal(await p.evaluate(()=>__DSH_APP_MENU__.close()),true);await wait(p);assert.equal((await state(p)).detail,null);assert.equal((await state(p)).mode,1);
 assert.equal(await p.evaluate(()=>__DSH_APP_MENU__.close()),true);await wait(p);assert.equal((await state(p)).mode,-1);
 pass('模型键盘上下/Enter、Escape、点击模糊区、系统返回分层回退；模型内页与菜单均无外部浮窗');

 await p.locator('#btnAttach').tap();await wait(p);assert.equal((await state(p)).mode,0);assert(await hit(p,'#f01WorkspaceList'));
 await p.locator('#f01WorkspaceNew').tap();await p.locator('#f01WorkspaceName').fill('菜单目录');await p.locator('#f01WorkspaceConfirm').tap();await p.waitForTimeout(120);
 await p.locator('.f01-workspace-folder[data-folder-name="菜单目录"]').tap();await p.locator('#f01WorkspaceUse').tap();assert.equal(await p.evaluate(()=>f01WorkspaceState.selectedPath),'/dsh-workspace/菜单目录');
 const resourceHeight=(await state(p)).height;await p.locator('[data-f01-action="project"]').tap();await wait(p);assert.equal((await state(p)).mode,2);assert.equal((await state(p)).height,resourceHeight);assert.equal((await state(p)).dialogs,0);
 await p.screenshot({path:path.join(out,'project-files.png')});await p.locator('[data-f01-action="project"]').tap();await wait(p);assert.equal((await state(p)).mode,0);
 await p.locator('[data-f01-action="project"]').tap();await wait(p);const count=await p.evaluate(()=>wbAttachmentList().length);
 await p.locator('#f01ProjectList [data-project-file]').first().tap();await wait(p);assert.equal(await p.evaluate(()=>wbAttachmentList().length),count+1);assert.equal((await state(p)).mode,-1);
 await p.locator('#btnAttach').tap();await wait(p);const picker=p.waitForEvent('filechooser');await p.locator('[data-f01-action="upload"]').tap();await(await picker).setFiles({name:'menu124.txt',mimeType:'text/plain',buffer:Buffer.from('menu check')});
 await p.waitForFunction(()=>wbAttachmentList().some(n=>n.name==='menu124.txt'&&n.status==='local-ready'));assert.equal(await p.evaluate(()=>qaInput===chatRealInput&&qaShell===document.getElementById('f01InputShell')),true);
 pass('资料直接目录操作，项目文件在相同大小菜单中选择/回退并保留附件身份，原上传/输入DOM保持');

 await p.locator('#btnAgentConfig').tap();await wait(p);await p.evaluate(id=>{wbSetConfig(wbWorkspace(),{workMode:id});wbAttachmentList().splice(0);renderAttachmentDraft()},custom);
 await p.locator('#btnAgentConfig').tap();await wait(p);await p.locator('#chatRealInput').fill('检查模式快照');await p.locator('#btnSend').tap();await p.waitForTimeout(120);
 const snap=await p.evaluate(()=>wbState.messages[getActiveConversationKey()].at(-1).agentConfig);assert.equal(snap.workMode,custom);assert.equal(snap.customModes.length,1);
 await p.evaluate(()=>wbSetConfig(wbWorkspace(),{workMode:'standard'}));assert.equal(snap.workMode,custom);
 const admission=await p.evaluate(()=>['standard','ptc','minimal','creative','chat','agent','unknown'].map(workMode=>[workMode,wbModeCanExecute({workMode})]));assert.deepEqual(admission.map(n=>n[1]),[true,true,true,true,true,false,false]);
 pass('新模式和自定义名称进入原消息配置快照；普通纯文本适配保持，Agent/未知值不被伪造为真实执行');

 for(const viewport of[{width:320,height:640,top:28,bottom:24,left:4,right:4},{width:360,height:800,top:28,bottom:24},{width:393,height:873,top:44,bottom:26}]){
  await p.setViewportSize({width:viewport.width,height:viewport.height});await ime(p,viewport);let heights=[];
  for(const index of[0,1,2]){if(index===2)await p.evaluate(()=>chooseProjectAttachment());else await p.evaluate(i=>setF01FunctionMode(i),index);await wait(p);m=await state(p);heights.push(m.height);
   const r=await p.locator('#comp-F01').boundingBox();assert(r.y>viewport.top+62);assert(r.x>= (viewport.left||0));assert(r.x+r.width<=viewport.width-(viewport.right||0));assert(r.y+r.height<=viewport.height-viewport.bottom);assert.equal(m.glass.active.height,m.height);assert(m.glass.cacheSize<=8&&m.glass.decodedBytes<=10*1024*1024);
  }assert.deepEqual(heights,[320,320,320]);
  await p.evaluate(()=>setF01FunctionMode(0));await wait(p);
  const attachment=await p.evaluate(()=>{const b=n=>n.getBoundingClientRect().toJSON();return{actions:b(f01ResourceActions),list:b(f01WorkspaceList),toolbar:b(document.querySelector('.f01-workspace-toolbar')),buttons:[...f01ResourceActions.children].map(b)}});
  assert(attachment.actions.top>=attachment.list.bottom+6);assert(attachment.toolbar.bottom<=attachment.list.top-6);
  assert(attachment.buttons.every(n=>n.height===38&&n.width>65));assert(await hit(p,'[data-f01-action="upload"]'));assert(await hit(p,'[data-f01-action="project"]'));assert(await hit(p,'#f01WorkspaceUse'));
  await p.screenshot({path:path.join(out,'attachment-'+viewport.width+'.png')});
  await p.evaluate(()=>setF01FunctionMode(1));await wait(p);await p.screenshot({path:path.join(out,'config-'+viewport.width+'.png')});
  for(const mode of[null,0,1]){await p.evaluate(i=>setF01FunctionMode(i),mode);await wait(p);await p.waitForTimeout(600);
   const corners=await p.evaluate(()=>{const shell=compF01.getBoundingClientRect();return ['btnSchedule','btnSend'].map(id=>{const r=document.getElementById(id).getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;return{id,x:id==='btnSchedule'?cx-shell.left:shell.right-cx,y:shell.bottom-cy,edgeGap:Math.min(r.left-shell.left,shell.right-r.right,shell.bottom-r.bottom)}})});
   for(const c of corners){assert(Math.abs(c.x-c.y)<.1,JSON.stringify({viewport,mode,corners}));assert(c.edgeGap>=9);assert(c.x<=30)}
   measurements.push({viewport:viewport.width,mode,corners});
  }

  await p.evaluate(()=>setF01FunctionMode(1));await wait(p);await p.locator('[data-f01-action="mode-new"]').tap();await p.locator('#f01ModeName').fill('键盘模式');await ime(p,viewport,280);await wait(p);
  await p.locator('#f01ModeName').scrollIntoViewIfNeeded();assert(await hit(p,'#f01ModeName'));assert((await state(p)).height<=320);
  const modeBox=await p.locator('#comp-F01').boundingBox(),modeInput=await p.locator('#f01ModeName').boundingBox();
  assert(modeBox.y>=viewport.top+62);assert(modeBox.y+modeBox.height<=viewport.height-280+1);assert(modeInput.y+modeInput.height<=viewport.height-280+1);
  await p.locator('[data-f01-action="mode-cancel"]').tap();await ime(p,viewport);await p.evaluate(()=>setF01FunctionMode(0));await wait(p);
  await p.locator('#f01WorkspaceNew').tap();await ime(p,viewport,280);await wait(p);await p.locator('#f01WorkspaceName').scrollIntoViewIfNeeded();assert(await hit(p,'#f01WorkspaceName'));
  const directoryBox=await p.locator('#comp-F01').boundingBox(),directoryInput=await p.locator('#f01WorkspaceName').boundingBox();
  assert(directoryBox.y>=viewport.top+62);assert(directoryBox.y+directoryBox.height<=viewport.height-280+1);assert(directoryInput.y+directoryInput.height<=viewport.height-280+1);
  await p.locator('#f01WorkspaceCancel').tap();await ime(p,viewport);await p.evaluate(()=>setF01FunctionMode(null));await wait(p);measurements.push({viewport,normalHeights:heights});
 }
 pass('三宽度所有菜单同320px；模型/项目不改变面积，短IME窗口按同一预算限高且两个原位输入可达，实时玻璃缓存有界');

 await p.setViewportSize({width:360,height:800});await ime(p,{top:28,bottom:24});await p.evaluate(()=>setF01FunctionMode(1));await wait(p);await hold(p);
 const ready=await p.evaluate(async()=>{setF01ConfigDetail(null);const begin=performance.now();await Promise.allSettled(f01ModelFrame.getAnimations().map(a=>a.ready));return performance.now()-begin});await p.waitForTimeout(115);
 assert.equal(await p.locator('#f01ModelFrame').evaluate(n=>getComputedStyle(n).opacity),'0');assert.equal(await p.locator('#f01ModelFrame').evaluate(n=>getComputedStyle(n).visibility),'hidden');measurements.push({modelExitAfter115ms:true,compositorReadyMs:ready});
 for(let i=0;i<12;i++){await p.evaluate(i=>setF01ConfigDetail(i%2?'models':null),i);await p.waitForTimeout(20)}await p.evaluate(()=>setF01ConfigDetail(null));await wait(p);assert.equal((await state(p)).detail,null);assert.equal((await state(p)).pools.length,1);
 await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>setF01ConfigDetail('models'));await p.waitForTimeout(30);assert.equal((await state(p)).height,320);await p.evaluate(()=>setF01FunctionMode(null));await p.waitForTimeout(30);await p.emulateMedia({reducedMotion:'no-preference'});await wait(p);
 pass('模型退出沿80ms快渐消、320ms局部几何接续；快速反向/减少动态效果保持单一详情，无残留命中层');

 const q=await open();await q.clock.install();await q.evaluate(()=>setF01FunctionMode(1));await q.clock.runFor(500);
 for(const kind of['release','move','cancel','multi','lostcapture','blur','hidden','pagehide','menu','workspace']){
  await q.evaluate(()=>{setF01ConfigDetail(null);setF01FunctionMode(1)});await q.clock.runFor(400);const c=await point(q,'#f01ModelTrigger');
  const dispatch=(type,extra={})=>q.locator('#f01ModelTrigger').dispatchEvent(type,{bubbles:true,cancelable:true,pointerId:77,pointerType:'touch',isPrimary:true,button:0,clientX:c.x,clientY:c.y,...extra});
  await dispatch('pointerdown');await q.clock.runFor(330);
  if(kind==='release')await dispatch('pointerup');if(kind==='move')await dispatch('pointermove',{clientX:c.x+12});if(kind==='cancel')await dispatch('pointercancel');
  if(kind==='multi')await dispatch('pointerdown',{pointerId:78,isPrimary:false});if(kind==='lostcapture')await dispatch('lostpointercapture');
  if(['blur','pagehide'].includes(kind))await q.evaluate(k=>window.dispatchEvent(new Event(k)),kind);
  if(kind==='hidden')await q.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));Object.defineProperty(document,'hidden',{configurable:true,value:false})});
  if(kind==='menu')await q.evaluate(()=>setF01FunctionMode(0));
  if(kind==='workspace')await q.evaluate(()=>{const session=getActiveSession(),original=session.folderId;session.folderId='different-workspace';renderAgentConfig();session.folderId=original;renderAgentConfig()});
  await q.clock.runFor(500);assert.equal((await state(q)).detail,null,kind);assert.equal((await state(q)).pressed,false,kind);
 }
 await q.close();await p.bringToFront();await p.waitForTimeout(160);pass('模型长按十种取消/原工作区身份校验通过，提前释放/移动/多指/后台/换页没有迟到展开');
 await p.evaluate(()=>setF01FunctionMode(null));await wait(p);await p.waitForFunction(()=>!DSHF01Glass.inspect().warming);const idle=await p.evaluate(()=>({builds:DSHF01Glass.inspect().builds,bot:qaBotPaints}));await p.waitForTimeout(450);
 assert.deepEqual(await p.evaluate(()=>({builds:DSHF01Glass.inspect().builds,bot:qaBotPaints})),idle);assert.equal((await state(p)).pressed,false);assert.equal(await p.evaluate(()=>localStorage.length),0);assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 pass('静止零材质重建/零Bot绘制，原输入/IME与本页状态保留；无脚本错误、Termux请求或新增持久化');
 const report={version:manifest.version,checks:checks.length,passed:checks,measurements,errors,requests,environment:'Chromium145/Linux; native124 and IME simulated, not Android device validation'};
 fs.writeFileSync(path.join(out,'f01-menu130-browser.json'),JSON.stringify(report,null,2));if(process.env.DSH_TEST_REPORT)fs.writeFileSync(process.env.DSH_TEST_REPORT,JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close()});
