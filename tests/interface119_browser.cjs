// UI119 fixed-height sliding surfaces, folder boundaries and built-in index preview; native110/IME simulated.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{PNG}=require('pngjs');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const out=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-interface119-');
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

const box=(p,s)=>p.locator(s).first().evaluate(n=>n.getBoundingClientRect().toJSON());
const surface=(p,type)=>p.evaluate(type=>{
 const n=document.querySelector(type==='a04'?'.a04-section-tabs':'.d02-range');
 const s=type==='a04'?getComputedStyle(n,'::before'):getComputedStyle(n.querySelector('.d02-range-thumb'));
 const m=new DOMMatrixReadOnly(s.transform==='none'?undefined:s.transform);
 return {x:m.m41,y:m.m42,top:parseFloat(s.top),height:parseFloat(s.height),width:parseFloat(s.width),shadow:s.boxShadow,duration:s.transitionDuration,
  labels:[...n.querySelectorAll('button')].map(b=>({...b.getBoundingClientRect().toJSON(),transform:getComputedStyle(b).transform}))};
},type);
async function sample(p,type,ms=380){return p.evaluate(async({type,ms})=>{
 const rows=[],n=document.querySelector(type==='a04'?'.a04-section-tabs':'.d02-range'),begin=performance.now();
 while(performance.now()-begin<ms){await new Promise(requestAnimationFrame);const s=type==='a04'?getComputedStyle(n,'::before'):getComputedStyle(n.querySelector('.d02-range-thumb'));const m=new DOMMatrixReadOnly(s.transform==='none'?undefined:s.transform);rows.push({t:performance.now()-begin,x:m.m41,y:m.m42,top:parseFloat(s.top),height:parseFloat(s.height),shadow:s.boxShadow})}
 return rows;
},{type,ms})}
const horizontal=rows=>{assert(rows.length>3);const a=rows[0];for(const b of rows){near(b.y,a.y,.001);near(b.top,a.top,.001);near(b.height,a.height,.001);assert.equal(b.shadow,a.shadow)}};
async function shot(p,name){await p.screenshot({path:path.join(out,name+'.png')})}

