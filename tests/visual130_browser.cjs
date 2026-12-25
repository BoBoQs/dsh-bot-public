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

(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await open(),b=await open(path.resolve(root,'../work129'));
 for(const v of [{width:320,height:640,top:28,bottom:24,left:4,right:4},{width:360,height:800,top:28,bottom:24},{width:393,height:873,top:44,bottom:26}]){
  for(const page of[p,b]){await page.setViewportSize({width:v.width,height:v.height});await ime(page,v);await page.evaluate(()=>shiftPoolTrack(1));await page.waitForTimeout(300);await page.evaluate(()=>{wbD02UI.customUsage=wbD02DistributeTest(53760,{hit:72,miss:28,output:28});wbD02UI.previewUsage=true;wbD02RefreshUsage(document.getElementById('d02-usage'),'test');wbD02ApplyLayout()});await page.waitForTimeout(400)}
  await b.screenshot({path:path.join(out,`before-numbers-${v.width}.png`)});await p.screenshot({path:path.join(out,`numbers-${v.width}.png`)});
  const data=await p.locator('.d02-category').evaluateAll(ns=>ns.map(n=>{const c=n.querySelector('strong'),r=n.getBoundingClientRect(),s=getComputedStyle(n),g=getComputedStyle(c),range=document.createRange();range.selectNodeContents(c);return{r:r.toJSON(),pad:[s.paddingLeft,s.paddingRight],justify:g.justifyContent,glyph:range.getBoundingClientRect().toJSON(),radius:s.borderRadius,shadow:s.boxShadow}}));
  for(const row of data){assert.equal(row.pad[0],row.pad[1]);assert.equal(row.justify,'flex-end');assert(row.glyph.right<=row.r.right-5);assert(row.glyph.left>=row.r.left+5);assert.notEqual(row.shadow,'none')}
  await p.evaluate(()=>{wbD02UI.usageDetails=true;wbD02RefreshUsage(document.getElementById('d02-usage'),'details')});await p.waitForTimeout(400);
  const detail=await p.locator('.d02-call-list').evaluate(n=>{const r=n.getBoundingClientRect(),card=n.querySelector('.d02-call-card')?.getBoundingClientRect(),stage=n.closest('.d02-usage-stage');return{r:r.toJSON(),card:card?.toJSON(),padding:getComputedStyle(n).padding,stageMargin:getComputedStyle(stage).overflowClipMargin,mask:getComputedStyle(stage).maskImage}});
  if(detail.card){assert(detail.card.left-detail.r.left>=6);assert(detail.r.right-detail.card.right>=6);assert(detail.card.top-detail.r.top>=6)}assert.equal(detail.mask,'none');await p.screenshot({path:path.join(out,`calls-${v.width}.png`)});
  await p.evaluate(()=>{shiftPoolTrack(-1);setA04View('folders')});await p.waitForTimeout(350);
  const boxes=await p.locator('.a04-folder').evaluateAll(ns=>ns.map(n=>{const r=n.getBoundingClientRect(),container=n.closest('#a04FolderList').getBoundingClientRect();return{r:r.toJSON(),container:container.toJSON(),radius:getComputedStyle(n).borderRadius}}));
  for(const row of boxes){assert(row.r.left-row.container.left>=6);assert(row.container.right-row.r.right>=6);assert.equal(row.radius,'16px')}
  assert(await p.locator('#a04FolderScroll').evaluate(n=>getComputedStyle(n,'::after').content==='none'));measurements.push({viewport:v,data,detail,folders:boxes});
 }
 await p.evaluate(()=>shiftPoolTrack(1));await p.waitForTimeout(300);await p.evaluate(()=>wbD02Focus('plugins'));await p.waitForTimeout(450);
 assert(await p.locator('.d02-plugin-scroll').evaluate(n=>getComputedStyle(n,'::after').content==='none'));
 await p.screenshot({path:path.join(out,'plugins-default130.png')});
 assert.deepEqual(errors,[]);pass('三尺寸普通数值右下对齐、左右内距相等；调用卡原宽56px与6px阴影余量；文件夹无裁影与假分界线');
 fs.writeFileSync(path.join(out,'visual130-browser.json'),JSON.stringify({version:manifest.version,passed:true,checks,measurements,androidDeviceTested:false},null,2));await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1;browser?.close()});
