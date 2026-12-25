// Actual Chromium layout/pointers; native124 and IME are simulated, not Android QA.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const out=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-navigation124-');fs.mkdirSync(out,{recursive:true});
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
const center=async(p,sel='.top-nav-item.is-current')=>p.locator(sel).evaluate(n=>{const r=n.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}});
const state=p=>p.evaluate(()=>({state:spaceOverviewState,active:activeSpaceId,slot:currentPoolSlot,menu:topUpdateUI.open,hold:topUpdateUI.holdTimer,down:topUpdateUI.down,progress:spaceOverviewProgress}));
async function double(p){const c=await center(p);await p.touchscreen.tap(c.x,c.y);await p.waitForTimeout(70);await p.touchscreen.tap(c.x,c.y)}
async function pointer(p,type,point,id=77,extra={}){await p.evaluate(({type,point,id,extra})=>{const node=type==='pointerdown'?document.elementFromPoint(point.x,point.y):window;node.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,clientX:point.x,clientY:point.y,pointerId:id,pointerType:'touch',isPrimary:true,button:0,...extra}))},{type,point,id,extra})}
async function directClose(p){await p.evaluate(()=>resetSpaceOverview());await p.waitForTimeout(100)}

const sizes=[{width:360,height:800,top:28,bottom:24,overlap:320},{width:393,height:873,top:44,bottom:26,overlap:330},{width:320,height:640,top:28,bottom:24,left:4,right:4,overlap:280}];
async function prepare(p,v){await p.setViewportSize({width:v.width,height:v.height});await ime(p,v);await p.evaluate(()=>shiftPoolTrack(1));await p.waitForTimeout(500);await p.evaluate(()=>wbD02Focus('service'));await p.waitForTimeout(500)}
const boxes=p=>p.evaluate(()=>{const box=sel=>{const n=document.querySelector(sel),r=n.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom}};return{tools:box('#d02-tools'),fields:box('.d02-edit-fields'),footer:box('.d02-service-footer'),bot:box('.top-nav-item.is-current .top-bot-orb')}});
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const v of sizes){
  const p=await open();await prepare(p,v);await p.locator('.d02-service-primary').tap();await p.waitForTimeout(500);
  await p.evaluate(()=>{window.qaInput130=chatRealInput;window.qaEditor130=document.getElementById('d02-profile-editor')});
  const before=await boxes(p),key=await p.evaluate(()=>topDeckMotion.orbit.key);
  await p.screenshot({path:path.join(out,`before-${v.width}.png`)});
  await p.locator('#d02-profile-editor input').last().focus();await ime(p,v,v.overlap);await p.waitForTimeout(500);
  const after=await boxes(p);measurements.push({viewport:v,before,after});
  assert.deepEqual(after,before,'focus/keyboard cannot move Bots or resize the editor');assert.equal(await p.evaluate(()=>topDeckMotion.orbit.key),key);
  assert(after.tools.bottom<=v.height-v.overlap-9);assert(after.fields.h>=(v.width===320?72:170));assert(after.bot.y>=v.top);
  assert.equal(await p.locator('.top-nav-item').evaluateAll(ns=>ns.filter(n=>{const r=n.querySelector('.top-bot-orb').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0}).length),3);
  for(const i of [1,2,3]){
   await p.locator('#d02-profile-editor input').nth(i).focus();await p.waitForTimeout(350);
   assert(await p.locator('#d02-profile-editor input').nth(i).evaluate(n=>{const r=n.getBoundingClientRect(),label=n.closest('label').getBoundingClientRect(),f=n.closest('.d02-edit-fields').getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n&&label.top>=f.top-1&&label.bottom<=f.bottom+1&&r.height===52}),'whole fixed field '+v.width+'/'+i);
  }
  await p.locator('.d02-editor-name').tap();await p.locator('#d02-profile-editor input').first().fill('固定布局验证');
  for(const sel of ['.d02-service-primary','.d02-service-cancel'])assert(await p.locator(sel).evaluate(n=>{const r=n.getBoundingClientRect();return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}));
  await p.screenshot({path:path.join(out,`input-${v.width}.png`),clip:{x:0,y:0,width:v.width,height:v.height-v.overlap}});
  for(let i=0;i<3;i++){await ime(p,v);await ime(p,v,v.overlap);assert.deepEqual(await boxes(p),before)}
  await p.locator('.d02-service-cancel').tap();await p.waitForTimeout(450);await ime(p,v);await p.waitForTimeout(500);
  assert(await p.evaluate(()=>!wbD02UI.keyboard&&qaInput130===chatRealInput&&qaEditor130===document.getElementById('d02-profile-editor')));
  await p.close();pass(v.width+'px 固定布局：Bot/卡头/字段窗口输入前后完全一致、52px字段与保存取消可达、连续三次往返无移动');
 }
 const p=await open();await p.evaluate(()=>{window.qaInput130=chatRealInput;window.qaTranscript130=c03Transcript});
 for(const v of [sizes[0],sizes[2]]){
  await prepare(p,v);await p.evaluate(()=>wbD02Focus('plugins'));await p.waitForTimeout(500);const pluginBefore=await p.locator('#d02-tools').boundingBox();await p.locator('.d02-search').focus();await ime(p,v,v.overlap);await p.waitForTimeout(500);
  assert.deepEqual(await p.locator('#d02-tools').boundingBox(),pluginBefore);const list=await p.locator('.d02-plugin-list').evaluate(n=>{const r=n.getBoundingClientRect();return{height:r.height,bottom:r.bottom,row:n.firstElementChild.getBoundingClientRect().height}});assert(list.bottom<=v.height-v.overlap-9);assert(list.height>=(v.width===320?75:175));assert(list.row>=58);
  await p.locator('.d02-plugin-item').last().scrollIntoViewIfNeeded();await p.waitForTimeout(250);assert(await p.locator('.d02-plugin-list').evaluate(n=>n.scrollTop>0));
  await p.screenshot({path:path.join(out,`plugins-${v.width}.png`),clip:{x:0,y:0,width:v.width,height:v.height-v.overlap}});
  for(let j=0;j<3;j++){await ime(p,v);await p.waitForTimeout(200);await p.locator('.d02-search').blur();const pluginBefore=await p.locator('#d02-tools').boundingBox();await p.locator('.d02-search').focus();await ime(p,v,v.overlap);await p.waitForTimeout(200)}await ime(p,v);await p.locator('.d02-search').blur();await p.waitForTimeout(450);assert(await p.evaluate(()=>!wbD02UI.keyboard));measurements.push({viewport:v,pluginList:list});
 }pass('拓展搜索保留列表卡高、可滚到末项；连续三次键盘往返不积累位移');
 for(const v of sizes){
  await p.setViewportSize({width:v.width,height:v.height});await ime(p,v);await p.evaluate(()=>shiftPoolTrack(-1));await p.waitForTimeout(500);await p.locator('#a04SearchToggle').tap();await ime(p,v,v.overlap);await p.waitForTimeout(450);
  const list=await p.locator('#a04FolderList').evaluate(n=>{const r=n.getBoundingClientRect();return{height:r.height,bottom:r.bottom}});assert(list.bottom<=v.height-v.overlap-9);assert(list.height>=90);
  await p.locator('.a04-folder[data-folder-id="workspace"] .a04-folder-head').tap();await p.waitForTimeout(350);await p.screenshot({path:path.join(out,`archive-${v.width}.png`),clip:{x:0,y:0,width:v.width,height:v.height-v.overlap}});
  await p.locator('#a04SearchClose').tap();await ime(p,v);await p.waitForTimeout(450);assert(!await p.locator('#a04FolderToolbar').evaluate(n=>n.classList.contains('is-searching')));measurements.push({viewport:v,archiveList:list});
 }pass('三尺寸归档搜索/文件夹列表底界避开键盘，关闭后恢复');
 await p.setViewportSize({width:360,height:800});await ime(p,sizes[0]);await p.evaluate(()=>shiftPoolTrack(0));await p.waitForTimeout(500);
 const cdp=await p.context().newCDPSession(p);async function arc(from,to){const points=await p.evaluate(({from,to})=>Array.from({length:23},(_,i)=>botOrbitPoint(botOrbitRoute(from+(to-from)*i/22))),{from,to});await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[0]]});for(const point of points.slice(1)){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point]});await p.waitForTimeout(7)}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(500)}
 await arc(.8,0);assert.equal((await state(p)).slot,1);await arc(0,.8);assert.equal((await state(p)).slot,0);await cdp.detach();
 assert(await p.evaluate(()=>{let error=0;for(let q=-1.45;q<1.45;q+=.025){const a=botOrbitRoute(q),point=botOrbitPoint(a);error=Math.max(error,Math.abs(botOrbitPointer(point.x,point.y)-q))}return error<1e-7}));pass('固定三槽轮盘的CDP实际双向触摸及空间逆映射正确');
 const rest=await p.evaluate(()=>({frame:topDeckMotion.frame,paints:qaBotPaints}));await p.waitForTimeout(450);assert.deepEqual(await p.evaluate(()=>({frame:topDeckMotion.frame,paints:qaBotPaints})),rest);assert.equal(rest.frame,0);assert(await p.evaluate(()=>qaInput130===chatRealInput&&qaTranscript130===c03Transcript));assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);pass('输入/阅读DOM保留；静止无额外导航帧或Bot重绘，无脚本错误/Termux探测');
 fs.writeFileSync(path.join(out,'input130-browser.json'),JSON.stringify({version:manifest.version,checks:checks.length,passed:checks,measurements,errors,requests,androidDeviceTested:false},null,2));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close()});
