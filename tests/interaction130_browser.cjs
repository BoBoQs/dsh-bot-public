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

const opacity=p=>p.locator('.top-nav-item.is-current .top-bot-orb').evaluate(n=>+getComputedStyle(n).opacity);
const rects=p=>p.evaluate(()=>Object.fromEntries(['.top-nav-item.is-current .top-bot-orb','#comp-F01-dock','.orbit-chat-readout','#c03ScrollViewport'].map(s=>[s,document.querySelector(s).getBoundingClientRect().toJSON()])));
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await open();await ime(p,{top:28,bottom:24});
 const positions=await p.evaluate(()=>{const sample=()=>[...document.querySelectorAll('.orbit-readout,.a04-section-heading,#d02-tools')].map(n=>({y:n.getBoundingClientRect().y,opacity:getComputedStyle(n).opacity,translate:getComputedStyle(n).translate}));const rest=sample(),rows=[];for(const pos of [.1,.5,.9,1.1,1.5,1.9,2.5]){projectTopDeck(pos);rows.push(sample())}projectTopDeck(currentPoolSlot+1);return{rest,rows,mask:getComputedStyle(poolViewport).maskImage}});
 assert.equal(positions.mask,'none');for(const row of positions.rows)row.forEach((v,i)=>{assert(Math.abs(v.y-positions.rest[i].y)<.1);assert.equal(v.opacity,positions.rest[i].opacity);assert.equal(v.translate,positions.rest[i].translate)});pass('功能池全程无读数消隐、控件升降及轨道裁切遮罩');
 const cdp=await p.context().newCDPSession(p);
 const pt=async q=>p.evaluate(q=>{const wrapped=((q+1.5)%3+3)%3-1.5,g=compAA01.getBoundingClientRect(),v=botOrbitPoint(botOrbitRoute(wrapped));return{x:g.left+v.x,y:g.top+v.y}},q);
 const start=await pt(.8);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...start,id:1}]});let maximum=-Infinity,minimum=Infinity,prev=null;
 for(let i=1;i<=108;i++){const q=.8-i*.06,point=await pt(q);await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point,id:1}]});await p.waitForTimeout(8);const st=await p.evaluate(()=>({pos:topDeckMotion.position,mode:topBarGestureMode}));if(i>3)assert.equal(st.mode,'DECK');maximum=Math.max(maximum,st.pos);minimum=Math.min(minimum,st.pos);if(prev!==null)assert(Math.abs(st.pos-prev)<.6);prev=st.pos}
 assert(maximum-minimum>5.5,'must traverse more than one full turn without a rubber stop');
 for(let i=1;i<=18;i++){const point=await pt(.8-108*.06+i*.06);await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point,id:1}]});await p.waitForTimeout(8)}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(400);
 assert(await p.evaluate(()=>!topDeckMotion.frame&&!isPoolTransitioning&&topDeckMotion.position===currentPoolSlot+1&&topDeckMotion.poolPosition===currentPoolSlot+1));measurements.push({multiTurn:{maximum,minimum}});pass('真实触摸连续两圈及途中反向，无一格阻尼墙，松手共同归位');
 await p.evaluate(()=>shiftPoolTrack(-1));await p.waitForTimeout(300);
 await p.evaluate(()=>{window.qaFolderNode=a04SessionUI.rows.get('workspace').node;setA04FolderExpanded(A04_FOLDERS[0],true)});await p.waitForTimeout(350);
 await p.locator('[data-a04-view="library"]').tap();await p.waitForTimeout(35);
 const inFlight=await p.locator('#a04LibraryPanel').evaluate(n=>({opacity:+getComputedStyle(n).opacity,translate:getComputedStyle(n).translate,hidden:n.hidden,inert:n.inert}));assert(inFlight.opacity>0&&inFlight.opacity<1);assert(!inFlight.hidden&&!inFlight.inert);measurements.push({archiveTransition:inFlight});
 await p.locator('[data-a04-view="folders"]').tap();await p.waitForTimeout(360);
 assert(await p.evaluate(()=>qaFolderNode===a04SessionUI.rows.get('workspace').node&&A04_FOLDERS[0].expanded&&!a04FolderPanel.inert&&a04LibraryPanel.inert));
 await p.screenshot({path:path.join(out,'folders130.png')});
 for(let i=0;i<3;i++){await p.locator('[data-a04-view="library"]').tap();await p.waitForTimeout(45);await p.locator('[data-a04-view="folders"]').tap();await p.waitForTimeout(45)}await p.waitForTimeout(350);
 assert(await p.locator('#a04FolderScroll').evaluate(n=>getComputedStyle(n).opacity==='1'));pass('归档页签连续过渡、快速反向、原展开状态与DOM身份保持');
 await p.evaluate(()=>{shiftPoolTrack(0);for(let i=0;i<14;i++)appendC03Message(getActiveConversationKey(),{text:i%2?'回复内容清楚可读，保留纯色气泡与柔和底影。':'这是一个较长的输入，检查文字在气泡内的留白、换行和左右对齐。',side:i%2?'left':'right'})});await p.waitForTimeout(450);
 assert.equal(await p.locator('.orbit-chat-readout h2').count(),0);
 const before=await rects(p),button=await p.locator('#c03GenerateSequence').boundingBox();assert(before['#c03ScrollViewport'].top>=button.y+button.height+8);
 await p.evaluate(()=>{c03ScrollViewport.scrollTop=150});await p.waitForTimeout(150);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:170,y:440,id:1}]});
 for(let i=1;i<=10;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:170,y:440-i*12,id:1}]});await p.waitForTimeout(18)}
 assert(await opacity(p)<.1,'Bots fade while context scrolls');const during=await rects(p);assert.deepEqual(during,before,'scroll may not move header/composer/read window');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(1200);assert.equal(await opacity(p),1);
 assert(await p.evaluate(()=>!compE01.classList.contains('c03-is-reading')&&!c03ScrollStopTimer));
 const bubbles=await p.locator('.c03-message').evaluateAll(ns=>ns.slice(0,2).map(n=>{const c=getComputedStyle(n);return{color:c.color,background:c.backgroundColor,shadow:c.boxShadow,padding:[c.paddingTop,c.paddingRight,c.paddingBottom,c.paddingLeft]}}));
 function lum(rgb){return rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)}
 for(const v of bubbles){assert((lum(v.background)+.05)/(lum(v.color)+.05)>7);assert.notEqual(v.shadow,'none');assert.equal(v.padding[1],v.padding[3]);assert.equal(v.padding[0],v.padding[2])}
 measurements.push({bubbles});await p.screenshot({path:path.join(out,'chat130.png')});pass('实际上下文滚动Bot快消/停滚快显，布局不动；双侧气泡文字对比度超过7:1');
 const beforeIdle=await p.evaluate(()=>qaBotPaints);await p.waitForTimeout(350);assert.equal(await p.evaluate(()=>qaBotPaints),beforeIdle);assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);pass('停稳无闲置Bot绘制、无脚本错误或Termux请求');
 await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>{shiftPoolTrack(-1);setA04View('library')});await p.waitForTimeout(50);assert(await p.locator('#a04LibraryPanel').evaluate(n=>getComputedStyle(n).opacity==='1'));pass('减少动态效果直接归稳');
 fs.writeFileSync(path.join(out,'interaction130-browser.json'),JSON.stringify({version:manifest.version,passed:true,checks,measurements,androidDeviceTested:false},null,2));await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1;browser?.close()});