(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await open(root),old=await open(process.env.DSH_TEST_BASELINE);
 for(const c of [{width:360,height:800,top:28,bottom:24},{width:393,height:873,top:44,bottom:26},{width:320,height:640,top:28,bottom:24,left:4,right:4}]){
  for(const q of [p,old]){await q.setViewportSize({width:c.width,height:c.height});await ime(q,c);await q.evaluate(()=>{shiftPoolTrack(-1);setA04View('folders');A04_FOLDERS.forEach(f=>f.expanded=true);renderA04Sessions()});await wait(q)}
  const dividers=await p.locator('.a04-session-viewport').evaluateAll(nodes=>nodes.map(n=>({top:getComputedStyle(n,'::before').content,bottom:getComputedStyle(n,'::after').content,overflow:getComputedStyle(n).overflow})));
  assert(dividers.length===2&&dividers.every(n=>n.top==='none'&&n.bottom==='none'&&n.overflow==='clip'));
  const b=await box(p,'.a04-folder'),a=await box(old,'.a04-folder');near(b.width,a.width,.001);near(b.height,a.height,.001);near(b.y,a.y,.001);
  assert(await p.locator('.a04-folder-tail').first().isVisible());await p.locator('.a04-folder-tail').first().tap();await wait(p);assert(!await p.locator('.a04-folder').first().evaluate(n=>n.classList.contains('is-expanded')));await p.locator('.a04-folder-toggle').first().tap();await wait(p);await shot(p,'119-folders-'+c.width);await shot(old,'118-folders-'+c.width);
  const released=await surface(p,'a04'),label=p.locator('[data-a04-view="folders"]'),r=await label.boundingBox();await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();await wait(p,100);const held=await surface(p,'a04');
  assert.equal(held.shadow,released.shadow);held.labels.forEach((b,i)=>{near(b.y,released.labels[i].y,.001);near(b.height,released.labels[i].height,.001);assert.equal(b.transform,'none')});await p.mouse.up();
  await p.locator('[data-a04-view="library"]').tap();const forward=await sample(p,'a04');horizontal(forward);const end=forward.at(-1);near(end.x,released.width,.05);assert(forward.some(s=>s.x>1&&s.x<end.x-1));
  await p.locator('[data-a04-view="folders"]').tap();const back=await sample(p,'a04');horizontal(back);near(back.at(-1).x,0,.05);assert(back.some(s=>s.x>1&&s.x<end.x-1));
  // A rapid reversal must resume the current x, with no y/elevation change.
  await p.evaluate(()=>setA04View('library'));await wait(p,80);const mid=await surface(p,'a04');await p.evaluate(()=>setA04View('folders'));const caught=await surface(p,'a04');near(mid.x,caught.x,2);await wait(p);near((await surface(p,'a04')).x,0,.05);
  records.push({screen:c,dividers,folder:b,a04Forward:forward,a04Back:back});
  await p.evaluate(()=>{shiftPoolTrack(1);wbD02Focus('token')});await wait(p);await p.evaluate(()=>wbD02SetRange(document.getElementById('d02-usage'),'day'));await wait(p);
  const dates=await surface(p,'date'),d=await p.locator('.d02-range button').first().boundingBox();await p.mouse.move(d.x+d.width/2,d.y+d.height/2);await p.mouse.down();await wait(p,80);const pressed=await surface(p,'date');assert.equal(pressed.shadow,dates.shadow);near(pressed.y,dates.y,.001);near(pressed.height,dates.height,.001);
  const drags=[];for(let i=1;i<=12;i++){await p.mouse.move(d.x+d.width/2+dates.width*2*i/12,d.y+d.height/2);drags.push(await surface(p,'date'))}horizontal(drags);assert(drags.at(-1).x>dates.width*1.8);await p.mouse.up();await wait(p);assert.equal(await p.evaluate(()=>wbUsageRange),'month');
  await p.locator('.d02-range button').first().tap();const returned=await sample(p,'date');horizontal(returned);near(returned.at(-1).x,0,.05);assert(returned.some(s=>s.x>1&&s.x<dates.width*2-1));
  await p.locator('.d02-calls-tab').tap();const calls=await sample(p,'date');horizontal(calls);near(calls.at(-1).x,dates.width*3,.1);await shot(p,'119-dates-'+c.width);
  records.push({screen:c,dateDrag:drags,dateBack:returned,dateCalls:calls});
 }
 pass('Three widths: folder internal separator paint is absent; clipping, row dimensions, header/tail collapse and original card shadows remain');
 pass('A04 click/press/release, both horizontal slides and rapid reversals hold a constant y/height/elevation while x follows the original320ms curve');
 pass('Date pointer drag, release, click and calls-tab slides hold a constant y/height/elevation and retain intermediate x positions');

 await p.setViewportSize({width:393,height:873});await ime(p,{top:30,bottom:24});await p.evaluate(()=>wbD02Focus('plugins'));await wait(p);
 await old.evaluate(()=>{shiftPoolTrack(1);wbD02Focus('plugins')});await wait(old);
 const index=p.locator('.d02-plugin-item:has(#d02-plugin-detail-market-demo-project-index)'),oldIndex=old.locator('.d02-plugin-item:has(#d02-plugin-detail-market-demo-project-index)');
 assert(await oldIndex.locator('.d02-plugin-quick').isDisabled());assert(!await index.locator('.d02-plugin-quick').isDisabled());assert.equal(await index.locator('.d02-install-label').textContent(),'安装');
 const catalog=await p.evaluate(()=>wbD02PluginItems('market').map(x=>x.pluginId));assert.equal(catalog.length,13);assert.equal(new Set(catalog).size,13);assert.equal(catalog.filter(x=>x==='demo-project-index').length,1);
 await p.evaluate(()=>{window.qaRuntimeCalls=0;wbServices.installPlugin=()=>{qaRuntimeCalls++;throw Error('preview must not call runtime')};window.qaBusinessInstallState=JSON.stringify({installations:wbState.installations,bindings:wbState.bindings})});await shot(p,'119-index-enabled');
 await index.locator('.d02-plugin-quick').tap();assert.equal(await p.evaluate(()=>wbD02UI.installJobs.size),1);await p.waitForFunction(()=>wbD02UI.installJobs.size===0);assert.equal(await p.evaluate(()=>Object.keys(wbD02UI.previewPlugins).length),1);
 assert.equal(await index.locator('.d02-install-label').textContent(),'已安装');assert(await index.locator('.d02-plugin-quick').isDisabled());assert.equal(await p.evaluate(()=>qaRuntimeCalls),0);
 pass('The existing index identity is installable in the page-only preview lifecycle;13 unique catalog rows, actual progress and no runtime installation');
 await p.locator('#d02-plugins .d02-plugin-tabs button').nth(1).tap();await wait(p);const installed=p.locator('.d02-plugin-item:has(#d02-plugin-detail-installed-preview-demo-project-index)');await installed.locator('.d02-plugin-name').tap();await wait(p);
 await installed.getByRole('button',{name:'配置',exact:true}).tap();await installed.locator('.d02-plugin-quick').tap();assert.equal(await p.evaluate(()=>Object.values(wbD02UI.previewPlugins)[0].enabled),true);assert.equal(await installed.locator('.d02-install-label').textContent(),'停用');assert(!await installed.getByRole('button',{name:'运行',exact:true}).isVisible());await shot(p,'119-index-configured');
 await installed.getByRole('button',{name:'卸载',exact:true}).tap();await installed.getByRole('button',{name:'确认卸载',exact:true}).tap();assert.equal(await p.evaluate(()=>Object.keys(wbD02UI.previewPlugins).length),0);
 await p.locator('#d02-plugins .d02-plugin-tabs button').first().tap();await wait(p);assert(!await index.locator('.d02-plugin-quick').isDisabled());
 pass('Index preview configuration, enable/disable wording and confirm-uninstall reuse existing controls; actual execution remains unavailable');
 await p.locator('.d02-batch-toggle').tap();await index.locator('.d02-plugin-quick').tap();await p.locator('.d02-batch-install').tap();await p.waitForFunction(()=>wbD02UI.installJobs.size===0);assert.equal(await p.evaluate(()=>Object.keys(wbD02UI.previewPlugins).length),1);assert.equal(await p.evaluate(()=>qaRuntimeCalls),0);
 assert.equal(await p.evaluate(()=>JSON.stringify({installations:wbState.installations,bindings:wbState.bindings})),await p.evaluate(()=>qaBusinessInstallState));assert.equal(await p.evaluate(()=>localStorage.length),0);
 await p.reload();await wait(p,700);assert.equal(await p.evaluate(()=>Object.keys(wbD02UI.previewPlugins).length),0);await p.evaluate(()=>{shiftPoolTrack(1);wbD02Focus('plugins')});await wait(p);await index.locator('.d02-plugin-quick').tap();await p.evaluate(()=>wbD02Focus('service'));await p.waitForFunction(()=>wbD02UI.installJobs.size===0);assert.equal(await p.evaluate(()=>Object.keys(wbD02UI.previewPlugins).length),0);
 pass('Index batch preview works, business installation/binding data remain untouched, page reload clears previews and leaving the panel cancels unfinished work');
 await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>{shiftPoolTrack(-1);setA04View('library')});assert.equal((await surface(p,'a04')).duration,'0s');await p.evaluate(()=>{shiftPoolTrack(1);wbD02Focus('token')});await wait(p);assert.equal((await surface(p,'date')).duration,'0s');
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);pass('Reduced motion stays immediate; zero script errors and zero Termux API requests in all exercised states');
 await old.close();fs.writeFileSync(path.join(root,'docs/interface119-browser.json'),JSON.stringify({version:manifest.version,passed:true,frontendSha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,manifest.frontend))).digest('hex'),checks,records,errors,requests,browser:await browser.version(),android:false,nativeBridge:'simulated110'},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>browser?.close());
