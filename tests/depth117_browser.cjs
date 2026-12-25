// UI117 surface depth plus unchanged116 continuous-cylinder/Bot navigation; native110/IME simulated.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{PNG}=require('pngjs');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const out=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-depth117-');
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
async function open(dir, setup = false){
  const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));
  const p=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  p.on('pageerror',e=>errors.push({version:m.version,message:e.message}));
  await p.addInitScript(()=>{const D=Date;window.Date=class extends D{constructor(...a){super(...(a.length?a:['2026-10-17T00:00:00Z']));}static now(){return 1792195200000}};window.qaBotPaints=0;const clear=CanvasRenderingContext2D.prototype.clearRect;CanvasRenderingContext2D.prototype.clearRect=function(...args){if(this.canvas.closest('.top-bot-orb'))window.qaBotPaints++;return clear.apply(this,args)};window.qaBootFrames=[];requestAnimationFrame(function sample(){const s=document.getElementById('stage');if(s){const c=getComputedStyle(s);qaBootFrames.push({ready:document.documentElement.hasAttribute('data-ui-ready'),visible:c.visibility!=='hidden'&&+c.opacity>.01})}if(qaBootFrames.length<24)requestAnimationFrame(sample)});window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,
    appVersion:'17.4.110',frontendInApk:true,windowPolicy:'overlay',systemBars:'persistent',
    systemBarInsets:'page',edgeToEdge:true,uiUpdateProtocol:1,workbenchMode:'standalone-demo'}),
    openUiUpdate(){window.qaUpdates=(window.qaUpdates||0)+1},openAppUpdate(){},openRefreshRateCheck(){}}});
  await p.route('http://127.0.0.1:8765/**',r=>{
    const n=new URL(r.request().url()).pathname;
    if(n.startsWith('/api/'))requests.push({version:m.version,path:n});
    return n==='/'?r.fulfill({body:fs.readFileSync(path.join(dir,m.frontend),'utf8').replace('data-entry-step="3"',setup?'data-entry-step="1"':'data-entry-step="3"'),contentType:'text/html'}):
      n==='/font.otf'&&process.env.DSH_TEST_FONT?r.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}):
      r.fulfill({status:503,body:'{}',contentType:'application/json'});
  });
  await p.goto('http://127.0.0.1:8765/');
  if(process.env.DSH_TEST_FONT){
    await p.addStyleTag({content:'@font-face{font-family:OQA;src:url(/font.otf)}body,button,input,textarea,svg text{font-family:OQA,sans-serif!important}'});
    await p.evaluate(()=>document.fonts.ready);
  }
  await p.addStyleTag({content:'.code-tag{visibility:hidden!important}input,textarea{caret-color:transparent!important}'});
  if(m.version==='17.4.113')await p.evaluate(()=>jumpToStep(3));await ime(p,{top:28,bottom:24});await wait(p,700);
  return p;
}
async function pose(p){return p.evaluate(()=>({slot:currentPoolSlot,position:topDeckMotion.position,
 frame:topDeckMotion.frame,projection:getComputedStyle(poolTrack).perspective,poolPosition:topDeckMotion.poolPosition,curve:{bend:poolCylinder.bend,builds:poolCylinder.builds,filter:getComputedStyle(poolTrack).filter,width:poolCylinder.width,height:poolCylinder.height},mode:dropletGestureMode,bar:compAA01.getBoundingClientRect().toJSON(),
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
   font:getComputedStyle(b.role).fontSize,paintSize:b.canvas.width,opacity:+getComputedStyle(b.node).opacity,roleScale:b.pose.roleScale,
   dark,eyeCenter:dark?centroid/dark:null};
 })}))}
