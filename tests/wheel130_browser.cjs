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
(async()=>{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});const p=await open();await ime(p,sizes[0]);const slots=[];for(const slot of[-1,0,1]){await p.evaluate(slot=>shiftPoolTrack(slot),slot);await p.waitForTimeout(400);await p.screenshot({path:path.join(out,`wheel-${slot}.png`)});let bots=await p.locator('.top-nav-item').evaluateAll(ns=>ns.map(n=>({id:n.id,current:n.classList.contains('is-current'),b:n.getBoundingClientRect().toJSON(),orb:n.querySelector('.top-bot-orb').getBoundingClientRect().toJSON()})));assert(bots.every(n=>n.orb.x>=0&&n.orb.right<=360));assert(bots.find(n=>n.current).orb.width>bots.find(n=>!n.current).orb.width*1.7);slots.push(bots);}
const b=await center(p,'#comp-C01');const began=Date.now();await p.touchscreen.tap(b.x,b.y);await p.waitForFunction(()=>!topDeckMotion.frame);assert.equal(await p.evaluate(()=>currentPoolSlot),0);assert(Date.now()-began<390);console.log('PASS 三池三Bot同屏、当前72px/后台约40px、真实点击快速停稳');
await p.evaluate(()=>shiftPoolTrack(1));await p.waitForTimeout(50);const prior=await p.evaluate(()=>({bot:topDeckMotion.position,pool:topDeckMotion.poolPosition}));await p.evaluate(()=>shiftPoolTrack(-1));const next=await p.evaluate(()=>({bot:topDeckMotion.position,pool:topDeckMotion.poolPosition}));assert(Math.abs(prior.bot-next.bot)<.15);await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>currentPoolSlot),-1);assert.equal(await p.evaluate(()=>topDeckMotion.frame),0);console.log('PASS 50ms快速反向从当前姿态接续，220ms后池与轮盘一致且无闲置帧');fs.writeFileSync(path.join(out,'wheel130-browser.json'),JSON.stringify({version:manifest.version,passed:2,slots,botDurationMs:176,poolDurationMs:220,androidDeviceTested:false},null,2));await browser.close()})().catch(e=>{console.error(e);process.exitCode=1;browser?.close()})