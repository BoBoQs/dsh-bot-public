// Visible-control pixel regression. APK72 native geometry and the island's
// screenshot position are simulated; no Android rendering or FPS claim.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-corners-');fs.mkdirSync(output,{recursive:true});
const checks=[],records=[],errors=[],warnings=[];let browser,phase='setup';
const width=393,height=873,scale=3,safeTop=120*width/1080;
const nextFrame=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
async function open(dir){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),html=fs.readFileSync(path.join(dir,m.frontend),'utf8');
 const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:scale});
 page.on('pageerror',e=>(e.message==='ResizeObserver loop completed with undelivered notifications.'?warnings:errors).push({version:m.version,phase,message:e.message}));
 await page.addInitScript(()=>{window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.72',frontendInApk:true,windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true})}});
 await page.route('http://127.0.0.1:8765/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({body:html,contentType:'text/html'}):r.fulfill({status:503,body:'{}',contentType:'application/json'}));
 await page.goto('http://127.0.0.1:8765/');
 if(process.env.DSH_TEST_FONT){await page.route('**/__qa_font.otf',r=>r.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}));await page.addStyleTag({content:'@font-face{font-family:DSHQA;src:url(/__qa_font.otf)}body,button,input,textarea,svg text,#comp-AA01 span,#titleBarText{font-family:DSHQA,sans-serif!important}'});await page.evaluate(()=>document.fonts.ready);}
 await page.evaluate(()=>window.__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:0,overlapPx:0,safeTopPx:120,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,visible:false,animating:false,nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:0,animationFraction:0}));
 await page.evaluate(()=>jumpToStep(3));await page.waitForTimeout(650);
 // Codes are diagnostic overlays, not transcript paint. Keep all real controls.
 await page.addStyleTag({content:'.code-tag{visibility:hidden!important}'});
 await page.locator('#c03GenerateSequence').tap();await page.waitForTimeout(100);return page;
}
const measure=page=>page.evaluate(()=>{const rect=n=>n.getBoundingClientRect().toJSON(),frame=document.getElementById('c03ReadingFrame');return {header:rect(compAA01),middle:rect(elC01),composer:rect(compF01),viewport:rect(c03ScrollViewport),frame:frame?rect(frame):null,scroll:c03ScrollViewport.scrollTop,max:c03ScrollViewport.scrollHeight-c03ScrollViewport.clientHeight,first:rect(c03Transcript.firstElementChild),last:rect(c03Transcript.lastElementChild),mask:getComputedStyle(frame||c03ScrollViewport).maskImage,session:sessionStackState};});
async function hold(page,reading){await page.evaluate(reading=>{chatRealInput.blur();c03GestureActive=reading;c03GestureQualified=reading;compAA01.classList.toggle('c03-reading-offset',reading);compF01Dock.classList.toggle('c03-reading-offset',reading);clearTimeout(c03ScrollStopTimer);c03ScrollStopTimer=null;},reading);await page.waitForTimeout(250);}
async function scroll(page,side,where){await page.evaluate(({side,where})=>{const node=[...c03Transcript.children].find(n=>n.classList.contains('is-left')===(side==='left'));if(!node)throw new Error('Missing '+side+' message');const rect=c03ScrollViewport.getBoundingClientRect(),bubble=node.getBoundingClientRect();const delta=where==='top'?bubble.top-(rect.top-16):bubble.bottom-(rect.bottom+16);c03ScrollViewport.scrollTop+=delta;syncC03ScrollThumb();clearTimeout(c03ScrollStopTimer);c03ScrollStopTimer=null;},{side,where});await nextFrame(page);}
async function pixels(page,label){
 const materialVersion='PRISM-V78/DSH'+manifest.version.split('.').at(-1);
 const settle=()=>page.waitForFunction(expected=>{const d=window.DSHGlass?.diagnostics();return !d||d.version!==expected||(!d.pending&&[...(DSHGlass.svgCache?.values()||[])].every(img=>img.complete))},materialVersion,{timeout:7000});
 // The renderer observes body mutations, not a QA stylesheet in <head>.
 // Invalidate the same transcript owner on both sides of the comparison.
 await page.evaluate(()=>window.DSHGlass?.changed?.(c03Transcript,true));await nextFrame(page);await settle();await nextFrame(page);await nextFrame(page);
 const p=await measure(page),visible=path.join(output,label+'-visible.png'),clean=path.join(output,label+'-without-text.png');
 await page.screenshot({path:visible});
 const saved=await page.evaluate(()=>{const old=[c03Transcript.style.getPropertyValue('visibility'),c03Transcript.style.getPropertyPriority('visibility')];c03Transcript.style.setProperty('visibility','hidden','important');return old});await nextFrame(page);await settle();await nextFrame(page);await nextFrame(page);await page.screenshot({path:clean});const after=await measure(page);await page.evaluate(([v,p])=>v?c03Transcript.style.setProperty('visibility',v,p):c03Transcript.style.removeProperty('visibility'),saved);assert(Math.abs(after.header.top-p.header.top)<.2,JSON.stringify({label,before:p.header,after:after.header}));
 // Pixels inside real controls must not depend on a message passing behind
 // them. Check both sides even when one message side is currently empty.
 const boxes={topLeft:[4,0,100,p.header.bottom-5],topRight:[width-100,0,width-4,p.header.bottom-5],bottomLeft:[4,p.composer.top+4,110,height],bottomRight:[width-110,p.composer.top+4,width-4,height]};
 const result=JSON.parse(execFileSync('python3',['-c',
  'import sys,json;from PIL import Image,ImageChops;a=Image.open(sys.argv[1]).convert("RGB");b=Image.open(sys.argv[2]).convert("RGB");s=float(sys.argv[3]);out={};\nfor name,box in json.loads(sys.argv[4]).items():\n box=tuple(round(v*s) for v in box);d=ImageChops.difference(a.crop(box),b.crop(box));data=list(d.get_flattened_data());out[name]={"energy":sum(sum(p) for p in data),"changedPixels":sum(max(p)>2 for p in data),"peak":max(max(p) for p in data)}\nprint(json.dumps(out))',visible,clean,String(scale),JSON.stringify(boxes)],{encoding:'utf8'}));
 records.push({case:label,geometry:p,pixels:result});return result;
}
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});assert(process.env.DSH_TEST_BASELINE,'Provide frozen82 negative control or frozen88 material baseline');
 const baselineVersion=JSON.parse(fs.readFileSync(path.join(process.env.DSH_TEST_BASELINE,'manifest.json'))).version;assert(['17.4.82','17.4.88'].includes(baselineVersion));
 const old=await open(path.resolve(process.env.DSH_TEST_BASELINE));phase='baseline';await scroll(old,'right','top');const before=await pixels(old,baselineVersion+'-right-top');
 await hold(old,true);const oldReading=await measure(old),islandCenter=safeTop/2+1.5;
 if(baselineVersion==='17.4.82'){assert(before.topRight.changedPixels>100);assert(Math.abs(oldReading.middle.y+oldReading.middle.height/2-islandCenter)>4);checks.push('Frozen82 reproduces the corner and alignment failures');}
 else{assert(before.topRight.changedPixels===0);assert(Math.abs(oldReading.middle.y+oldReading.middle.height/2-islandCenter)<.2);checks.push('Frozen88 confirms the inherited corner clipping and aligned reading center before material replacement');}
 records.push({case:baselineVersion+' baseline',geometry:oldReading,islandCenter});await old.close();
 const page=await open(root);phase='corners';
 for(const reading of [false,true]){
  await hold(page,reading);let p=await measure(page);assert(Math.abs(p.viewport.top-p.header.bottom)<.2);assert(Math.abs(p.composer.top-p.viewport.bottom-4)<1.1);
  if(reading){assert(Math.abs(p.middle.top+p.middle.height/2-islandCenter)<.2);records.push({case:'83 aligned reading center',islandCenter,geometry:p});}
  for(const side of ['right','left'])for(const edge of ['top','bottom']){
   await scroll(page,side,edge);const result=await pixels(page,`83-${reading?'retreated':'rest'}-${side}-${edge}`);
   for(const [corner,delta] of Object.entries(result))assert(delta.changedPixels===0,JSON.stringify({reading,side,edge,corner,delta}));
  }
  await page.evaluate(()=>{c03ScrollViewport.scrollTop=c03ScrollViewport.scrollHeight-c03ScrollViewport.clientHeight-110;syncC03ScrollThumb();clearTimeout(c03ScrollStopTimer);c03ScrollStopTimer=null;});await nextFrame(page);
  const bottom=await pixels(page,`83-${reading?'retreated':'rest'}-bottom`);for(const [corner,delta] of Object.entries(bottom))assert(delta.changedPixels===0,JSON.stringify({reading,corner,delta}));
 }
 checks.push('Both message sides leave zero text-dependent pixels in all four visible-control corners, at rest and while controls retreat');checks.push('The screenshot-calibrated island and middle label share the same center after reading retreat');
 await hold(page,false);await page.evaluate(()=>{c03ScrollViewport.scrollTop=0;syncC03ScrollThumb()});let p=await measure(page);assert(Math.abs(p.first.top-(safeTop+58))<.2);
 await page.evaluate(()=>{c03ScrollViewport.scrollTop=c03ScrollViewport.scrollHeight;syncC03ScrollThumb()});await nextFrame(page);p=await measure(page);assert(Math.abs(p.composer.top-p.last.bottom-8)<.3);checks.push('First message position and the fully visible final card with an 8px composer gap are retained');
 // Actual reading gesture exercises the inherited boundary during its tween.
 const cdp=await page.context().newCDPSession(page),touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:170,y}],modifiers:0});
 await page.evaluate(()=>{c03ScrollViewport.scrollTop=500;syncC03ScrollThumb()});await touch('touchStart',540);const following=[];
 for(const y of [520,480,430,380,330]){await touch('touchMove',y);await nextFrame(page);p=await measure(page);following.push(p);assert(Math.abs(p.viewport.top-p.header.bottom)<.2);assert(Math.abs(p.composer.top-p.viewport.bottom-4)<1.1);}
 await touch('touchEnd');await page.waitForFunction(()=>!compAA01.classList.contains('c03-reading-offset'),{},{timeout:4000});await page.waitForTimeout(350);p=await measure(page);assert(Math.abs(p.viewport.top-p.header.bottom)<.2);assert(Math.abs(p.header.top-(safeTop+4))<.2,JSON.stringify(p));records.push({case:'real touch reading and recovery',following,restored:p});checks.push('Actual touch scrolling keeps both boundaries attached through avoidance and returns to the original resting anchors');
 const parentage=await page.evaluate(()=>({parent:c03ScrollViewport.parentElement.id,mask:getComputedStyle(c03ScrollViewport).maskImage,clip:getComputedStyle(c03ReadingFrame).clipPath,pointer:getComputedStyle(c03ScrollViewport).pointerEvents}));assert.equal(parentage.parent,'c03ReadingFrame');assert.equal(parentage.mask,'none');assert.equal(parentage.clip,'inset(0px)');assert.equal(parentage.pointer,'auto');checks.push('Only the stationary reading frame clips and masks; the original native scroller retains hit testing');
 assert.deepEqual(errors,[]);assert(!warnings.some(w=>w.version===manifest.version&&w.phase==='corners'),JSON.stringify(warnings));checks.push('No operation script errors or observer feedback warnings');
 fs.writeFileSync(path.join(root,`docs/reading-corners${manifest.version.split('.').at(-1)}-checks.json`),JSON.stringify({version:manifest.version,checks,records,errors,warnings,nativeBridge:'simulated',phoneGeometry:'Android API36 mobile viewport; 1080×2400 native packet',island:'QA reference from screenshot, not native island introspection',android:false},null,2)+'\n');console.log(JSON.stringify({checks:checks.length,baselineGhostPixels:before.topRight.changedPixels,islandCenter,warnings,output}));
})().catch(e=>{fs.writeFileSync(path.join(root,`docs/reading-corners${manifest.version.split('.').at(-1)}-checks.json`),JSON.stringify({version:manifest.version,passed:false,status:'strict-pixel-comparison-failed',checks,records,errors,warnings,failure:{phase,message:e.message},nativeBridge:'simulated',phoneGeometry:'Android API36 mobile viewport; 1080×2400 native packet',island:'QA reference from screenshot, not native island introspection',android:false},null,2)+'\n');console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close()});
