// Full production page; native97 bridge and system keyboard packets simulated.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-order101-');fs.mkdirSync(output,{recursive:true});
const checks=[],records=[],errors=[];let browser;
const pass=s=>{checks.push(s);console.log('PASS',s);};
async function open(dir){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),p=await browser.newPage({viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 p.on('pageerror',e=>errors.push({version:m.version,message:e.message}));
 await p.addInitScript(()=>{window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.97',frontendInApk:true,windowPolicy:'overlay',systemBarInsets:'page',systemBars:'persistent',edgeToEdge:true,uiUpdateProtocol:1}),openUiUpdate(){},openAppUpdate(){}};});
 await p.route('http://127.0.0.1:8765/**',r=>{const name=new URL(r.request().url()).pathname;return name==='/'?r.fulfill({body:fs.readFileSync(path.join(dir,m.frontend)),contentType:'text/html'}):name==='/qa-font.otf'&&process.env.DSH_TEST_FONT?r.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}):r.fulfill({status:503,body:'{}',contentType:'application/json'});});
 await p.goto('http://127.0.0.1:8765/');
 if(process.env.DSH_TEST_FONT){await p.addStyleTag({content:'@font-face{font-family:OQA;src:url(/qa-font.otf)}body,button,input,textarea,svg text{font-family:OQA,sans-serif!important}'});await p.evaluate(()=>document.fonts.ready);}
 assert(await p.evaluate(()=>__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:0,overlapPx:0,safeTopPx:120,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,visible:false,animating:false,nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:0,animationFraction:1})));
 await p.evaluate(()=>{jumpToStep(3);shiftPoolTrack(POOL_SLOTS.RIGHT);wbD02UI.previewUsage=true;renderD02Page();wbD02Focus('service');});
 await p.waitForTimeout(650);return p;
}
const pose=p=>p.evaluate(()=>{
 const r=id=>document.getElementById(id).getBoundingClientRect().toJSON(),root=document.getElementById('d02Workbench');
 return {root:r('d02Workbench'),tools:r('d02-tools'),token:r('d02-usage'),order:[...root.children].map(n=>n.id),focus:wbD02UI.focus,
  gap:parseFloat(getComputedStyle(root).rowGap),lift:parseFloat(getComputedStyle(root).getPropertyValue('--d02-tools-lift')),window:parseFloat(getComputedStyle(root).getPropertyValue('--d02-tools-window-height')),
  keyboard:wbD02UI.keyboard,lifted:root.classList.contains('is-input-lifted'),data:JSON.stringify(wbState.usage)};
});
async function settle(p){await p.waitForFunction(()=>{const root=document.getElementById('d02Workbench'),tools=document.getElementById('d02-tools'),token=document.getElementById('d02-usage');return Math.abs(tools.getBoundingClientRect().height-parseFloat(root.style.getPropertyValue('--d02-tools-window-height')))<.1&&Math.abs(token.getBoundingClientRect().height-parseFloat(root.style.getPropertyValue('--d02-token-height')))<.1;},{},{timeout:5000});}
async function ime(p,overlap){assert(await p.evaluate(overlap=>__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:overlap,overlapPx:overlap,safeTopPx:120,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,visible:overlap>0,animating:false,nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:0,animationFraction:1}),overlap));await p.waitForTimeout(300);}
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 assert(process.env.DSH_TEST_BASELINE,'Provide frozen100');
 const old=await open(path.resolve(process.env.DSH_TEST_BASELINE)),p=await open(root);
 await old.screenshot({path:path.join(output,'before100.png')});await p.screenshot({path:path.join(output,'after101.png')});
 const comparisons=[];
 for(const viewport of [{width:393,height:873},{width:360,height:760},{width:320,height:640}]){
  for(const page of [old,p])await page.setViewportSize(viewport);
  for(const focus of ['token','service','plugins']){
   for(const page of [old,p]){await page.evaluate(focus=>wbD02Focus(focus),focus);await settle(page);}
   const before=await pose(old),after=await pose(p);assert.deepEqual(after.order,['d02-tools','d02-usage']);
   assert(Math.abs(after.tools.y-after.root.y)<.2);assert(Math.abs(after.token.bottom-after.root.bottom)<.3);
   assert(Math.abs(after.token.y-after.tools.bottom-after.gap)<.3,JSON.stringify(after));
   for(const key of ['tools','token'])for(const field of ['width','height'])assert(Math.abs(before[key][field]-after[key][field])<.2,JSON.stringify({viewport,focus,key,field,before,after}));
   assert.equal(after.data,before.data);comparisons.push({viewport,focus,before,after});
  }
 }records.push({comparisons});await old.close();
 pass('Three viewports × three focus states swap the real cards while preserving heights, widths, gap and usage data');
 await p.setViewportSize({width:393,height:873});await p.evaluate(()=>{wbD02Focus('token');window.__order101Nodes=[...document.getElementById('d02Workbench').children];});await p.waitForTimeout(450);
 for(const focus of ['service','token','plugins','token']){
  const frames=await p.evaluate(async focus=>{const out=[],start=performance.now();wbD02Focus(focus);while(performance.now()-start<440){await new Promise(requestAnimationFrame);const a=document.getElementById('d02-tools').getBoundingClientRect(),b=document.getElementById('d02-usage').getBoundingClientRect();out.push({t:performance.now()-start,top:a.top,bottom:a.bottom,tokenTop:b.top,tokenBottom:b.bottom});}return out;},focus);
  assert(frames.length>2);assert(frames.every(f=>f.tokenTop>=f.bottom-1),JSON.stringify({focus,frames}));records.push({focus,frames});
 }
 assert(await p.evaluate(()=>window.__order101Nodes.every((n,i)=>n===document.getElementById('d02Workbench').children[i])));
 pass('Expand/collapse transitions keep the original nodes and never overlap the upper tools card with the lower Token card');
 await p.locator('#d02-tool-tab-service').tap();await p.waitForTimeout(450);await p.locator('.d02-service-primary').tap();await p.waitForTimeout(300);
 await p.evaluate(()=>{const v=document.getElementById('d02-service')._d02ServiceView;v.editor._d02Fields.base.value='https://example.invalid/order';v.editor._d02Fields.models.value='order-test';v.editor._d02Fields.models.focus();});
 const editor=await pose(p);await ime(p,1450);const keyboard=await pose(p);
 assert(keyboard.keyboard&&keyboard.lifted,JSON.stringify({editor,keyboard}));assert.equal(keyboard.lift,0);assert(Math.abs(keyboard.tools.y-keyboard.root.y)<.3);
 assert(Math.abs(editor.token.height-keyboard.token.height)<.2);assert(Math.abs(editor.root.height-keyboard.root.height)<.2);
 assert(keyboard.tools.bottom<=873-1450*393/1080+.5,JSON.stringify(keyboard));
 await ime(p,0);const restored=await pose(p);assert(!restored.keyboard&&!restored.lifted);assert.equal(restored.lift,0);
 assert.equal(await p.evaluate(()=>document.getElementById('d02-profile-editor')._d02Fields.models.value),'order-test');records.push({editor,keyboard,restored});
 pass('API editor stays at the new upper edge; simulated IME clips its window without an obsolete upward shift, losing values or resizing Token');
 await p.evaluate(()=>wbD02CloseEditor(false));await p.locator('#d02-tool-tab-plugins').tap();await p.waitForTimeout(450);await p.locator('.d02-search-submit').tap();await p.locator('.d02-search').fill('Skill');await ime(p,1450);
 const search=await p.evaluate(()=>{const c=document.getElementById('d02-plugins'),v=c._d02PluginView,r=v.search.getBoundingClientRect(),t=document.getElementById('d02-tools').getBoundingClientRect();return {value:v.search.value,focused:document.activeElement===v.search,inert:c.inert,listInert:v.list.inert,search:r.toJSON(),tools:t.toJSON(),lift:parseFloat(getComputedStyle(document.getElementById('d02Workbench')).getPropertyValue('--d02-tools-lift'))};});
 assert(search.focused&&!search.inert&&!search.listInert);assert.equal(search.value,'Skill');assert.equal(search.lift,0);assert(search.search.top>=search.tools.top&&search.search.bottom<=search.tools.bottom);records.push({search});await ime(p,0);await p.locator('.d02-search').blur();
 pass('Upper tools tabs and real search input remain usable through keyboard opening and closing');
 await p.locator('.d02-number').tap();await p.waitForTimeout(500);await p.locator('.d02-range button').nth(0).tap();await p.waitForTimeout(450);
 const chart=await p.evaluate(()=>{const c=document.getElementById('d02-usage'),v=c._d02UsageView;return {range:wbUsageRange,bars:v.groups.length,axis:v.axis.map(n=>n.textContent),labels:v.labels.map(n=>n.textContent),inert:v.chartPage.inert};});assert.equal(chart.range,'day');assert.equal(chart.bars,24);assert.equal(new Set(chart.axis).size,6);assert.equal(new Set(chart.labels).size,3);assert(!chart.inert);
 await p.locator('.d02-calls-tab').tap();await p.waitForTimeout(450);await p.locator('.d02-call-summary').first().tap();await p.waitForTimeout(180);
 const call=await p.evaluate(()=>{const v=document.getElementById('d02-usage')._d02UsageView;return {selected:wbD02UI.selectedCall,rows:v.callRows.size,detailsInert:v.details.inert,usage:JSON.stringify(wbState.usage)};});assert(call.selected&&call.rows>0&&!call.detailsInert);assert.equal(call.usage,'{}');records.push({chart,call});
 pass('Lower Token card still expands, changes dates and opens per-call details with unique ticks and unchanged real usage');
 assert.deepEqual(errors,[]);pass('No page script errors');
 fs.writeFileSync(path.join(root,'docs/d02-order101-checks.json'),JSON.stringify({version:manifest.version,passed:true,checks,records,errors,browser:await browser.version(),nativeBridge:'simulated',android:false},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();});
