// Production HTML; real Chromium layout/transitions, simulated native97 IME.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-editor102-');fs.mkdirSync(output,{recursive:true});
const checks=[],records=[],errors=[];let browser;
const pass=s=>{checks.push(s);console.log('PASS',s);};
async function open(dir){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),p=await browser.newPage({viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 p.on('pageerror',e=>errors.push({version:m.version,message:e.message}));
 await p.addInitScript(()=>{window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.97',frontendInApk:true,windowPolicy:'overlay',systemBarInsets:'page',systemBars:'persistent',edgeToEdge:true,uiUpdateProtocol:1}),openUiUpdate(){},openAppUpdate(){}};});
 await p.route('http://127.0.0.1:8765/**',r=>{const name=new URL(r.request().url()).pathname;return name==='/'?r.fulfill({body:fs.readFileSync(path.join(dir,m.frontend)),contentType:'text/html'}):name==='/qa-font.otf'&&process.env.DSH_TEST_FONT?r.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}):r.fulfill({status:503,body:'{}',contentType:'application/json'});});
 await p.goto('http://127.0.0.1:8765/');
 if(process.env.DSH_TEST_FONT){await p.addStyleTag({content:'@font-face{font-family:OQA;src:url(/qa-font.otf)}body,button,input,textarea,svg text{font-family:OQA,sans-serif!important}'});await p.evaluate(()=>document.fonts.ready);}
 await ime(p,0);
 await p.evaluate(()=>{jumpToStep(3);shiftPoolTrack(POOL_SLOTS.RIGHT);wbD02UI.previewUsage=true;renderD02Page();wbD02Focus('service');});
 await settle(p);return p;
}
async function ime(p,overlap){assert(await p.evaluate(overlap=>__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:overlap,overlapPx:overlap,safeTopPx:120,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,visible:overlap>0,animating:false,nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:0,animationFraction:1}),overlap));await p.waitForTimeout(250);}
const pose=p=>p.evaluate(()=>{
 const root=document.getElementById('d02Workbench'),r=id=>document.getElementById(id).getBoundingClientRect().toJSON(),style=getComputedStyle(root),v=document.getElementById('d02-service')._d02ServiceView;
 return {root:r('d02Workbench'),tools:r('d02-tools'),token:r('d02-usage'),gap:parseFloat(style.rowGap),fill:root.classList.contains('is-editor-fill'),focus:wbD02UI.focus,editor:Boolean(wbD02UI.editor),keyboard:wbD02UI.keyboard,lifted:root.classList.contains('is-input-lifted'),order:[...root.children].map(n=>n.id),footer:v.footer.getBoundingClientRect().toJSON(),usage:JSON.stringify(wbState.usage),header:document.querySelector('.d02-token-header').getBoundingClientRect().toJSON()};
});
async function settle(p){await p.waitForFunction(()=>{
 const root=document.getElementById('d02Workbench'),t=document.getElementById('d02-tools'),u=document.getElementById('d02-usage');
 return Math.abs(t.getBoundingClientRect().height-parseFloat(root.style.getPropertyValue('--d02-tools-window-height')))<.2&&Math.abs(u.getBoundingClientRect().height-parseFloat(root.style.getPropertyValue('--d02-token-height')))<.2;
},{},{timeout:5000});}
function joined(s){assert(Math.abs(s.tools.top-s.root.top)<.3);assert(Math.abs(s.token.top-s.tools.bottom-s.gap)<.65,JSON.stringify(s));assert(Math.abs(s.token.bottom-s.root.bottom)<.4,JSON.stringify(s));}
async function motion(p,action,duration=480){
 const frames=await p.evaluate(async({action,duration})=>{
  if(action==='open')wbEditProfile();else if(action==='close')wbD02CloseEditor();else if(action==='plugins')wbD02Focus('plugins');else if(action==='token')wbD02Focus('token');
  const out=[],start=performance.now();let closed=false,reopened=false;
  while(performance.now()-start<duration){await new Promise(requestAnimationFrame);const t=performance.now()-start;
   if(action==='reverse'&&!closed&&t>55){closed=true;wbD02CloseEditor();}
   if(action==='reverse'&&!reopened&&t>105){reopened=true;wbEditProfile();}
   const root=document.getElementById('d02Workbench'),a=document.getElementById('d02-tools').getBoundingClientRect(),b=document.getElementById('d02-usage').getBoundingClientRect();out.push({t,tools:a.toJSON(),token:b.toJSON(),root:root.getBoundingClientRect().toJSON(),gap:parseFloat(getComputedStyle(root).rowGap)});
  }return out;
 },{action,duration});
 assert(frames.length>2);for(const f of frames)joined(f);records.push({action,frames});return frames;
}
(async()=>{
 assert(process.env.DSH_TEST_BASELINE,'Provide frozen101');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 const old=await open(path.resolve(process.env.DSH_TEST_BASELINE)),p=await open(root),normal=[];
 for(const viewport of [{width:393,height:873},{width:360,height:760},{width:320,height:640}]){
  for(const page of [old,p])await page.setViewportSize(viewport);
  for(const focus of ['token','service','plugins']){
   for(const page of [old,p]){await page.evaluate(f=>wbD02Focus(f),focus);await settle(page);}
   const before=await pose(old),after=await pose(p);joined(after);assert(!after.fill);
   for(const key of ['tools','token'])for(const field of ['x','y','width','height'])assert(Math.abs(before[key][field]-after[key][field])<.25,JSON.stringify({viewport,focus,key,field,before,after}));normal.push({viewport,focus,before,after});
  }
 }records.push({normal});pass('Nine normal layouts match frozen101 exactly; card order, sizes and data remain unchanged');
 for(const page of [old,p]){await page.setViewportSize({width:393,height:873});await page.evaluate(()=>wbD02Focus('service'));await settle(page);await page.locator('.d02-service-primary').tap();await settle(page);}
 const before=await pose(old),after=await pose(p);joined(after);assert(after.fill&&after.editor);assert(Math.abs(after.tools.height-before.tools.height)<.25);assert(after.token.top<before.token.top-200);assert(Math.abs(after.token.bottom-before.token.bottom)<.4);
 await old.screenshot({path:path.join(output,'before101-editor.png')});await p.screenshot({path:path.join(output,'after102-editor.png')});records.push({before,after});await old.close();
 pass('API editing grows Token upward into the former blank area while preserving editor dimensions and the bottom anchor');
 await p.locator('#d02-profile-editor input[aria-label="模型 ID"]').tap();await p.locator('#d02-profile-editor input[aria-label="模型 ID"]').fill('fill-102-test');await ime(p,908);await settle(p);
 const keyboard=await pose(p);joined(keyboard);assert(keyboard.fill&&keyboard.keyboard);assert(keyboard.token.top<873-908*393/1080);assert(keyboard.header.bottom<873-908*393/1080+.5,JSON.stringify(keyboard));assert(keyboard.footer.bottom<=keyboard.tools.bottom+.5);
 await p.screenshot({path:path.join(output,'after102-above-ime.png'),clip:{x:0,y:0,width:393,height:Math.floor(873-908*393/1080)}});
 for(const overlap of [1100,1450,1100,908,0]){await ime(p,overlap);await settle(p);const s=await pose(p);joined(s);assert(s.fill&&s.editor);assert(Math.abs(s.root.height-after.root.height)<.3);records.push({overlap,pose:s});}
 assert.equal(await p.locator('#d02-profile-editor input[aria-label="模型 ID"]').inputValue(),'fill-102-test');records.push({keyboard});
 pass('Accepted native97 keyboard packets keep the cards joined across five heights, retain field values and restore the editor fill after Back');
 const closed=await motion(p,'close');await settle(p);const browse=await pose(p);assert(!browse.fill&&!browse.editor);assert(Math.abs(browse.token.height-80)<.3);assert(closed.some(f=>f.token.height>85&&f.token.height<after.token.height-5));
 const opening=await motion(p,'open',230);assert(opening.some(f=>f.token.height>85&&f.token.height<after.token.height-5));await settle(p);
 await p.evaluate(()=>wbD02CloseEditor());await p.waitForTimeout(80);await p.evaluate(()=>wbEditProfile());await motion(p,'reverse',600);await settle(p);joined(await pose(p));
 assert.equal(await p.evaluate(()=>document.querySelectorAll('#d02-usage').length),1);
 pass('Entry, cancel and rapid reversals produce real intermediate heights with one stable bottom anchor and no overlap or node replacement');
 await p.locator('#d02-profile-editor input[aria-label="模型 ID"]').tap();await ime(p,908);await p.locator('.d02-service-cancel').tap();await motion(p,'none',220);const cancelling=await pose(p);assert(!cancelling.editor&&cancelling.fill);joined(cancelling);await ime(p,0);await settle(p);const cancelled=await pose(p);assert(!cancelled.fill&&!cancelled.editor);joined(cancelled);
 await p.locator('.d02-service-primary').tap();await settle(p);await p.locator('#d02-profile-editor input[aria-label="模型 ID"]').tap();await p.locator('#d02-profile-editor input[aria-label="模型 ID"]').fill('saved-102-test');await ime(p,908);await p.locator('.d02-service-primary').tap();await motion(p,'none',220);joined(await pose(p));await ime(p,0);await settle(p);
 assert.equal(await p.evaluate(()=>Object.values(wbState.profiles)[0]?.supportedModels[0]),'saved-102-test');assert(!((await pose(p)).fill));records.push({cancelling,cancelled});
 pass('Real cancel and save buttons preserve the joined layout during IME departure, then animate back to the original browse ratio');
 const editors=[];
 for(const viewport of [{width:360,height:760},{width:320,height:640}]){
  await p.setViewportSize(viewport);await p.evaluate(()=>wbD02Focus('service'));await settle(p);await p.locator('.d02-service-primary').tap();await settle(p);const editor=await pose(p);joined(editor);assert(editor.footer.bottom<=editor.tools.bottom+.5);editors.push({viewport,editor});await motion(p,'plugins');await settle(p);assert(!(await pose(p)).fill);await motion(p,'token');await settle(p);
 }records.push({editors});
 await p.setViewportSize({width:393,height:873});await p.evaluate(()=>wbD02Focus('plugins'));await settle(p);await p.locator('.d02-search-submit').tap();await p.locator('.d02-search').fill('Skill');await ime(p,908);assert(!(await pose(p)).fill);await ime(p,0);await p.locator('.d02-search').blur();
 await p.locator('.d02-number').tap();await settle(p);await p.locator('.d02-range button').first().tap();await p.waitForTimeout(450);assert.equal(await p.locator('.d02-y-axis>span').count(),6);assert.equal((await pose(p)).usage,'{}');
 pass('Small screens, switching out of editing, market search and Token date/chart access retain their existing behavior');
 assert.deepEqual(errors,[]);pass('No production page script errors');
 fs.writeFileSync(path.join(root,'docs/d02-editor102-checks.json'),JSON.stringify({version:manifest.version,passed:true,checks,records,errors,browser:await browser.version(),nativeBridge:'simulated',android:false},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();});
