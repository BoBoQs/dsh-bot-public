// A04 user flows with the actual temporary-directory HTTP bridge.
// 1080x2400 raster / 360x800 CSS, simulated native insets; no Android claims.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net');
const {spawn}=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-a04-card-');
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'dsh-a04-card-state-'));
fs.mkdirSync(output,{recursive:true});
let server,browser,phase='setup';const checks=[],errors=[],warnings=[],records={};
const pass=name=>{checks.push(name);console.log('PASS',name)};
async function freePort(){const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));return port;}
(async()=>{
  const port=await freePort(),origin=`http://127.0.0.1:${port}`;
  server=spawn('python3',[path.join(root,manifest.service),'--port',String(port),'--state-dir',temporary,'--manifest',path.join(root,'manifest.json')]);
  await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('HTTP startup timeout: '+log)),6000);server.stdout.on('data',b=>{log+=b;if(log.includes('本机服务已启动')){clearTimeout(timer);resolve();}});server.stderr.on('data',b=>log+=b);server.on('exit',code=>{clearTimeout(timer);reject(Error(`server exited ${code}: ${log}`));});});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:3,isMobile:true,hasTouch:true});
  page.on('pageerror',e=>(e.message==='ResizeObserver loop completed with undelivered notifications.'?warnings:errors).push({phase,message:e.message}));
  await page.addInitScript(()=>{window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.72',frontendInApk:true,appUpdate:true,uiUpdateProtocol:1,windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true})};});
  await page.goto(origin);await page.waitForFunction(()=>wbBridgeReady);
  await page.evaluate(()=>window.__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:0,overlapPx:0,safeTopPx:84,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,visible:false,animating:false,nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:0,animationFraction:0}));
  if(process.env.DSH_TEST_FONT){await page.route('**/__qa_font.otf',r=>r.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}));await page.addStyleTag({content:'@font-face{font-family:DSHQA;src:url(/__qa_font.otf)}body,button,input,textarea,svg text{font-family:DSHQA,sans-serif!important}'});await page.evaluate(()=>document.fonts.ready);}
  await page.evaluate(()=>{jumpToStep(3);shiftPoolTrack(POOL_SLOTS.LEFT);setA04View('folders');});await page.waitForTimeout(700);
  const centered=()=>page.waitForFunction(()=>{const r=document.querySelector('.a04-section').getBoundingClientRect();return Math.abs(r.left+r.width/2-innerWidth/2)<.01},{},{timeout:8000});await centered();
  const geometry=()=>page.evaluate(()=>{
    const card=document.querySelector('.a04-section'),rect=card.getBoundingClientRect();
    const controls=[...card.querySelectorAll('.a04-section-tab,#a04NewSession,#a04NewWorkspace,#a04SearchToggle')].filter(n=>n.getClientRects().length&&!n.inert).map(n=>({label:n.textContent.trim(),rect:n.getBoundingClientRect().toJSON(),textWidth:n.scrollWidth,clientWidth:n.clientWidth}));
    return {card:rect.toJSON(),controls,folderScroll:document.getElementById('a04FolderScroll').getBoundingClientRect().toJSON(),body:getComputedStyle(card).backgroundImage,view:document.getElementById('a04LibraryPanel').hidden?'folders':'library'};
  });
  records.folders=await geometry();
  for(const c of records.folders.controls){assert(c.rect.left>=records.folders.card.left&&c.rect.right<=records.folders.card.right);assert(c.rect.top>=records.folders.card.top&&c.rect.bottom<=records.folders.card.bottom);assert(c.textWidth<=c.clientWidth+1,`${c.label} overflows`);}
  assert(records.folders.card.top>=28&&records.folders.card.bottom<=776&&records.folders.folderScroll.height>300);
  await page.screenshot({path:path.join(output,'78-folders.png')});pass('Single card contains every entry without label overflow; controls retain native safe positions');
  phase='folder-touch';const first=page.locator('.a04-folder-toggle').first();await first.tap();await page.waitForTimeout(220);
  assert(await page.evaluate(()=>A04_FOLDERS[0].expanded));pass('Real touch expands the existing folder and its session rows');
  phase='search';await page.locator('#a04SearchToggle').tap();await page.waitForTimeout(350);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'a04SessionSearch');
  const beforeSearch=await page.evaluate(()=>SESSION_DATA.length),title=await page.evaluate(()=>SESSION_DATA[0].title);
  await page.locator('#a04SessionSearch').fill(title);assert.match(await page.locator('#a04SessionCount').textContent(),/匹配会话/);
  await page.screenshot({path:path.join(output,'78-search.png')});
  const searchGeometry=await page.evaluate(()=>({shell:document.querySelector('.a04-search-shell').getBoundingClientRect().toJSON(),input:a04SessionSearch.getBoundingClientRect().toJSON(),toolbar:a04FolderToolbar.getBoundingClientRect().toJSON(),newFolderInert:document.getElementById('a04NewWorkspace').inert}));records.search=searchGeometry;
  assert(searchGeometry.newFolderInert&&Math.abs(searchGeometry.shell.width-searchGeometry.toolbar.width)<1);assert(searchGeometry.input.width>220);
  await page.locator('#a04SessionSearch').fill('绝无匹配-78');assert(await page.locator('.a04-search-empty').isVisible());
  await page.locator('#a04SearchClose').tap();await page.waitForTimeout(350);assert.equal(await page.evaluate(()=>SESSION_DATA.length),beforeSearch);assert(await page.evaluate(()=>!a04SessionUI.searchOpen&&!document.getElementById('a04NewWorkspace').inert));pass('Search expands in place, receives focus, filters, handles no results and restores all folders');
  phase='workspace-create';page.once('dialog',d=>d.accept('78卡片工作区'));await page.locator('#a04NewWorkspace').tap();await page.waitForFunction(()=>A04_FOLDERS.some(f=>f.name==='78卡片工作区'));
  const workspace=await page.evaluate(()=>A04_FOLDERS.find(f=>f.name==='78卡片工作区').id);
  const listing=await page.evaluate(id=>wbGet('/api/directories',{workspaceId:id,relativePath:''}),workspace);assert(Array.isArray(listing.folders));pass('New workspace reaches the real HTTP bridge and creates a readable directory');
  const oldCount=await page.evaluate(()=>SESSION_DATA.length);await page.locator('#a04NewSession').tap();await page.waitForFunction(n=>SESSION_DATA.length===n+1,oldCount);await page.waitForTimeout(550);
  assert.equal(await page.evaluate(()=>SESSION_DATA.find(s=>s.sessionId===activeSessionId).folderId),workspace);pass('New session belongs to the recently opened real workspace and enters the session');
  await page.evaluate(()=>shiftPoolTrack(POOL_SLOTS.LEFT));await page.waitForTimeout(400);
  phase='library-touch';await page.locator('[data-a04-view="library"]').tap();await page.waitForTimeout(400);assert(await page.locator('#a04LibraryPanel').isVisible());assert(!(await page.locator('#a04FolderPanel').isVisible()));
  await centered();records.library=await geometry();for(const axis of ['x','y','width','height'])assert(Math.abs(records.library.card[axis]-records.folders.card[axis])<.2,'card layout changed: '+axis);await page.screenshot({path:path.join(output,'78-library.png')});
  await page.locator('.a04-rack-name').first().tap();await page.waitForTimeout(500);assert(await page.evaluate(()=>a04Overview!==null));
  await page.locator('[data-a04-view="folders"]').tap();await page.waitForTimeout(300);assert(await page.evaluate(()=>!a04Overview));pass('Project shelf and overview remain interactive inside the same card; switching back releases overview state');
  if(process.env.DSH_TEST_A04_SCOPE==='controls'){
    records.motion={checked:false,reason:'Controls and actual HTTP scope; per-frame folder animation is a separate inherited suite.'};
  }else{
    phase='folder-motion';records.motion=await require('./a04_motion_browser.cjs')(page,{viewport:{width:360,height:800}});pass('Existing real rendering checks pass for contained folder operations, pin reorder, inline rename and deletion');
  }
  await page.evaluate(()=>{collapseA04Folders();setA04View('folders');});await page.waitForTimeout(300);
  phase='blank-touch';const list=await page.locator('#a04FolderList').boundingBox();await page.touchscreen.tap(list.x+list.width/2,list.y+list.height-15);assert(await page.evaluate(()=>A04_FOLDERS.every(f=>!f.expanded)));pass('Blank list area still collapses folders through the existing event owner');
  assert.deepEqual(errors,[]);pass('No page script errors during the tested controls and flows');
  const report={version:manifest.version,checks,records,errors,warnings,scope:process.env.DSH_TEST_A04_SCOPE||'full',actualLocalHttp:true,actualBrowserTouch:true,nativeBridge:'simulated',raster:{width:1080,height:2400},android:false};
  fs.writeFileSync(path.join(root,'docs/a04-card'+manifest.version.split('.').at(-1)+'-checks.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({checks:checks.length,warnings,output}));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server&&server.exitCode===null){const done=new Promise(r=>server.once('exit',r));server.kill();await done;}fs.rmSync(temporary,{recursive:true,force:true});});
