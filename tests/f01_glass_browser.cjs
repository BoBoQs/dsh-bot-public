// Production F01, real compositor pixels; native keyboard packets are simulated.
const {chromium}=require('playwright');
const {PNG}=require('pngjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-f01-glass-');fs.mkdirSync(output,{recursive:true});
const checks=[],errors=[],records=[];let browser,state;
const delta=(a,b)=>{a=PNG.sync.read(a);b=PNG.sync.read(b);assert.equal(a.width,b.width);assert.equal(a.height,b.height);
 let sum=0,changed=0,n=0;for(let y=4;y<a.height-4;y++)for(let x=4;x<a.width-4;x++){
  const j=(y*a.width+x)*4,d=Math.abs(a.data[j]-b.data[j])+Math.abs(a.data[j+1]-b.data[j+1])+Math.abs(a.data[j+2]-b.data[j+2]);sum+=d;changed+=d>12;n++;
 }return {mean:sum/n/3,changedFraction:changed/n};};
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  window.__f01EncodeCount=0;const encode=HTMLCanvasElement.prototype.toDataURL;
  HTMLCanvasElement.prototype.toDataURL=function(...args){window.__f01EncodeCount++;return encode.apply(this,args);};
  window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.97',windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true,frontendInApk:true,appUpdate:true,uiUpdateProtocol:1}),openUiUpdate(){},openAppUpdate(){},openRefreshRateCheck(){}};
 });
 await page.route('http://127.0.0.1:8765/**',route=>{
  const p=new URL(route.request().url()).pathname;
  return p==='/'?route.fulfill({body:fs.readFileSync(path.join(root,manifest.frontend)),contentType:'text/html'}):p==='/qa-font.otf'&&process.env.DSH_TEST_FONT?
   route.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}):route.fulfill({status:503,body:'{}',contentType:'application/json'});
 });
 await page.goto('http://127.0.0.1:8765/');
 if(process.env.DSH_TEST_FONT){await page.addStyleTag({content:'@font-face{font-family:F01QA;src:url(/qa-font.otf)}body,button,input,textarea,svg text{font-family:F01QA,sans-serif!important}'});await page.evaluate(()=>document.fonts.ready);}
 await page.evaluate(()=>jumpToStep(3));
 await page.waitForFunction(()=>window.DSHF01Glass?.inspect().active&&!DSHF01Glass.inspect().warming,{},{timeout:20000});
 const snapshot=()=>page.evaluate(()=>({glass:DSHF01Glass.inspect(),encodes:window.__f01EncodeCount,
  rect:document.getElementById('comp-F01').getBoundingClientRect().toJSON(),
  foregroundFilter:getComputedStyle(chatRealInput).filter,foregroundBackdrop:getComputedStyle(chatRealInput).backdropFilter,
  text:chatRealInput.value,caret:chatRealInput.selectionStart}));
 const text=async value=>{await page.evaluate(v=>{setF01FunctionMode(null);chatRealInput.value=v;chatRealInput.setSelectionRange(v.length,v.length);chatRealInput.dispatchEvent(new Event('input',{bubbles:true}));},value);await page.waitForTimeout(350);};
 for(let lines=1;lines<=4;lines++){
  await text(Array.from({length:lines},(_,i)=>'line '+(i+1)).join('\n'));
  const pose=await snapshot();records.push(pose);
  assert(Math.abs(pose.rect.height-(67+22*lines))<1);
  assert.equal(pose.glass.active.height,67+22*lines);assert.equal(pose.glass.active.radius,25);
  assert.equal(pose.foregroundFilter,'none');assert.equal(pose.foregroundBackdrop,'none');
 }
 checks.push('One to four input lines retain the original fixed 22px height steps and 25px corners; text is not filtered');
 await text('input remains editable');
 await page.evaluate(()=>{
  const plate=document.createElement('div');plate.id='f01-qa-underlay';
  plate.style.cssText='position:absolute;inset:0;z-index:90;pointer-events:none;background:repeating-linear-gradient(90deg,#faecdf 0 12px,#21394c 12px 15px,#78c8a4 15px 27px,#21394c 27px 30px)';
  document.getElementById('comp-C02').appendChild(plate);
 });
 await page.waitForTimeout(150);const before=await snapshot();
 // Isolate the actual primary refraction, so lighting cannot pass as bending.
 await page.evaluate(()=>{const f=document.getElementById(DSHF01Glass.inspect().active.id);const n=document.createElementNS('http://www.w3.org/2000/svg','feComposite');n.setAttribute('in','refracted');n.setAttribute('operator','arithmetic');n.setAttribute('k2','1');n.id='f01-qa-transmission';f.append(n);});
 const bent=await page.locator('#comp-F01').screenshot();
 await page.evaluate(()=>document.getElementById(DSHF01Glass.inspect().active.id).querySelector('feDisplacementMap').setAttribute('scale','0'));
 const unbent=await page.locator('#comp-F01').screenshot();
 const opticalDelta=delta(bent,unbent);assert(opticalDelta.mean>3&&opticalDelta.changedFraction>.08,JSON.stringify(opticalDelta));
 await page.evaluate(()=>{document.getElementById(DSHF01Glass.inspect().active.id).querySelector('feDisplacementMap').setAttribute('scale','.5');document.getElementById('f01-qa-transmission').remove();});
 checks.push('Real compositor pixels bend the live stripe background; lighting is bypassed for the negative control');
 records.push({opticalDelta});
 await page.screenshot({path:path.join(output,'live-grid.png')});
 const live1=await page.locator('#comp-F01').screenshot();
 await page.evaluate(()=>document.getElementById('f01-qa-underlay').style.background='repeating-linear-gradient(90deg,#e8c2ef 0 12px,#274752 12px 15px,#416bbe 15px 27px,#274752 27px 30px)');
 const live2=await page.locator('#comp-F01').screenshot(),liveDelta=delta(live1,live2);assert(liveDelta.mean>15,JSON.stringify(liveDelta));
 const after=await snapshot();assert.equal(after.glass.builds,before.glass.builds);assert.equal(after.encodes,before.encodes);
 checks.push('Backdrop changes render immediately without rebuilding a shape map or encoding any background image');records.push({liveDelta});
 await page.evaluate(()=>{const s=document.createElement('style');s.textContent='@keyframes f01-qa-moving{from{translate:0 0}to{translate:37px 0}}';document.head.appendChild(s);const p=document.getElementById('f01-qa-underlay');p.style.animation='f01-qa-moving 600ms linear infinite alternate';p.style.willChange='transform';});
 const animated1=await page.locator('#comp-F01').screenshot();await page.waitForTimeout(180);
 const animated2=await page.locator('#comp-F01').screenshot(),animationDelta=delta(animated1,animated2);
 assert(animationDelta.mean>4,JSON.stringify(animationDelta));assert.equal((await snapshot()).encodes,after.encodes);
 checks.push('Compositor-only background motion remains live without JavaScript captures');records.push({animationDelta});
 await page.evaluate(()=>document.getElementById('f01-qa-underlay').remove());
 await text('attachment caption');
 await page.evaluate(()=>{const n=document.createElement('div');n.id='f01-qa-attachment';n.style.height='28px';n.textContent='sample.txt';document.getElementById('f01AttachmentDraft').append(n);requestF01ComposerLayout();});
 await page.waitForTimeout(350);state=await snapshot();assert.equal(state.glass.state,'attachment');assert(state.glass.active.height>=120);
 await page.evaluate(()=>{document.getElementById('f01-qa-attachment').remove();requestF01ComposerLayout();});
 checks.push('An attachment row uses the original draft-height budget and its own terminal surface state');
 await page.evaluate(()=>{requestF01Focus();chatRealInput.value='/';chatRealInput.setSelectionRange(1,1);chatRealInput.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.waitForTimeout(400);state=await snapshot();assert.equal(state.glass.state,'suggestions');assert(state.rect.height>=155);records.push(state);
 checks.push('Command candidates remain in the original composer surface with their own cached terminal shape');
 let toolId;
 for(const panel of [0,1,2]){
  await page.evaluate(i=>setF01FunctionMode(i),panel);await page.waitForTimeout(350);state=await snapshot();
  assert.equal(state.glass.state,'tools');assert.equal(state.glass.active.height,Math.round(state.rect.height));
  if(toolId)assert.equal(state.glass.active.id,toolId);toolId=state.glass.active.id;records.push(state);
 }
 checks.push('Attachment, settings and workspace function pages share one fixed geometry; page switching does not create shapes');
 await page.screenshot({path:path.join(output,'function-surface.png')});
 await text('keep this text');
 await page.waitForFunction(()=>!DSHF01Glass.inspect().warming);
 const ime=await page.evaluate(async()=>{
  const before=DSHF01Glass.inspect(),poses=[];let sequence=500;
  for(const k of [0,80,160,240,320,240,160,80,0]){
   window.__DSH_NATIVE_IME__.update({protocol:1,sequence:++sequence,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,
    safeTopPx:78,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,imeBottomPx:k*1080/innerWidth,overlapPx:k*1080/innerWidth,visible:k>0,animating:k>0,nativeTimeMs:performance.now()});
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   poses.push({id:DSHF01Glass.inspect().active.id,text:chatRealInput.value,caret:chatRealInput.selectionStart});
  }return {before,after:DSHF01Glass.inspect(),poses};
 });
 assert(ime.poses.every(x=>x.id===ime.before.active.id&&x.text==='keep this text'&&x.caret===14));assert.equal(ime.before.builds,ime.after.builds);
 checks.push('Native keyboard translation keeps the same optical shape, text and caret through an open/close cycle');records.push({ime});
 await page.evaluate(()=>{for(let i=0;i<8;i++)setF01FunctionMode(i%2?null:1);});await page.waitForTimeout(500);
 assert.equal((await snapshot()).glass.state,'compact');checks.push('Rapid function open/close resolves to the original compact state without a second UI owner');
 for(const width of [360,393]){await page.setViewportSize({width,height:873});await page.waitForTimeout(400);state=await snapshot();assert(Math.abs(state.glass.active.width-state.rect.width)<1);assert(state.glass.decodedBytes<=10*1024*1024);}
 checks.push('Width changes use a bounded geometry cache and preserve the host-controlled dimensions');
 const fallback=await browser.newPage({viewport:{width:393,height:873}});
 fallback.on('pageerror',e=>errors.push(e.message));
 await fallback.addInitScript(()=>{const supports=CSS.supports.bind(CSS);CSS.supports=(...a)=>a[0]==='backdrop-filter'&&String(a[1]).includes('url(')?false:supports(...a);});
 await fallback.route('http://127.0.0.1:8765/**',r=>r.fulfill({body:new URL(r.request().url()).pathname==='/'?fs.readFileSync(path.join(root,manifest.frontend)):'{}',contentType:new URL(r.request().url()).pathname==='/'?'text/html':'application/json'}));
 await fallback.goto('http://127.0.0.1:8765/');await fallback.evaluate(()=>jumpToStep(3));await fallback.waitForTimeout(350);
 const fallbackResult=await fallback.evaluate(()=>({glass:DSHF01Glass.inspect(),background:getComputedStyle(document.getElementById('comp-F01')).backgroundColor,filters:document.querySelectorAll('[data-f01-optics]').length}));
 assert.equal(fallbackResult.glass.backend,'original-surface');assert.equal(fallbackResult.background,'rgb(255, 255, 255)');assert.equal(fallbackResult.filters,0);
 records.push({fallback:fallbackResult});await fallback.close();
 checks.push('An unsupported filter engine keeps the original readable input surface without partial optical layers');
 assert.deepEqual(errors,[]);checks.push('No page script errors');
 const report={version:manifest.version,passed:true,checks,records,final:await snapshot(),errors,browserVersion:await browser.version(),nativeBridge:'simulated',androidDevice:false,
  limitations:'Real Chromium compositor pixels and synthetic native packets; no target-phone GPU cost, latency or FPS acceptance.'};
 fs.writeFileSync(process.env.DSH_TEST_REPORT||path.join(root,`docs/f01-glass${manifest.version.split('.').at(-1)}-checks.json`),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({passed:true,checks:checks.length,opticalDelta,liveDelta,maxGeometryBuildMs:report.final.glass.maxBuildMs}));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();});
