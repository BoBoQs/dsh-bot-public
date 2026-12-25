// Current-source layout with simulated APK72 native geometry. No Android claims.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-pool-spacing-');fs.mkdirSync(output,{recursive:true});
let browser;const checks=[],errors=[],warnings=[];
async function measure(dir){
  const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),html=fs.readFileSync(path.join(dir,m.frontend),'utf8');
  const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:3,isMobile:true,hasTouch:true});
  page.on('pageerror',e=>(e.message==='ResizeObserver loop completed with undelivered notifications.'?warnings:errors).push({version:m.version,message:e.message}));
  await page.addInitScript(()=>{window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.72',frontendInApk:true,appUpdate:true,uiUpdateProtocol:1,windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true})};});
  await page.route('http://127.0.0.1:8765/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({body:html,contentType:'text/html'}):r.fulfill({status:503,body:'{}',contentType:'application/json'}));
  await page.goto('http://127.0.0.1:8765/');
  const native=visible=>page.evaluate(visible=>window.__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:visible?900:0,overlapPx:visible?900:0,safeTopPx:84,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,visible,animating:false,nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:0,animationFraction:0}),visible);
  await native(false);
  if(process.env.DSH_TEST_FONT){await page.route('**/__qa_font.otf',r=>r.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}));await page.addStyleTag({content:'@font-face{font-family:DSHQA;src:url(/__qa_font.otf)}body,button,input,textarea,svg text,#comp-AA01 span,#titleBarText{font-family:DSHQA,sans-serif!important}'});await page.evaluate(()=>document.fonts.ready);}
  await page.evaluate(()=>{jumpToStep(3);appendC03Message(getActiveConversationKey(),{side:'left',text:'间距核对'});});await page.waitForTimeout(650);
  const rect=selector=>page.locator(selector).evaluate(n=>n.getBoundingClientRect().toJSON());
  const result={version:m.version,topbar:await rect('#comp-AA01'),pools:{}};
  await page.addStyleTag({content:'.code-tag{visibility:hidden!important}'});
  for(const [key,slot,top,bottom] of [['A04',-1,'.a04-section','.a04-section'],['C02',0,'.c03-message','#comp-F01'],['D02',1,'#d02-usage','#d02-tools']]){
    await page.evaluate(slot=>{shiftPoolTrack(slot);if(slot===-1)setA04View('folders');if(slot===0)c03ScrollViewport.scrollTop=0;},slot);await page.waitForTimeout(550);
    const first=await rect(top),last=await rect(bottom);result.pools[key]={first,last,topGap:first.top-result.topbar.bottom,bottomGap:776-last.bottom};
    await page.screenshot({path:path.join(output,m.version+'-'+key+'.png')});
  }
  await page.evaluate(()=>shiftPoolTrack(0));await page.waitForTimeout(450);await page.locator('#chatRealInput').tap();await native(true);await page.waitForTimeout(350);
  result.ime={input:await rect('#chatRealInput'),composer:await rect('#comp-F01')};
  await native(false);await page.evaluate(()=>{chatRealInput.blur();});await page.waitForTimeout(400);
  result.restored=await rect('#comp-F01');
  await page.close();return result;
}
(async()=>{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
  const current=await measure(root),baseline=process.env.DSH_TEST_BASELINE?await measure(path.resolve(process.env.DSH_TEST_BASELINE)):null;
  console.log(JSON.stringify({pools:current.pools,ime:current.ime}));
  for(const p of Object.values(current.pools)){assert(Math.abs(p.first.top-86)<.2);assert(Math.abs(p.last.bottom-766)<.2);}
  checks.push('Three functional pools share top y86 and bottom y766 with the same native safe area');
  if(baseline){assert.deepEqual(current.topbar,baseline.topbar);assert.deepEqual(current.pools.C02.last,baseline.pools.C02.last);checks.push(`Topbar and resting composer anchors retain frozen ${baseline.version} positions`);}
  assert(current.ime.input.top>=28&&current.ime.input.bottom<=500.5&&current.ime.composer.bottom<=500.5);
  assert(Math.abs(current.restored.bottom-766)<.2);checks.push('Native IME simulation exposes the input and restores its original bottom anchor');
  assert.deepEqual(errors,[]);checks.push('No page script errors');
  const report={version:manifest.version,checks,current,baseline,errors,warnings,nativeBridge:'simulated',android:false};
  fs.writeFileSync(path.join(root,`docs/pool-spacing${manifest.version.split('.').at(-1)}-checks.json`),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({checks:checks.length,warnings,output}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close()});
