// Rendered reading accessibility and actual alpha at the scroll edges.
// APK72 geometry is simulated; this does not certify Android behavior.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-reading-');fs.mkdirSync(output,{recursive:true});
const checks=[],records=[],errors=[],warnings=[];let browser,phase='setup';
async function open(dir){
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),html=fs.readFileSync(path.join(dir,manifest.frontend),'utf8');
  const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:3,isMobile:true,hasTouch:true});
  page.on('pageerror',e=>(e.message==='ResizeObserver loop completed with undelivered notifications.'?warnings:errors).push({version:manifest.version,phase,message:e.message}));
  await page.addInitScript(()=>{window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.72',frontendInApk:true,appUpdate:true,uiUpdateProtocol:1,windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true})}});
  await page.route('http://127.0.0.1:8765/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({body:html,contentType:'text/html'}):r.fulfill({status:503,body:'{}',contentType:'application/json'}));
  await page.goto('http://127.0.0.1:8765/');
  if(process.env.DSH_TEST_FONT){await page.route('**/__qa_font.otf',r=>r.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}));await page.addStyleTag({content:'@font-face{font-family:DSHQA;src:url(/__qa_font.otf)}body,button,input,textarea,svg text,#comp-AA01 span,#titleBarText{font-family:DSHQA,sans-serif!important}'});await page.evaluate(()=>document.fonts.ready);}
  await native(page,0);await page.evaluate(()=>jumpToStep(3));await page.waitForTimeout(650);
  await page.addStyleTag({content:'.code-tag{visibility:hidden!important}'});
  await page.locator('#c03GenerateSequence').tap();await page.waitForTimeout(150);return page;
}
const native=(page,height)=>page.evaluate(height=>window.__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:height*3,overlapPx:height*3,safeTopPx:84,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,visible:height>0,animating:false,nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:0,animationFraction:0}),height);
const measure=page=>page.evaluate(()=>{
  const rect=n=>n.getBoundingClientRect().toJSON(),node=c03Transcript.lastElementChild,range=document.createRange();
  range.setStart(node.firstChild,Math.max(0,node.firstChild.length-3));range.setEnd(node.firstChild,node.firstChild.length);
  const style=getComputedStyle(document.getElementById("c03ReadingFrame") || c03ScrollViewport);
  return {viewport:rect(c03ScrollViewport),header:rect(compAA01),composer:rect(compF01),bubble:rect(node),lastGlyph:rect(range),
    top:c03ScrollViewport.scrollTop,max:c03ScrollViewport.scrollHeight-c03ScrollViewport.clientHeight,
    fadeTop:parseFloat(style.getPropertyValue('--c03-fade-top'))||0,fadeBottom:parseFloat(style.getPropertyValue('--c03-fade-bottom'))||0,
    headerShift:parseFloat(getComputedStyle(compE01).getPropertyValue('--c03-header-shift'))||0,
    composerShift:parseFloat(getComputedStyle(compC02).getPropertyValue('--c03-composer-shift'))||0,
    text:chatRealInput.value,caret:chatRealInput.selectionStart,mask:style.maskImage};
});
async function end(page){await page.evaluate(()=>{c03ScrollViewport.scrollTop=c03ScrollViewport.scrollHeight;syncC03ScrollThumb()});await page.waitForTimeout(80);return measure(page)}
const clearance=p=>{assert(Math.abs(p.composer.top-p.viewport.bottom-4)<1.1,JSON.stringify(p));assert(p.bubble.bottom<=p.composer.top-7.5,JSON.stringify(p));assert(p.lastGlyph.bottom<p.composer.top-12,JSON.stringify(p));};
(async()=>{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
  assert(process.env.DSH_TEST_BASELINE,'Provide frozen80 baseline');
  const old=await open(path.resolve(process.env.DSH_TEST_BASELINE)),before=await end(old);
  assert(before.lastGlyph.bottom>before.composer.top,'Frozen80 must reproduce inaccessible final text');
  await old.screenshot({path:path.join(output,'80-inaccessible-end.png')});await old.close();records.push({case:'80 negative control',...before});
  const page=await open(root);phase='reading';const after=await end(page);clearance(after);assert.equal(after.fadeBottom,0);
  assert(Math.abs(after.viewport.top-70)<.2);records.push({case:'83 latest text',...after});
  await page.screenshot({path:path.join(output,'83-visible-end.png')});checks.push('Frozen80 hides the last glyph at maximum scroll; current last text is fully above the composer with an 8px outer gap');
  await page.evaluate(()=>{c03ScrollViewport.scrollTop=0;syncC03ScrollThumb()});await page.waitForTimeout(80);
  const first=await measure(page);assert.equal(first.fadeTop,0);assert.equal(first.fadeBottom,16);assert(first.bubble.top>=first.viewport.top+3.5);
  await page.screenshot({path:path.join(output,'83-visible-start.png')});const firstTop=await page.locator('.c03-message').first().evaluate(n=>n.getBoundingClientRect().top);assert(Math.abs(firstTop-86)<.2);checks.push('The whole-message clip starts below the visible header at y70, while the initial message still starts at the shared y86 content line');
  await page.evaluate(()=>{c03ScrollViewport.scrollTop=(c03ScrollViewport.scrollHeight-c03ScrollViewport.clientHeight)*.53;syncC03ScrollThumb()});await page.waitForTimeout(80);
  const middle=await measure(page);assert.equal(middle.fadeTop,16);assert.equal(middle.fadeBottom,16);
  await page.screenshot({path:path.join(output,'83-middle-reading.png')});
  // Isolate edge alpha here; reading_corners_browser separately checks the
  // complete message plane against visible controls with a frozen82 control.
  const header=await page.addStyleTag({content:'#comp-AA01{visibility:hidden!important}'});
  const masked=path.join(output,'83-middle-fade.png'),unmasked=path.join(output,'83-middle-unmasked.png');await page.screenshot({path:masked});
  const override=await page.addStyleTag({content:'#c03ReadingFrame{-webkit-mask-image:none!important;mask-image:none!important}'});await page.screenshot({path:unmasked});await override.evaluate(n=>n.remove());
  const pixel=JSON.parse(execFileSync('python3',['-c',
    "import sys,json;from PIL import Image;a=Image.open(sys.argv[1]).convert('RGB');b=Image.open(sys.argv[2]).convert('RGB');top=float(sys.argv[3]);bottom=float(sys.argv[4]);bg=(23,24,26);out={};\nfor name,y0,y1 in [('top',top,top+10),('inside',top+26,top+36),('bottom',bottom-10,bottom)]:\n box=(30,round(y0*3),1050,round(y1*3));energy=lambda im:sum(max(0,v-bg[i]) for p in im.crop(box).get_flattened_data() for i,v in enumerate(p));e=energy(b);out[name]={'reference':e,'masked':energy(a),'ratio':energy(a)/e if e else None}\nprint(json.dumps(out))",
    masked,unmasked,String(middle.viewport.top),String(middle.viewport.bottom)],{encoding:'utf8'}));
  for(const side of ['top','bottom']){assert(pixel[side].reference>500);assert(pixel[side].ratio<.5,JSON.stringify(pixel))}assert(pixel.inside.ratio>.98);
  await header.evaluate(n=>n.remove());
  records.push({case:'actual alpha pixels, header isolated',...pixel});checks.push('Actual C03 text/card pixels fade at both edges while the interior keeps its original brightness; header isolated for pixel comparison, no canvas-color cover');
  const cdp=await page.context().newCDPSession(page),touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:160,y}],modifiers:0});
  await touch('touchStart',510);const following=[];
  for(const y of [490,455,415,370,325,280]){await touch('touchMove',y);await page.waitForTimeout(35);following.push(await measure(page));}
  await touch('touchEnd');await page.waitForTimeout(80);following.push(await measure(page));
  assert(following.some(p=>p.composerShift>2&&p.composerShift<81));assert(following.some(p=>p.headerShift<-2));
  for(const p of following){assert(Math.abs(p.composer.top-p.viewport.bottom-4)<1.1);assert(Math.abs(p.header.bottom-p.viewport.top)<.2);}
  await page.waitForTimeout(850);const restored=await measure(page);assert(Math.abs(restored.composerShift)<.01&&Math.abs(restored.headerShift)<.01);
  assert(Math.abs(restored.viewport.top-after.viewport.top)<.2);records.push({case:'touch reading avoidance',following,restored});checks.push('Real touch scrolling and recovery share a continuous control/window posture without transient composer overlap');
  await page.evaluate(()=>activateC03ReadingAvoidance());await page.waitForTimeout(240);await end(page);await page.waitForTimeout(850);
  const returnedEnd=await measure(page);clearance(returnedEnd);assert(Math.abs(returnedEnd.top-returnedEnd.max)<=1);assert(Math.abs(returnedEnd.composerShift)<.01);
  records.push({case:'latest text after control recovery',...returnedEnd});checks.push('Text already at the end stays visible while reading controls return, without reactivating their avoidance from projected scrolling');
  await page.evaluate(()=>{c03ScrollViewport.scrollTop=(c03ScrollViewport.scrollHeight-c03ScrollViewport.clientHeight)*.45;syncC03ScrollThumb()});
  const detached=await measure(page);
  await page.locator('#chatRealInput').tap();
  for(const [index,value] of ['短','第一行\n第二行\n第三行\n第四行'].entries()){
    await page.evaluate(value=>{chatRealInput.value=value;chatRealInput.setSelectionRange(value.length,value.length);chatRealInput.dispatchEvent(new Event('input',{bubbles:true}))},value);
    await page.waitForTimeout(300);
    if(index===0){const retained=await measure(page);assert(Math.abs(retained.top-detached.top)<1);checks.push('Reading in the middle remains at the user position when composer height changes');}
    const p=await end(page);clearance(p);records.push({case:'composer text height',...p});
  }
  checks.push('One-line and four-line composer heights reserve their actual size rather than a fixed text spacer');
  await page.evaluate(()=>{setF01FunctionMode(0)});await page.waitForTimeout(380);const functionPage=await end(page);clearance(functionPage);assert(functionPage.composer.height>250);records.push({case:'function page',...functionPage});
  await page.evaluate(()=>{c03ScrollViewport.scrollTop=c03ScrollViewport.scrollHeight-c03ScrollViewport.clientHeight-300;syncC03ScrollThumb();scheduleC03BorderScroll(c03ScrollViewport.scrollHeight-c03ScrollViewport.clientHeight);setF01FunctionMode(null)});await page.waitForTimeout(380);checks.push('Expanded function card also leaves the final transcript text above its top edge');
  assert(await page.evaluate(()=>c03BorderScrollAnimId===null&&c03BorderScrollTarget===null));clearance(await measure(page));
  checks.push('Border scrolling settles after the reading window grows; a stale unreachable target cannot keep its RAF running');
  await page.locator('#chatRealInput').tap();const saved=await measure(page);await native(page,300);await page.waitForTimeout(350);const ime=await end(page);clearance(ime);
  assert(ime.composer.bottom<=500.5);assert.equal(ime.text,saved.text);assert.equal(ime.caret,saved.caret);records.push({case:'native IME simulation',...ime});
  await native(page,0);await page.evaluate(()=>chatRealInput.blur());await page.waitForTimeout(350);clearance(await end(page));checks.push('Native keyboard simulation keeps the composer and latest text visible and preserves input/caret on open and close');
  assert.deepEqual(errors,[]);assert(!warnings.some(w=>w.version===m.version&&w.phase==='reading'),JSON.stringify(warnings));checks.push('No operation script errors or ResizeObserver feedback warnings');
  fs.writeFileSync(path.join(root,`docs/c03-reading${m.version.split('.').at(-1)}-checks.json`),JSON.stringify({version:m.version,checks,records,errors,warnings,nativeBridge:'simulated',android:false},null,2)+'\n');
  console.log(JSON.stringify({checks:checks.length,baselineLastGlyph:before.lastGlyph.bottom,baselineComposerTop:before.composer.top,currentLastGlyph:after.lastGlyph.bottom,currentComposerTop:after.composer.top,pixel,warnings,output}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close()});
