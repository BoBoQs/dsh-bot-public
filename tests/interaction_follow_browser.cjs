// Production HTML, real Chromium touch input, simulated APK72 IME packets.
// Same-turn position checks detect an extra UI RAF; no Android FPS claim.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-follow-');fs.mkdirSync(output,{recursive:true});
const checks=[],records=[],errors=[],warnings=[];let browser,phase='setup';
async function open(dir){
 const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),html=fs.readFileSync(path.join(dir,manifest.frontend),'utf8');
 const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:3});
 page.on('pageerror',e=>(e.message==='ResizeObserver loop completed with undelivered notifications.'?warnings:errors).push({version:manifest.version,phase,message:e.message}));
 await page.addInitScript(()=>{window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.72',windowPolicy:'overlay',systemBarInsets:'page',systemBars:'persistent',edgeToEdge:true,frontendInApk:true})}});
 await page.route('http://127.0.0.1:8765/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({body:html,contentType:'text/html'}):r.fulfill({status:503,body:'{}',contentType:'application/json'}));
 await page.goto('http://127.0.0.1:8765/');await packet(page,0,false);await page.evaluate(()=>jumpToStep(3));await page.waitForTimeout(650);
 await page.addStyleTag({content:'.code-tag{visibility:hidden!important}'});return page;
}
async function packet(page,height,animating=true){return page.evaluate(({height,animating})=>{
 const data={protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:height*3,overlapPx:height*3,safeTopPx:84,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,visible:height>0,animating,nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:240,animationFraction:Math.min(1,height/340)};
 const accepted=window.__DSH_NATIVE_IME__.update(data),rect=n=>n.getBoundingClientRect().toJSON();
 return {height,accepted,dock:rect(compF01Dock),card:rect(compF01),viewport:rect(c03ScrollViewport),home:rect(homeViewport),e01:rect(compE01),input:chatRealInput.value,caret:chatRealInput.selectionStart,focused:document.activeElement===chatRealInput,inputting:compF01Dock.classList.contains('is-inputting'),shift:imeF01Shift,readingShift:parseFloat(getComputedStyle(compC02).getPropertyValue('--c03-composer-shift'))||0};
 },{height,animating});}
const frame=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
const thumb=page=>page.evaluate(()=>{const r=c03ScrollThumb.getBoundingClientRect(),v=c03ScrollViewport.getBoundingClientRect();return {x:r.x+r.width/2,top:r.top,height:r.height,viewport:v.toJSON(),scroll:c03ScrollViewport.scrollTop,max:c03ScrollViewport.scrollHeight-c03ScrollViewport.clientHeight,anim:c03BorderScrollAnimId,target:c03BorderScrollTarget,grab:c03DragGrabY,touch:c03TouchIdentifier,pointer:c03DragPointer,reading:c03ReadingOffsetActive()};});
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 assert(process.env.DSH_TEST_BASELINE,'Provide frozen81');
 const old=await open(path.resolve(process.env.DSH_TEST_BASELINE));await old.locator('#chatRealInput').tap();await old.waitForTimeout(250);const before=await packet(old,160);assert(before.dock.bottom>630,'Frozen81 must still wait for a UI frame');records.push({case:'81 same-turn IME negative control',...before});await old.close();
 const page=await open(root);phase='follow';await page.locator('#c03GenerateSequence').tap();await page.waitForTimeout(100);
 await page.evaluate(()=>activateC03ReadingAvoidance());await page.waitForTimeout(230);await page.locator('#chatRealInput').tap();
 await page.evaluate(()=>{chatRealInput.value='丝滑跟随\n快速开合🙂';chatRealInput.setSelectionRange(5,5);chatRealInput.dispatchEvent(new Event('input',{bubbles:true}));});
 const samples=[];
 for(const h of [48,90,156,232,300,340,300,232,160,232,300,160,90,48,20]){const p=await packet(page,h);samples.push(p);assert(p.accepted);assert(Math.abs(p.dock.bottom-(766-Math.max(0,h-24)))<.7,JSON.stringify(p));assert(Math.abs(p.readingShift)<.01);assert(Math.abs(p.card.top-p.viewport.bottom-4)<1.1);assert.equal(p.input,'丝滑跟随\n快速开合🙂');assert.equal(p.caret,5);assert(p.focused);await frame(page);}
 const closed=await packet(page,0,false);assert(Math.abs(closed.dock.bottom-766)<.2);assert(!closed.inputting);await page.waitForTimeout(400);const settled=await packet(page,0,false);assert(Math.abs(settled.card.height-closed.card.height)<.2);assert(closed.focused&&settled.focused);records.push({case:'same-turn live IME and reversal',samples,closed,settled});checks.push('Opening, closing and rapid reversals project each native packet before the callback returns; reading retreat cannot compete with IME');checks.push('Native close completion also restores card posture immediately; later settle causes no height jump and preserves text/caret/focus');
 for(const p of samples)for(const key of ['home','e01'])for(const dim of ['x','y','width','height'])assert(Math.abs(p[key][dim]-closed[key][dim])<.2);checks.push('IME leaves full-window page geometry unchanged and preserves the 4px reading clearance');
 const invalid=await page.evaluate(()=>{const old=imeNativeSequence,p=compF01Dock.getBoundingClientRect().bottom;const ok=window.__DSH_NATIVE_IME__.update({...imeNativeState,sequence:old});return {ok,p,next:compF01Dock.getBoundingClientRect().bottom}});assert(!invalid.ok&&invalid.p===invalid.next);checks.push('Stale native sequence cannot move the input');
 await page.evaluate(()=>{chatRealInput.blur();});await page.waitForTimeout(600);await page.evaluate(()=>{c03ScrollViewport.scrollTop=(c03ScrollViewport.scrollHeight-c03ScrollViewport.clientHeight)*.4;syncC03ScrollThumb();});await frame(page);
 const cdp=await page.context().newCDPSession(page),touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y}],modifiers:0});
 const start=await thumb(page),y=start.top+start.height/2;await touch('touchStart',start.x,y);await frame(page);const grab=await thumb(page);assert(Math.abs(grab.scroll-start.scroll)<1,'Grabbing the rendered thumb changed the reading position');
 const drag=[];for(const delta of [18,38,70,110,75,36,-14,-40,4]){const pointerY=y+delta;await touch('touchMove',start.x,pointerY);await frame(page);const p=await thumb(page);drag.push({pointerY,...p});assert(p.target===null&&p.anim===null,'Thumb still has a chase animation after its next frame');assert(Math.abs(p.top+p.grab-pointerY)<2,JSON.stringify(drag.at(-1)));}
 await touch('touchEnd');await frame(page);let stopped=await thumb(page);assert(stopped.touch===null&&stopped.pointer===null&&stopped.anim===null&&stopped.target===null);records.push({case:'real touch thumb grab, drag and release',start,grab,drag,stopped});checks.push('Real touch grabs the visible thumb without jumping; both directions track the finger and settle in one coalesced frame with no release tail');
 await page.waitForTimeout(600);const middle=await thumb(page);await touch('touchStart',middle.x,middle.top+middle.height/2);await touch('touchMove',middle.x,middle.viewport.bottom-18);await frame(page);const atEnd=await thumb(page);assert(atEnd.max-atEnd.scroll<1);await touch('touchCancel');await frame(page);stopped=await thumb(page);assert(stopped.touch===null&&stopped.anim===null&&stopped.target===null);checks.push('Dragging to the edge reaches the real end; cancellation releases the original gesture owner');
 await page.screenshot({path:path.join(output,'83-follow-rest.png')});
 assert.deepEqual(errors,[]);assert(!warnings.some(w=>w.version===m.version&&w.phase==='follow'),JSON.stringify(warnings));checks.push('No operation script errors or observer feedback warnings');
 fs.writeFileSync(path.join(root,`docs/interaction-follow${m.version.split('.').at(-1)}-checks.json`),JSON.stringify({version:m.version,checks,records,errors,warnings,nativeBridge:'simulated',android:false},null,2)+'\n');console.log(JSON.stringify({checks:checks.length,maxSameTurnIMEError:Math.max(...samples.map(p=>Math.abs(p.dock.bottom-(766-Math.max(0,p.height-24))))),maxThumbFingerError:Math.max(...drag.map(p=>Math.abs(p.top+p.grab-p.pointerY))),warnings,output}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close()});
