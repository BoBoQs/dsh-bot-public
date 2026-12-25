// UI115 continuous curved live surface; native110/IME are simulated.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{PNG}=require('pngjs');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const out=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-navigation115-');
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
  await p.addInitScript(()=>{window.qaBotPaints=0;const clear=CanvasRenderingContext2D.prototype.clearRect;CanvasRenderingContext2D.prototype.clearRect=function(...args){if(this.canvas.closest('.top-bot-orb'))window.qaBotPaints++;return clear.apply(this,args)};window.qaBootFrames=[];requestAnimationFrame(function sample(){const s=document.getElementById('stage');if(s){const c=getComputedStyle(s);qaBootFrames.push({ready:document.documentElement.hasAttribute('data-ui-ready'),visible:c.visibility!=='hidden'&&+c.opacity>.01})}if(qaBootFrames.length<24)requestAnimationFrame(sample)});window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,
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
   font:getComputedStyle(b.role).fontSize,paintSize:b.canvas.width,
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
  near(m[1],0,.001);near(m[2],0,.001);near(m[0],m[3],.001);assert(m[0]>.70&&m[0]<=1.001);
  assert(b.roleRect.height>=16.99,JSON.stringify(b.roleRect));assert(b.roleRect.width>=61.99,JSON.stringify(b.roleRect));assert(b.paintSize<=96);
  assert(b.r.x>=g.bar.x-.1);assert(b.r.right<=g.bar.right+.1);
 }
}
function resting(g){
 assert.equal(g.projection,'none');assert.equal(g.curve.filter,'none');near(g.curve.bend,0,.000001);upright(g);const f=g.bots[g.slot+1];near(f.r.x+f.r.width/2,g.bar.x+g.bar.width/2,.01);
 near(f.pose.yaw,0,.001);assert(f.dark>8);assert(f.pose.faceVisible);near(f.eyeCenter,24,1.5);
 const rear=g.bots.filter(b=>b.index!==g.slot+1);
 assert(rear.every(b=>Math.cos(b.pose.yaw)<0&&!b.pose.faceVisible&&b.dark===0&&b.pose.scale<f.pose.scale&&b.z<f.z));
 assert(rear.some(b=>b.pose.x<f.pose.x)&&rear.some(b=>b.pose.x>f.pose.x));
}
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 assert(process.env.DSH_TEST_BASELINE,'Set DSH_TEST_BASELINE to frozen115');const roots=[path.resolve(process.env.DSH_TEST_BASELINE),root],pages=[];
 for(const dir of roots)pages.push(await open(dir));
 const result={version:'17.4.116',baseline:'17.4.115',browser:await browser.version(),android:false};
 const views=async page=>page.evaluate(()=>{const out=[];for(const b of topDeckMotion.bots)for(const interest of [0,.5,1])for(const yaw of [-2.618,-1.6,-.8,0,.8,1.6,2.618]){
  b.paintKey='';paintTopBot(b,{...b.pose,yaw,interest});out.push(Array.from(b.context.getImageData(0,0,b.canvas.width,b.canvas.height).data));
 }updateAA02Position(0,false);return out});
 assert.deepEqual(await views(pages[1]),await views(pages[0]));result.identicalBotPixelViews=63;console.log('PASS 63 original sphere views remain pixel-identical');
 const bench=async(page,frames=600)=>{await page.bringToFront();return page.evaluate(frames=>{
  const poses=Array.from({length:181},(_,i)=>topDeckMotion.bots.map(b=>getTopBotPose(b.index,1+i/180,topDeckMotion.width)));
  const start=performance.now();for(let i=0;i<frames;i++)for(let j=0;j<3;j++)paintTopBot(topDeckMotion.bots[j],poses[i%181][j]);
  const elapsed=performance.now()-start;updateAA02Position(0,false);return elapsed;
 },frames)};
 for(const p of pages)await bench(p,300);
 const times=[[],[]];for(let n=0;n<5;n++)for(const i of n%2?[1,0]:[0,1])times[i].push(await bench(pages[i]));
 result.paint600FramesMs={baseline:times[0],candidate:times[1]};
 const median=a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)];result.paintMedianReduction=1-median(times[1])/median(times[0]);
 assert(result.paintMedianReduction>.15,JSON.stringify(result.paint600FramesMs));console.log('PASS paint median reduction',result.paintMedianReduction);
 result.paintOperations=[];
 for(const page of pages)result.paintOperations.push(await page.evaluate(()=>{
  const stats={sin:0,cos:0,radialGradients:0},sin=Math.sin,cos=Math.cos,prototype=CanvasRenderingContext2D.prototype,gradient=prototype.createRadialGradient;
  try{Math.sin=x=>{stats.sin++;return sin(x)};Math.cos=x=>{stats.cos++;return cos(x)};prototype.createRadialGradient=function(...args){stats.radialGradients++;return gradient.apply(this,args)};
   for(const bot of topDeckMotion.bots){bot.paintKey='';paintTopBot(bot,{...bot.pose,yaw:.75,interest:.5})}
  }finally{Math.sin=sin;Math.cos=cos;prototype.createRadialGradient=gradient;updateAA02Position(0,false)}return stats;
 }));
 result.curveComparison=[];
 for(const pos of [1.08,1.25,1.5,1.75,1.92,2.5,-.5]){
  for(const page of pages)await page.evaluate(pos=>{stopTopDeckFrame();isPoolTransitioning=true;warmPoolSurfaces(-1,1);poolTrack.classList.add('is-pool-turning');projectTopDeck(pos)},pos);
  const images=[];for(let i=0;i<pages.length;i++)images.push(PNG.sync.read(await pages[i].screenshot({path:path.join(out,'cross-'+i+'-'+pos+'.png')})));
  const mapHref=[];for(const page of pages)mapHref.push(await page.evaluate(()=>poolCylinder.map.getAttribute('href')));assert.equal(mapHref[0],mapHref[1]);
  let changed=0,maxDelta=0;const crop=108*2;
  for(let y=crop;y<images[0].height;y++)for(let x=0;x<images[0].width;x++){
   const at=(y*images[0].width+x)*4,delta=Math.max(...[0,1,2,3].map(j=>Math.abs(images[0].data[at+j]-images[1].data[at+j])));if(delta)changed++;maxDelta=Math.max(maxDelta,delta);
  }
  const regions=[];for(const page of pages)regions.push(await page.evaluate(()=>({x:+poolCylinder.filter.getAttribute('x'),width:+poolCylinder.filter.getAttribute('width'),height:poolCylinder.height,viewport:poolCylinder.width})));
  const areaReduction=1-regions[1].width/regions[0].width;assert(areaReduction>.45);
  const original=await pages[1].evaluate(()=>({x:poolCylinder.filter.getAttribute('x'),width:poolCylinder.filter.getAttribute('width')}));
  await pages[1].evaluate(()=>{poolCylinder.filter.setAttribute('x',-poolCylinder.width);poolCylinder.filter.setAttribute('width',poolCylinder.width*3)});
  const wide=PNG.sync.read(await pages[1].screenshot());let controlledChanged=0,controlledMax=0;
  for(let y=crop;y<wide.height;y++)for(let x=0;x<wide.width;x++){
   const at=(y*wide.width+x)*4,d=Math.max(...[0,1,2,3].map(j=>Math.abs(wide.data[at+j]-images[1].data[at+j])));if(d)controlledChanged++;controlledMax=Math.max(controlledMax,d);
  }
  await pages[1].evaluate(original=>{poolCylinder.filter.setAttribute('x',original.x);poolCylinder.filter.setAttribute('width',original.width)},original);
  assert(controlledChanged<64&&controlledMax<=8,JSON.stringify({pos,controlledChanged,controlledMax}));
  const glass=[];for(const page of pages)glass.push(await page.evaluate(()=>({inspect:DSHF01Glass.inspect().active,actual:compF01.getBoundingClientRect().toJSON()})));
  result.curveComparison.push({pos,geometryMapIdentical:true,crossWindow:{changed,maxDelta,glass},sameDomFilterBounds:{changed:controlledChanged,maxDelta:controlledMax},regions,sourceAreaReduction:areaReduction});
 }
 result.frontendSha256=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,manifest.frontend))).digest('hex');result.passed=true;
 fs.writeFileSync(path.join(root,'docs/navigation116-performance.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>browser?.close());
