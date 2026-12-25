// Three spatial bots: actual production-page rendering and pointer/touch. Native110/IME are simulated.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const out=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-bot113-');
fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[],requests=[],records=[];let browser;
const pass=s=>{checks.push(s);console.log('PASS',s)};
const near=(a,b,t=.6)=>assert(Math.abs(a-b)<t,JSON.stringify({a,b,t}));
const wait=(p,ms=480)=>p.waitForTimeout(ms);
async function ime(p,c,overlap=0){
  assert(await p.evaluate(({c,overlap})=>__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,
    viewWidthPx:innerWidth*3,viewHeightPx:innerHeight*3,windowHeightPx:innerHeight*3,viewTopPx:0,
    imeBottomPx:overlap*3,overlapPx:overlap*3,safeTopPx:c.top*3,safeBottomPx:c.bottom*3,
    safeLeftPx:(c.left||0)*3,safeRightPx:(c.right||0)*3,visible:overlap>0,animating:false,
    nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:0,animationFraction:1}),{c,overlap}));
  await wait(p,220);
}
async function open(dir){
  const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));
  const p=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  p.on('pageerror',e=>errors.push({version:m.version,message:e.message}));
  await p.addInitScript(()=>{window.qaBotPaints=0;const clear=CanvasRenderingContext2D.prototype.clearRect;CanvasRenderingContext2D.prototype.clearRect=function(...args){if(this.canvas.closest('.top-bot-orb'))window.qaBotPaints++;return clear.apply(this,args)};window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,
    appVersion:'17.4.110',frontendInApk:true,windowPolicy:'overlay',systemBars:'persistent',
    systemBarInsets:'page',edgeToEdge:true,uiUpdateProtocol:1,workbenchMode:'standalone-demo'}),
    openUiUpdate(){window.qaUpdates=(window.qaUpdates||0)+1},openAppUpdate(){},openRefreshRateCheck(){}}});
  await p.route('http://127.0.0.1:8765/**',r=>{
    const n=new URL(r.request().url()).pathname;
    if(n.startsWith('/api/'))requests.push({version:m.version,path:n});
    return n==='/'?r.fulfill({body:fs.readFileSync(path.join(dir,m.frontend)),contentType:'text/html'}):
      n==='/font.otf'&&process.env.DSH_TEST_FONT?r.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}):
      r.fulfill({status:503,body:'{}',contentType:'application/json'});
  });
  await p.goto('http://127.0.0.1:8765/');
  if(process.env.DSH_TEST_FONT){
    await p.addStyleTag({content:'@font-face{font-family:OQA;src:url(/font.otf)}body,button,input,textarea,svg text{font-family:OQA,sans-serif!important}'});
    await p.evaluate(()=>document.fonts.ready);
  }
  await p.addStyleTag({content:'.code-tag{visibility:hidden!important}input,textarea{caret-color:transparent!important}'});
  await p.evaluate(()=>jumpToStep(3));await ime(p,{top:28,bottom:24});await wait(p,700);
  return p;
}
async function pose(p){return p.evaluate(()=>({slot:currentPoolSlot,position:topDeckMotion.position,
 frame:topDeckMotion.frame,mode:dropletGestureMode,bar:compAA01.getBoundingClientRect().toJSON(),
 bots:topDeckMotion.bots.map(b=>{
  const data=b.context.getImageData(0,0,b.canvas.width,b.canvas.height).data;
  let dark=0,centroid=0;
  for(let y=4;y<40;y++)for(let x=5;x<43;x++){
   if((x-24)**2+(y-22)**2>19**2)continue;
   const at=(Math.floor(y*b.ratio)*b.canvas.width+Math.floor(x*b.ratio))*4;
   if(data[at]<100&&data[at+1]<115&&data[at+2]<135&&data[at+3]>200){dark++;centroid+=x;}
  }
  return {index:b.index,pose:b.pose,r:b.node.getBoundingClientRect().toJSON(),
   z:+getComputedStyle(b.node).zIndex,orbMatrix:getComputedStyle(b.orb).transform,
   role:b.role.textContent,roleRect:b.role.getBoundingClientRect().toJSON(),
   font:getComputedStyle(b.role).fontSize,paintSize:b.canvas.width,
   dark,eyeCenter:dark?centroid/dark:null};
 })}))}