async function selected(p,slot){
 await p.waitForFunction(()=>topDeckMotion.frame===0&&!topDeckMotion.dragging,undefined,{timeout:2000});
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
  near(m[1],0,.001);near(m[2],0,.001);near(m[0],m[3],.001);assert(m[0]>.55&&m[0]<=1.001);
  assert(b.roleRect.height>=15.2,JSON.stringify(b.roleRect));assert(b.roleRect.width>=55.7,JSON.stringify(b.roleRect));assert(b.paintSize<=96);
  assert(b.r.x>=g.bar.x-.1);assert(b.r.right<=g.bar.right+.1);
 }
}
function resting(g){
 assert.equal(g.projection,'none');assert.equal(g.curve.filter,'none');near(g.curve.bend,0,.000001);upright(g);const f=g.bots[g.slot+1];near(f.r.x+f.r.width/2,g.bar.x+g.bar.width/2,.01);
 near(f.opacity,1,.0001);near(f.pose.scale,1,.0001);near(f.roleScale,1,.0001);near(f.pose.yaw,0,.001);assert(f.dark>8);assert(f.pose.faceVisible);near(f.eyeCenter,24,1.5);
 const rear=g.bots.filter(b=>b.index!==g.slot+1);
 assert(rear.every(b=>Math.cos(b.pose.yaw)<0&&!b.pose.faceVisible&&b.dark===0&&b.pose.scale<f.pose.scale&&b.z<f.z));
 assert(rear.every(b=>b.opacity<.55&&b.pose.scale<.70&&b.roleScale<.92));
 assert(rear.some(b=>b.pose.x<f.pose.x)&&rear.some(b=>b.pose.x>f.pose.x));
}
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 let p=await open(root);await p.evaluate(()=>{window.qaOriginalBots=[elA03,elC01,elD01];window.qaOriginalInput=chatRealInput;window.qaOriginalPages=poolSurfaces.slice();window.qaOriginalBodyCaches=topDeckMotion.bots.map(b=>b.paintCache)});
 assert.equal(await p.evaluate(()=>currentStep),3);
 assert.equal(await p.evaluate(()=>currentPoolSlot),0);
 assert.equal(await p.locator('#stage').evaluate(n=>getComputedStyle(n).visibility),'hidden');
 assert.equal(await p.locator('#comp-AA01').evaluate(n=>getComputedStyle(n).opacity),'1');
 assert(await p.evaluate(()=>qaBootFrames.length>0&&qaBootFrames.every(f=>!f.visible)));
 assert.equal(await p.locator('#comp-B04').count(),1);assert.equal(await p.locator('#headless-proxy-input').count(),1);
 await p.evaluate(()=>jumpToStep(1));await wait(p);assert.equal(await p.evaluate(()=>currentStep),1);
 assert.equal(await p.locator('#stage').evaluate(n=>getComputedStyle(n).visibility),'visible');
 await p.evaluate(()=>jumpToStep(2));await wait(p);assert.equal(await p.evaluate(()=>currentStep),2);
 await p.evaluate(()=>jumpToStep(3,true));await wait(p);resting(await pose(p));
 const setup=await open(root,true);assert.equal(await setup.evaluate(()=>currentStep),1);
 assert.equal(await setup.locator('#stage').evaluate(n=>getComputedStyle(n).visibility),'visible');await setup.close();
 pass('First paints skip setup and show conversation; the entry switch and debug steps1/2 restore retained setup');

 for(const c of [{width:360,height:800,top:28,bottom:24},{width:393,height:873,top:44,bottom:26},{width:320,height:640,top:28,bottom:24,left:4,right:4}]){
  await p.setViewportSize({width:c.width,height:c.height});await ime(p,c);
  for(const slot of [-1,0,1]){
   await tapRole(p,slot);const g=await pose(p);resting(g);records.push({screen:c,slot,g});
   await p.evaluate(()=>document.activeElement?.blur());await shot(p,'116-'+c.width+'-'+slot);
   if(slot===-1){const r=await p.locator('.a04-section').boundingBox();near(r.y-g.bar.bottom,10);near(c.height-c.bottom-r.y-r.height,10)}
   if(slot===1){const r=await p.locator('#d02-tools').boundingBox();near(r.y-g.bar.bottom,10)}
  }
 }
 await choose(p,0);const turnUnit=await p.evaluate(()=>Math.max(72,Math.min(112,compAA01.clientWidth*.30)));
 let turnStart=await start(p);await p.mouse.move(turnStart.x-turnUnit*.58,turnStart.y,{steps:12});await wait(p,80);
 const turnPose=await pose(p);assert.equal(turnPose.slot,0);assert(turnPose.poolPosition>1.4&&turnPose.poolPosition<1.6);
 near(turnPose.poolPosition,turnPose.position,.001);
 const liveSurface=await p.evaluate(()=>({
  filter:getComputedStyle(poolTrack).filter,bend:poolCylinder.bend,builds:poolCylinder.builds,
  surface:poolSurfaces.map(n=>({rotate:getComputedStyle(n).rotate,translate:getComputedStyle(n).translate,
   parked:n.classList.contains('is-render-parked'),pointer:getComputedStyle(n).pointerEvents})),
  originalInputs:document.querySelectorAll('#chatRealInput').length
 }));
 assert(liveSurface.filter.includes('poolCylinderFilter'));assert(liveSurface.bend>.9);
 assert.equal(await p.evaluate(()=>getComputedStyle(poolViewport).backgroundColor),'rgb(121, 195, 220)');
 assert(liveSurface.surface.every(f=>f.rotate==='none'&&!f.parked&&f.pointer==='none'));
 assert.equal(liveSurface.originalInputs,1);
 const bounds=await p.evaluate(()=>({width:+poolCylinder.filter.getAttribute('width'),viewport:poolCylinder.width}));
 assert(bounds.width>bounds.viewport&&bounds.width<bounds.viewport*1.5);records.push({boundedSource:bounds});
 await shot(p,'116-cylinder-half-turn');records.push({cylinder:{pose:turnPose,liveSurface}});
 // Render a high-contrast line through the SAME live filter. A single flat
 // face produces a straight line: this test requires a symmetric curved arc.
 const grid=await p.evaluate(()=>{
  const line=document.createElement('div');line.id='qa-curve-live-line';
  Object.assign(line.style,{position:'absolute',left:'-100%',right:'-100%',top:'28%',height:'3px',
   background:'#ff00ff',zIndex:'100000',pointerEvents:'none'});poolTrack.append(line);
  return {sourceY:poolCylinder.height*.28+1.5,width:poolCylinder.width,height:poolCylinder.height,builds:poolCylinder.builds};
 });
 const scan=async()=>{
  const image=PNG.sync.read(await p.screenshot()),ratio=image.width/grid.width;
  return [16,grid.width*.2,grid.width*.35,grid.width*.5,grid.width*.65,grid.width*.8,grid.width-16].map(x=>{
   const column=Math.round(x*ratio),ys=[];
   for(let y=0;y<image.height;y++){const at=(y*image.width+column)*4;
    if(image.data[at]>180&&image.data[at+1]<40&&image.data[at+2]>180)ys.push(y/ratio);
   }
   assert(ys.length>=2,JSON.stringify({x,ys}));return {x,y:ys.reduce((a,b)=>a+b,0)/ys.length};
  });
 };
 const arc=await scan(),amplitude=Math.max(...arc.map(n=>n.y))-Math.min(...arc.map(n=>n.y));
 assert(amplitude>6,JSON.stringify(arc));
 for(let i=0;i<3;i++)near(arc[i].y,arc[6-i].y,1);
 // Each side has a changing tangent: two straight trapezoids cannot pass.
 const slopes=arc.slice(1).map((n,i)=>(n.y-arc[i].y)/(n.x-arc[i].x));
 assert(Math.abs(slopes[0]-slopes[2])>.025,JSON.stringify({arc,slopes}));
 await shot(p,'116-continuous-arc-proof');
 await p.locator('#qa-curve-live-line').evaluate(n=>n.style.background='#00ff00');
 const liveImage=PNG.sync.read(await p.screenshot());let green=0,magenta=0;
 for(let at=0;at<liveImage.data.length;at+=4){const [r,g,b]=liveImage.data.subarray(at,at+3);
  if(g>180&&r<40&&b<40)green++;if(r>180&&g<40&&b>180)magenta++;
 }
 assert(green>100&&magenta===0,JSON.stringify({green,magenta}));
 await p.evaluate(()=>document.getElementById('qa-curve-live-line').remove());
 assert.equal(await p.evaluate(()=>poolCylinder.builds),grid.builds);
 records.push({curvaturePixelEvidence:{arc,slopes,amplitude,liveDomColorChange:{green,magenta},mapBuilds:grid.builds}});
 pass('Rendered high-contrast content follows a symmetric arc with continuously changing tangents; live changes render immediately without snapshots or page clones');
 await p.mouse.move(turnStart.x,turnStart.y,{steps:12});await wait(p,100);await p.mouse.up();await wait(p);await selected(p,0);
 for(const [distance,speed] of [[.8,.001],[.3,.005],[.05,.02],[-.7,-.003],[.6,0]]){
  const q=await p.evaluate(({distance,speed})=>{const b=makeTopDeckTween(0,distance,speed,DSHMotion.small.duration);return {duration:b.duration,start:b.at(.001)/.001,end:(b.at(b.duration)-b.at(b.duration-.001))/.001,min:Math.min(...Array.from({length:201},(_,i)=>b.at(b.duration*i/200))),max:Math.max(...Array.from({length:201},(_,i)=>b.at(b.duration*i/200)))}},{distance,speed});
  if(q.duration>=16)near(q.start,speed,.0001);near(q.end,0,.0001);
  assert(q.min>=Math.min(0,distance)-.00001&&q.max<=Math.max(0,distance)+.00001);assert(q.duration<=320);
 }
 pass('The live curved surface follows the finger before selection; release carries speed to a zero-speed endpoint without overshoot');
 pass('Three phone widths show an unchanged front bot and visibly quieter rear bots/capsules; original96px hit boxes and62px/10px layout remain');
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
 await shot(p,'116-head-turn');await wait(p,120);await p.mouse.up();await wait(p);await selected(p,1);resting(await pose(p));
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
 const moving=await pose(p);
 await p.evaluate(()=>{
  window.addEventListener('pointerdown',()=>{window.qaCatch={before:topDeckMotion.position}},{capture:true,once:true});
  compAA01.addEventListener('pointerdown',()=>{qaCatch.after=topDeckMotion.position;qaCatch.frame=topDeckMotion.frame},{once:true});
 });
 a=await start(p);const caught=await pose(p),capture=await p.evaluate(()=>qaCatch);
 near(capture.before,capture.after,.000001);near(caught.position,capture.after,.000001);assert.equal(capture.frame,0);
 await p.mouse.move(a.x+unit*.9,a.y,{steps:12});await wait(p,120);const caughtMove=await pose(p);near(caughtMove.position-caught.position,caughtMove.poolPosition-caught.poolPosition,.00001);await p.mouse.up();await wait(p);await selected(p,0);resting(await pose(p));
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
 const paints=await p.evaluate(()=>qaBotPaints),builds=await p.evaluate(()=>poolCylinder.builds);await wait(p,220);assert.equal(await p.evaluate(()=>qaBotPaints),paints);assert.equal(await p.evaluate(()=>topDeckMotion.frame),0);assert.equal(await p.evaluate(()=>poolCylinder.builds),builds);
 assert(await p.evaluate(()=>qaOriginalBodyCaches.every((cache,i)=>cache===topDeckMotion.bots[i].paintCache)));
 assert(await p.evaluate(()=>topDeckMotion.bots.every(b=>b.paintCache.body.width<=96&&b.paintCache.body.height<=96)));
 pass('Keyboard and24 rapid switches reuse the same bounded body/buffer caches, with no idle RAF or canvas repaint');
 await wait(p,500);a=await frontPoint(p);await p.touchscreen.tap(a.x,a.y);await wait(p,65);await p.touchscreen.tap(a.x,a.y);await wait(p,350);
 assert(await p.evaluate(()=>topUpdateUI.open));await p.locator('[data-update="openUiUpdate"]').tap();assert.equal(await p.evaluate(()=>window.qaUpdates),1);
 pass('Double-tapping the front bot keeps the native UI updater menu');
 await wait(p,500);assert(await p.evaluate(()=>canStartSessionStackPull()));
 const source=await p.evaluate(()=>({actual:compAA02.getBoundingClientRect().width,normal:getSessionDropletWidth(getActiveSpaceTitle())}));near(source.actual,source.normal,.01);
 a=await start(p);await p.mouse.move(a.x,a.y+180,{steps:20});await wait(p,120);assert.equal(await p.evaluate(()=>dropletGestureMode),'SESSION');
 assert.equal(await p.locator('#comp-C01 .top-bot-orb').evaluate(n=>getComputedStyle(n).visibility),'hidden');assert.equal(await p.evaluate(()=>getComputedStyle(poolTrack).perspective),'none');await shot(p,'116-vertical-pull');
 await p.mouse.up();await wait(p,1400);assert.equal(await p.evaluate(()=>sessionStackState),'SESSION_STACK_OPEN');
 await p.evaluate(()=>closeSingleFusionCard());await wait(p,1500);assert.equal(await p.evaluate(()=>sessionStackState),'SESSION_STACK_IDLE');resting(await pose(p));
 pass('Conversation down-pull and full return preserve the original title source width and three-space geometry');
 await tapRole(p,-1);p.once('dialog',d=>d.accept('Bot导航测试'));await p.locator('#a04NewWorkspace').tap();await wait(p,300);assert.equal(await p.evaluate(()=>A04_FOLDERS.at(-1).name),'Bot导航测试');
 await tapRole(p,1);await p.evaluate(()=>{wbD02Focus('service');wbEditProfile()});await wait(p);
 const secret=p.locator('#d02-profile-editor input[type="password"]');await secret.fill('qa-only-key-116');await ime(p,{top:28,bottom:24},330);
 const field=await secret.boundingBox();assert(field.y+field.height<=470.6);await shot(p,'116-api-ime');await ime(p,{top:28,bottom:24});await p.locator('.d02-service-primary').tap();await wait(p);assert.equal(await p.evaluate(()=>wbD02UI.editor),null);
 pass('Archive and data bots still reach standalone folder creation and API editing/saving with simulated native IME');
 await choose(p,0);await p.locator('#chatRealInput').fill('Bot换位保留草稿');await ime(p,{top:28,bottom:24},330);const f=await p.locator('#comp-F01').boundingBox();assert(f.y+f.height<=470.6);await ime(p,{top:28,bottom:24});await choose(p,1);await choose(p,0);assert.equal(await p.locator('#chatRealInput').inputValue(),'Bot换位保留草稿');
 assert(await p.evaluate(()=>qaOriginalInput===chatRealInput&&qaOriginalPages.every((n,i)=>n===poolSurfaces[i])));
 pass('Conversation draft, original page/input identities and F01 keyboard projection remain intact across bot navigation');
 await p.evaluate(()=>dismissF01());await wait(p);a=await start(p);await p.mouse.move(a.x-unit*.7,a.y,{steps:8});await wait(p,40);
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden});
 await p.mouse.up();await wait(p);await selected(p,0);resting(await pose(p));assert.equal(await p.evaluate(()=>topDeckMotion.frame),0);
 await p.emulateMedia({reducedMotion:'reduce'});await choose(p,-1);resting(await pose(p));assert.equal(await p.evaluate(()=>topDeckMotion.frame),0);
 assert.equal(await p.evaluate(()=>localStorage.length),0);await p.reload();await wait(p,700);assert.equal(await p.evaluate(()=>A04_FOLDERS.length),2);
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 pass('Background cancellation, reduced motion and page-only data reset finish cleanly without Termux API requests or script errors');
 // UI117 deliberately changes surface pixels. Keep116 navigation checks above,
 // then compare identical states/geometry and specific shadow evidence below.
 const baseDir=process.env.DSH_TEST_BASELINE;assert(baseDir,'Frozen116 required');
 await p.close();p=await open(root);const old=await open(baseDir);
 const rect=async(q,s)=>q.locator(s).first().evaluate(n=>{
  const c=getComputedStyle(n);return {...n.getBoundingClientRect().toJSON(),shadow:c.boxShadow,
   fill:c.backgroundColor,image:c.backgroundImage,translate:c.translate,duration:c.transitionDuration,transform:c.transform};
 });
 const equalBox=(a,b,vertical=true)=>{near(a.x,b.x,.05);near(a.width,b.width,.05);near(a.height,b.height,.05);if(vertical)near(a.y,b.y,.05)};
 const seed=()=>{
  wbState.profiles={qaA:{profileId:'qaA',alias:'主服务',providerType:'deepseek',baseUrl:'https://example.invalid',credentialRef:null,supportedModels:['DeepSeek-V4.1-Flash'],enabled:true,connectionState:'unverified'},
   qaB:{profileId:'qaB',alias:'备用服务',providerType:'openai',baseUrl:'https://example.invalid',credentialRef:null,supportedModels:['测试模型'],enabled:true,connectionState:'unverified'}};
  wbD02UI.selectedProfile=null;wbD02UI.selectedCall=null;wbD02UI.previewUsage=true;renderD02Page();
 };
 const pixelChanges=async(q,ref,box)=>{
  const a=PNG.sync.read(await q.screenshot()),b=PNG.sync.read(await ref.screenshot()),scale=a.width/q.viewportSize().width;
  let count=0,max=0;for(let y=Math.max(0,Math.ceil(box.y*scale));y<Math.min(a.height,Math.floor((box.y+box.height)*scale));y++)for(let x=Math.max(0,Math.ceil(box.x*scale));x<Math.min(a.width,Math.floor((box.x+box.width)*scale));x++){
   const at=(y*a.width+x)*4,d=Math.max(...[0,1,2].map(c=>Math.abs(a.data[at+c]-b.data[at+c])));if(d>2)count++;max=Math.max(max,d);
  }return {count,max,box};
 };
 for(const c of [{width:360,height:800,top:28,bottom:24},{width:393,height:873,top:44,bottom:26},{width:320,height:640,top:28,bottom:24,left:4,right:4}]){
  for(const q of [p,old]){
   await q.setViewportSize({width:c.width,height:c.height});await ime(q,c);await choose(q,-1);
   await q.evaluate(()=>{setA04View('folders');A04_FOLDERS.forEach(f=>f.expanded=false);renderA04Sessions()});await wait(q);
  }
  for(const s of ['.a04-section','.a04-section-tabs','.a04-folder'])equalBox(await rect(p,s),await rect(old,s));
  let shell=await rect(p,'.a04-section');assert.equal(shell.image,'none');assert(shell.shadow.includes('inset'));
  const a04Shadow=await pixelChanges(p,old,{x:shell.x+30,y:shell.bottom+1,width:shell.width-60,height:7});assert(a04Shadow.count>40,JSON.stringify(a04Shadow));
  const neighbor=await rect(p,'.a04-folder:nth-child(2)');
  const frames=await p.evaluate(async()=>{
   document.querySelector('.a04-folder-toggle').click();const samples=[],t=performance.now();
   while(performance.now()-t<380){await new Promise(requestAnimationFrame);const a=document.querySelector('.a04-folder'),b=a.nextElementSibling;samples.push({t:performance.now()-t,a:a.getBoundingClientRect().toJSON(),b:b.getBoundingClientRect().toJSON(),translate:getComputedStyle(a).translate,transform:getComputedStyle(a).transform})}return samples;
  });
  assert(frames.some(f=>f.a.height>45&&f.a.height<frames.at(-1).a.height-1));
  assert(frames.every(f=>Math.abs(f.b.height-neighbor.height)<.05&&Math.abs(f.b.width-neighbor.width)<.05&&f.transform==='none'));
  assert(frames.at(-1).b.y>neighbor.y+10);assert.equal((await rect(p,'.a04-folder')).translate,'0px -1px');
  await p.locator('.a04-folder-toggle').first().tap();await wait(p);equalBox(await rect(p,'.a04-folder:nth-child(2)'),neighbor);
  await shot(p,'117-folders-'+c.width);
  for(const q of [p,old]){await choose(q,1);await q.evaluate(seed);await q.evaluate(()=>wbD02Focus('service'));await wait(q)}
  for(const s of ['#d02-tools','#d02-usage','.d02-profile-item'])equalBox(await rect(p,s),await rect(old,s));
  const profile=await rect(p,'.d02-profile-item');assert.equal(profile.height,56);assert.equal(profile.image,'none');
  const gridClip=await p.locator('.wb-d02').evaluate(n=>({clip:getComputedStyle(n).overflow,margin:getComputedStyle(n).overflowClipMargin}));
  assert.equal(gridClip.clip,'clip');assert.equal(gridClip.margin,'10px');
  const prior=await rect(p,'.d02-profile-item:nth-child(2)');
  await p.locator('.d02-profile-name').first().tap();await wait(p);assert.equal((await rect(p,'.d02-profile-item')).height,96);
  const lifted=await rect(p,'.d02-profile-item');assert.equal(lifted.translate,'0px -1px');assert.notEqual(lifted.shadow,profile.shadow);
  const second=await rect(p,'.d02-profile-item:nth-child(2)');near(second.height,prior.height,.05);near(second.width,prior.width,.05);near(second.y-prior.y,40,.05);
  await p.locator('.d02-profile-name').first().tap();await wait(p);equalBox(await rect(p,'.d02-profile-item:nth-child(2)'),prior);
  await shot(p,'117-profiles-'+c.width);
  const tools=await rect(p,'#d02-tools'),d02Shadow=await pixelChanges(p,old,{x:tools.x+30,y:tools.bottom+1,width:tools.width-60,height:7});assert(d02Shadow.count>40,JSON.stringify(d02Shadow));
  for(const q of [p,old]){await q.evaluate(()=>wbD02Focus('token'));await wait(q);await q.locator('.d02-calls-tab').tap();await wait(q)}
  const call=await rect(p,'.d02-call-card'),before=await rect(old,'.d02-call-card');equalBox(call,before,false);near(call.y-before.y,3,.05);assert.equal(call.height,56);
  await p.locator('.d02-call-summary').first().tap();await wait(p);const expanded=await rect(p,'.d02-call-card');assert.equal(expanded.height,116);assert.equal(expanded.translate,'0px -1px');near(expanded.width,before.width,.05);
  await shot(p,'117-calls-'+c.width);await p.locator('.d02-call-summary').first().tap();await wait(p);
  for(const q of [p,old]){await q.evaluate(()=>wbD02Focus('plugins'));await wait(q)}
  const plugin=await rect(p,'.d02-plugin-item');equalBox(plugin,await rect(old,'.d02-plugin-item'));assert.equal(plugin.height,60);
  const nextPlugin=await rect(p,'.d02-plugin-item:nth-child(2)');await p.locator('.d02-plugin-name').first().tap();await wait(p);
  const nextExpanded=await rect(p,'.d02-plugin-item:nth-child(2)');near(nextPlugin.width,nextExpanded.width,.05);near(nextPlugin.height,nextExpanded.height,.05);assert(nextExpanded.y>nextPlugin.y);
  assert.equal((await rect(p,'.d02-plugin-item')).translate,'0px -1px');await shot(p,'117-plugin-'+c.width);
  for(let i=0;i<6;i++){await p.locator('.d02-plugin-name').first().tap();await wait(p,45)}await wait(p);
  assert(await p.locator('.d02-plugin-item').first().evaluate(n=>n.classList.contains('is-expanded')));
  await p.locator('.d02-plugin-name').first().tap();await wait(p); // normalize before the next viewport comparison
  records.push({depthScreen:c,shadowPixels:{a04Shadow,d02Shadow},folderFrames:frames.length,profileWidth:profile.width,callWidth:call.width,pluginWidth:plugin.width});
 }
 pass('Three phone widths: large cards retain exact geometry with visible bottom shadows; all full-width list rows keep their dimensions and neighbors only move');
 pass('Expanded folder/API/call/extension rows lift1px on the original320ms clock and return cleanly, including rapid reversals');

 await p.setViewportSize({width:393,height:873});await ime(p,{top:30,bottom:24});await choose(p,1);await p.evaluate(()=>wbD02Focus('token'));await wait(p);
 const rangeButton=p.locator('.d02-range button[aria-pressed="true"]'),range=await rangeButton.boundingBox();
 const released=await rect(p,'.d02-range-thumb');await p.mouse.move(range.x+range.width/2,range.y+range.height/2);await p.mouse.down();await wait(p,60);
 const pressed=await rect(p,'.d02-range-thumb');assert.notEqual(pressed.shadow,released.shadow);assert(!pressed.shadow.match(/rgba\([^)]*\) 0px [23]px/));
 await shot(p,'117-capsule-press');await p.mouse.up();await wait(p);assert.equal((await rect(p,'.d02-range-thumb')).shadow,released.shadow);
 assert((await rect(p,'.d02-range')).shadow.includes('inset'));pass('Selected capsule press replaces the raised shadow with the shared recessed shadow; the track remains inset');

 for(const q of [p,old]){await q.setViewportSize({width:393,height:873});await ime(q,{top:30,bottom:24});await choose(q,0);await q.evaluate(()=>dismissF01());await wait(q)}
 equalBox(await rect(p,'#comp-F01'),await rect(old,'#comp-F01'));equalBox(await rect(p,'#btnSend'),await rect(old,'#btnSend'));
 assert.equal(await p.evaluate(()=>DSHF01Glass.inspect().active.width),Math.round((await rect(p,'#comp-F01')).width));
 const send=await rect(p,'#btnSend');assert.notEqual(send.shadow,'none');
 await p.locator('#chatRealInput').fill('117立体层次测试');await p.locator('#btnSend').hover();await p.mouse.down();await wait(p,370);
 assert.equal((await rect(p,'#btnSend')).translate,'0px 1px');await p.mouse.move(10,400);await p.mouse.up();await wait(p);assert.equal((await rect(p,'#btnSend')).translate,'none');
 for(const i of [0,1,2]){for(const q of [p,old]){await q.evaluate(i=>setF01FunctionMode(i),i);await wait(q)}equalBox(await rect(p,'#comp-F01'),await rect(old,'#comp-F01'));await shot(p,'117-function-'+i)}
 await p.evaluate(()=>setF01FunctionMode(1));await wait(p);assert.equal((await rect(p,'.f01-config-list')).fill,'rgb(237, 247, 250)');assert.notEqual((await rect(p,'.f01-config-list')).shadow,'none');
 await ime(p,{top:30,bottom:24},330);await p.evaluate(()=>{setF01FunctionMode(null);chatRealInput.focus()});await wait(p);const composer=await rect(p,'#comp-F01');assert(composer.bottom<=543.6);
 assert.equal(await p.locator('#chatRealInput').inputValue(),'117立体层次测试');await ime(p,{top:30,bottom:24});await p.evaluate(()=>dismissF01());
 pass('F01 retains its original glass, dimensions, draft and keyboard projection; the send button presses independently and function surfaces sit above the glass');

 for(const q of [p,old]){await choose(q,-1);await q.evaluate(()=>setA04View('library'));await wait(q)}
 equalBox(await rect(p,'.a04-shelf-object'),await rect(old,'.a04-shelf-object'));
 equalBox(await rect(p,'.a04-shelf-deck'),await rect(old,'.a04-shelf-deck'));
 assert.equal((await rect(p,'.a04-shelf-object')).image,'none');assert.equal((await rect(p,'.a04-shelf-deck')).image,'none');
 await p.locator('.a04-classify-button').first().tap();await p.evaluate(()=>{const c=a04CurrentContext();c.openOrganizeSpread(c.project.categories[0].id)});assert(await p.locator('.a04-organize-spread').isVisible());
 await shot(p,'117-library-organize');await p.locator('[aria-label="收起展开文件"]').tap();await p.locator('.a04-classify-button').first().tap();
 await shot(p,'117-library');pass('Project files and tray keep their original geometry, depth order and organize controls; solid file faces/contact shadows are visible');

 await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>setA04View('folders'));await p.locator('.a04-folder-toggle').first().tap();
 assert.equal((await rect(p,'.a04-folder')).duration,'0s');await p.evaluate(()=>shiftPoolTrack(1));await wait(p);await p.evaluate(()=>wbD02Focus('service'));await p.locator('.d02-profile-name').first().tap();assert.equal((await rect(p,'.d02-profile-item')).duration,'0s');
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);pass('Reduced motion covers added elevation; all exercised states have no script errors or Termux requests');
 await old.close();
 fs.writeFileSync(path.join(root,'docs/depth117-browser.json'),JSON.stringify({version:manifest.version,baseline:'17.4.116',frontendSha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,manifest.frontend))).digest('hex'),passed:true,checks,records,errors,apiRequests:requests,browser:await browser.version(),nativeBridge:'simulated110',android:false},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>browser?.close());