async function selected(p,slot){
 assert.equal(await p.evaluate(()=>currentPoolSlot),slot);
 assert.equal(await p.locator('#comp-AA01 > .is-current').count(),1);
 assert.equal(await p.locator('#comp-AA01 > [aria-pressed="true"]').count(),1);
 assert.equal(await p.locator('#comp-AA01 > .is-current').getAttribute('id'),['comp-A03','comp-C01','comp-D01'][slot+1]);
}
async function choose(p,slot){await p.locator('#'+['comp-A03','comp-C01','comp-D01'][slot+1]).focus();await p.keyboard.press('Enter');await wait(p);await selected(p,slot)}
async function frontPoint(p){const g=await pose(p),r=g.bots[g.slot+1].r;return {x:r.x+r.width/2,y:r.y+22}}
async function start(p){const a=await frontPoint(p);await p.mouse.move(a.x,a.y);await p.mouse.down();return a}
async function drag(p,dx,pause=110){const a=await start(p);await p.mouse.move(a.x+dx,a.y,{steps:10});await wait(p,pause);await p.mouse.up();await wait(p);return pose(p)}
async function tapRole(p,slot){const g=await pose(p),r=g.bots[slot+1].roleRect,x=r.x+r.width/2,y=r.y+r.height/2;
 assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('.top-nav-item')?.id,{x,y}),['comp-A03','comp-C01','comp-D01'][slot+1]);
 await p.touchscreen.tap(x,y);await wait(p);
 if((await p.evaluate(()=>currentPoolSlot))!==slot)console.log('TAP DIAGNOSTIC',JSON.stringify({slot,x,y,before:g,after:await pose(p),input:await p.evaluate(()=>({mode:dropletGestureMode,suppress:suppressNavClickUntil-performance.now(),transition:isPoolTransitioning}))}));
 await selected(p,slot);
}
async function shot(p,name,clip){await p.screenshot({path:path.join(out,name+'.png'),...(clip?{clip}:{})})}
function upright(g){
 assert.equal(g.bots.length,3);assert.equal(g.bar.height,62);
 for(const b of g.bots){
  assert.equal(b.role,['归档bot','会话bot','数据bot'][b.index]);assert.equal(b.font,'10.5px');
  const m=b.orbMatrix.match(/matrix\(([^)]+)\)/)[1].split(',').map(Number);
  near(m[1],0,.001);near(m[2],0,.001);near(m[0],m[3],.001);assert(m[0]>.70&&m[0]<=1.001);
  assert(b.roleRect.height>=16.99,JSON.stringify(b.roleRect));assert(b.roleRect.width>=61.99,JSON.stringify(b.roleRect));assert(b.paintSize<=96);
  assert(b.r.x>=g.bar.x-.1);assert(b.r.right<=g.bar.right+.1);
 }
}
function resting(g){
 upright(g);const f=g.bots[g.slot+1];near(f.r.x+f.r.width/2,g.bar.x+g.bar.width/2,.01);
 near(f.pose.yaw,0,.001);assert(f.dark>8);assert(f.pose.faceVisible);near(f.eyeCenter,24,1.5);
 const rear=g.bots.filter(b=>b.index!==g.slot+1);
 assert(rear.every(b=>Math.cos(b.pose.yaw)<0&&!b.pose.faceVisible&&b.dark===0&&b.pose.scale<f.pose.scale&&b.z<f.z));
 assert(rear.some(b=>b.pose.x<f.pose.x)&&rear.some(b=>b.pose.x>f.pose.x));
}
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await open(root);await p.evaluate(()=>window.qaOriginalBots=[elA03,elC01,elD01]);
 for(const c of [{width:360,height:800,top:28,bottom:24},{width:393,height:873,top:44,bottom:26},{width:320,height:640,top:28,bottom:24,left:4,right:4}]){
  await p.setViewportSize({width:c.width,height:c.height});await ime(p,c);
  for(const slot of [-1,0,1]){
   await tapRole(p,slot);const g=await pose(p);resting(g);records.push({screen:c,slot,g});
   await p.evaluate(()=>document.activeElement?.blur());await shot(p,'113-'+c.width+'-'+slot);
   if(slot===-1){const r=await p.locator('.a04-section').boundingBox();near(r.y-g.bar.bottom,10);near(c.height-c.bottom-r.y-r.height,10)}
   if(slot===1){const r=await p.locator('#d02-tools').boundingBox();near(r.y-g.bar.bottom,10)}
  }
 }
 pass('Three phone widths show a centered front face, two smaller rear-facing bots, readable role capsules and unchanged62px/10px layout');
 await p.setViewportSize({width:360,height:800});await ime(p,{top:28,bottom:24});await choose(p,0);
 const unit=await p.evaluate(()=>Math.max(72,Math.min(112,compAA01.clientWidth*.30)));
 let a=await start(p);const samples=[await pose(p)];
 for(let i=1;i<=14;i++){await p.mouse.move(a.x-unit*.95*i/14,a.y);await wait(p,25);const g=await pose(p);upright(g);assert.equal(g.slot,0);samples.push(g)}
 const incoming=samples.map(g=>g.bots[2]);
 assert(incoming.some(b=>b.pose.depth<.8&&b.dark>0&&Math.abs(b.pose.yaw)<Math.abs(b.pose.bodyYaw)));
 assert(incoming.some(b=>b.dark>0&&Math.abs(b.eyeCenter-24)>3));
 assert(incoming[0].dark===0&&incoming.at(-1).dark>8);
 for(let i=1;i<samples.length;i++)for(let j=0;j<3;j++){
  // The first accepted drag includes the original gesture dead zone.
  const maxStep=samples[i-1].mode==='PENDING'?34:22;
  assert(Math.abs(samples[i].bots[j].pose.x-samples[i-1].bots[j].pose.x)<maxStep,JSON.stringify({i,j,previous:samples[i-1].position,current:samples[i].position,px:samples[i-1].bots[j].pose.x,x:samples[i].bots[j].pose.x}));
  assert(Math.cos(samples[i].bots[j].pose.yaw-samples[i-1].bots[j].pose.yaw)>.5);
 }
 await shot(p,'113-head-turn');await wait(p,120);await p.mouse.up();await wait(p);await selected(p,1);resting(await pose(p));
 records.push({turnFrames:samples});pass('Actual finger frames reveal clipped side eyes before the incoming body reaches the front; head yaw leads body yaw without rolling the sphere');
 assert(await p.evaluate(()=>qaOriginalBots.every((n,i)=>n===[elA03,elC01,elD01][i])));
 pass('All three bot identities and original navigation buttons persist through the handoff');
 await drag(p,-unit*.92);await selected(p,-1);resting(await pose(p));
 await drag(p,unit*.92);await selected(p,1);resting(await pose(p));
 pass('The shallow orbit cycles in both directions and normalizes its pose without a visible end jump');
 await choose(p,0);await drag(p,-unit*.22,140);await selected(p,0);
 a=await start(p);await p.mouse.move(a.x-unit*.8,a.y,{steps:8});await wait(p,60);const first=await pose(p);
 await p.mouse.move(a.x-unit*.77,a.y);await wait(p,25);const reversed=await pose(p);
 first.bots.forEach((b,i)=>assert(Math.cos(b.pose.yaw-reversed.bots[i].pose.yaw)>.94));
 await p.mouse.move(a.x+unit*.8,a.y,{steps:15});await wait(p,120);await p.mouse.up();await wait(p);await selected(p,-1);resting(await pose(p));
 pass('Short pulls return; reversing a shoulder turn continues from the visible face and reaches the opposite bot');
 await choose(p,0);a=await start(p);await p.mouse.move(a.x-unit*.65,a.y,{steps:8});await wait(p,120);await p.mouse.up();await wait(p,40);
 const moving=await pose(p);a=await start(p);const caught=await pose(p);assert(Math.abs(moving.position-caught.position)<.2);
 await p.mouse.move(a.x+unit*.9,a.y,{steps:12});await wait(p,120);await p.mouse.up();await wait(p);await selected(p,0);resting(await pose(p));
 pass('A new press catches a moving bot and turns it back without resetting the head or space pose');
 const cdp=await p.context().newCDPSession(p);
 for(const cancel of [true,false]){
  await choose(p,0);a=await frontPoint(p);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a.x,y:a.y}]});
  for(let i=1;i<=8;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a.x-unit*i/8,y:a.y}]});await wait(p,24)}
  assert.equal(await p.evaluate(()=>dropletGestureMode),'DECK');await wait(p,120);
  await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});await wait(p);await selected(p,cancel?0:1);resting(await pose(p));
 }
 await cdp.detach();pass('Real Chromium touch cancellation restores the current bot; touch release selects the new pool once');
 for(const slot of [-1,0,1])await choose(p,slot);
 await p.evaluate(()=>{for(let i=0;i<24;i++)shiftPoolTrack(i%3-1);shiftPoolTrack(0)});await wait(p);await selected(p,0);resting(await pose(p));
 const paints=await p.evaluate(()=>qaBotPaints);await wait(p,220);assert.equal(await p.evaluate(()=>qaBotPaints),paints);assert.equal(await p.evaluate(()=>topDeckMotion.frame),0);
 pass('Keyboard and24 rapid switches settle with no idle RAF or bot-canvas repaint');
 await wait(p,500);a=await frontPoint(p);await p.touchscreen.tap(a.x,a.y);await wait(p,65);await p.touchscreen.tap(a.x,a.y);await wait(p,350);
 assert(await p.evaluate(()=>topUpdateUI.open));await p.locator('[data-update="openUiUpdate"]').tap();assert.equal(await p.evaluate(()=>window.qaUpdates),1);
 pass('Double-tapping the front bot keeps the native UI updater menu');
 await wait(p,500);assert(await p.evaluate(()=>canStartSessionStackPull()));
 const source=await p.evaluate(()=>({actual:compAA02.getBoundingClientRect().width,normal:getSessionDropletWidth(getActiveSpaceTitle())}));near(source.actual,source.normal,.01);
 a=await start(p);await p.mouse.move(a.x,a.y+180,{steps:20});await wait(p,120);assert.equal(await p.evaluate(()=>dropletGestureMode),'SESSION');
 assert.equal(await p.locator('#comp-C01 .top-bot-orb').evaluate(n=>getComputedStyle(n).visibility),'hidden');await shot(p,'113-vertical-pull');
 await p.mouse.up();await wait(p,1400);assert.equal(await p.evaluate(()=>sessionStackState),'SESSION_STACK_OPEN');
 await p.evaluate(()=>closeSingleFusionCard());await wait(p,1500);assert.equal(await p.evaluate(()=>sessionStackState),'SESSION_STACK_IDLE');resting(await pose(p));
 pass('Conversation down-pull and full return preserve the original title source width and three-space geometry');
 await tapRole(p,-1);p.once('dialog',d=>d.accept('Bot导航测试'));await p.locator('#a04NewWorkspace').tap();await wait(p,300);assert.equal(await p.evaluate(()=>A04_FOLDERS.at(-1).name),'Bot导航测试');
 await tapRole(p,1);await p.evaluate(()=>{wbD02Focus('service');wbEditProfile()});await wait(p);
 const secret=p.locator('#d02-profile-editor input[type="password"]');await secret.fill('qa-only-key-113');await ime(p,{top:28,bottom:24},330);
 const field=await secret.boundingBox();assert(field.y+field.height<=470.6);await shot(p,'113-api-ime');await ime(p,{top:28,bottom:24});await p.locator('.d02-service-primary').tap();await wait(p);assert.equal(await p.evaluate(()=>wbD02UI.editor),null);
 pass('Archive and data bots still reach standalone folder creation and API editing/saving with simulated native IME');
 await choose(p,0);await p.locator('#chatRealInput').fill('Bot换位保留草稿');await ime(p,{top:28,bottom:24},330);const f=await p.locator('#comp-F01').boundingBox();assert(f.y+f.height<=470.6);await ime(p,{top:28,bottom:24});await choose(p,1);await choose(p,0);assert.equal(await p.locator('#chatRealInput').inputValue(),'Bot换位保留草稿');
 pass('Conversation draft and F01 keyboard projection remain intact across bot navigation');
 await p.evaluate(()=>dismissF01());await wait(p);a=await start(p);await p.mouse.move(a.x-unit*.7,a.y,{steps:8});await wait(p,40);
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden});
 await p.mouse.up();await wait(p);await selected(p,0);resting(await pose(p));assert.equal(await p.evaluate(()=>topDeckMotion.frame),0);
 await p.emulateMedia({reducedMotion:'reduce'});await choose(p,-1);resting(await pose(p));assert.equal(await p.evaluate(()=>topDeckMotion.frame),0);
 assert.equal(await p.evaluate(()=>localStorage.length),0);await p.reload();await wait(p,700);assert.equal(await p.evaluate(()=>A04_FOLDERS.length),2);
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 pass('Background cancellation, reduced motion and page-only data reset finish cleanly without Termux API requests or script errors');
 fs.writeFileSync(path.join(root,'docs/top-bot113-browser.json'),JSON.stringify({version:manifest.version,passed:true,checks,records,errors,apiRequests:requests,browser:await browser.version(),nativeBridge:'simulated110',android:false},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>browser?.close());
