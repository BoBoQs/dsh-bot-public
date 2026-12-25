// Production HTML; real Chromium layout/transitions, simulated native97 IME.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-fade105-');fs.mkdirSync(output,{recursive:true});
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
const {PNG}=require('pngjs');
const pluginPose=p=>p.evaluate(()=>{const v=document.getElementById('d02-plugins')._d02PluginView;return {scroll:v.list.scrollTop,client:v.list.clientHeight,height:v.list.scrollHeight,rows:[...v.list.querySelectorAll('.d02-plugin-item')].map(n=>({rect:n.getBoundingClientRect().toJSON(),expanded:n.classList.contains('is-expanded'),caption:getComputedStyle(n.querySelector('small')).opacity,quick:getComputedStyle(n.querySelector('.d02-plugin-quick')).visibility,shadow:getComputedStyle(n).boxShadow}))};});
async function plugins(p){await p.evaluate(()=>{wbD02Focus('plugins');wbD02UI.pluginTab='market';wbD02UI.search='';wbD02UI.selectedPlugin=null;wbD02RefreshPlugins();const v=document.getElementById('d02-plugins')._d02PluginView;v.list.scrollTop=0;v.scrollPositions.market=0;window.scrollTo(0,0);});await settle(p);await p.waitForTimeout(430);}
async function range(p,index){await p.evaluate(()=>wbD02Focus('token'));await settle(p);await p.locator('.d02-range button').nth(index).tap();await p.waitForTimeout(470);await p.evaluate(()=>window.scrollTo(0,0));}
function visibleShadow(data){return data!=='none'&&data.includes('rgba');}
async function pixelShadow(p,selector){
 const node=p.locator(selector).first(),box=await node.boundingBox(),clip={x:Math.ceil(box.x+10),y:Math.ceil(box.y+box.height),width:Math.floor(box.width-20),height:3};
 const on=PNG.sync.read(await p.screenshot({clip}));await node.evaluate(n=>n.style.boxShadow='none');const off=PNG.sync.read(await p.screenshot({clip}));await node.evaluate(n=>n.style.removeProperty('box-shadow'));
 let darker=0,total=0;for(let i=0;i<on.data.length;i+=4){const delta=(off.data[i]+off.data[i+1]+off.data[i+2]-on.data[i]-on.data[i+1]-on.data[i+2])/3;if(delta>1)darker++;total+=delta;}
 assert(darker>on.width*.25,JSON.stringify({selector,darker,width:on.width,mean:total/(on.width*on.height)}));return {selector,clip,darker,meanDarkening:total/(on.width*on.height)};
}
const cases=[];
const c=(name,html,target,owner,kind,key,value,pseudo=null)=>cases.push({name,html,target,owner,kind,key,value,pseudo});
c('stage','<div id="stage"></div>','#stage','#stage','add','stage-hidden');
c('B01 contents','<div id="comp-B01" class="step-expanded"><div id="b01-inside"></div></div>','#b01-inside','#comp-B01','remove','step-expanded');
c('B01 dissolve','<div id="comp-B01" class="step-expanded"><div id="b01-inside"></div></div>','#b01-inside','#b01-inside','add','dissolve-organs');
c('wheel','<div id="comp-B01" class="step-mouth-open"><div class="wheel-viewport"></div></div>','.wheel-viewport','#comp-B01','remove','step-mouth-open');
c('F01 page','<div class="f01-function-pool is-active"></div>','.f01-function-pool','.f01-function-pool','remove','is-active');
c('F01 create','<div class="f01-workspace-shell is-creating"><div class="f01-workspace-create"></div></div>','.f01-workspace-create','.f01-workspace-shell','remove','is-creating');
c('F01 hint','<span id="f01HintLead">hint</span>','#f01HintLead','#f01HintLead','add','is-fading');
c('C03 thumb','<div id="app" class="c03-border-scroll"><div id="c03ScrollThumb"></div></div>','#c03ScrollThumb','#app','remove','c03-border-scroll');
c('folder rail','<div class="a04-folder is-actions-open"><div class="a04-folder-rail"></div></div>','.a04-folder-rail','.a04-folder','remove','is-actions-open');
c('rename input','<div class="a04-folder-head is-renaming"><input class="a04-rename-input"></div>','.a04-rename-input','.a04-folder-head','remove','is-renaming');
c('folder name','<div class="a04-folder-head"><span class="a04-folder-name">name</span></div>','.a04-folder-name','.a04-folder-head','add','is-renaming');
c('session title','<div class="a04-session-item"><span class="a04-session-title">title</span></div>','.a04-session-title','.a04-session-item','add','is-renaming');
c('search label','<div class="a04-folder-toolbar"><button class="a04-search-toggle"><span>search</span></button></div>','.a04-search-toggle span','.a04-folder-toolbar','add','is-searching');
c('search input','<div class="a04-folder-toolbar is-searching"><input id="a04SessionSearch"></div>','#a04SessionSearch','.a04-folder-toolbar','remove','is-searching');
c('search close','<div class="a04-folder-toolbar is-searching"><button id="a04SearchClose">close</button></div>','#a04SearchClose','.a04-folder-toolbar','remove','is-searching');
c('new workspace','<div class="a04-folder-toolbar"><button id="a04NewWorkspace">new</button></div>','#a04NewWorkspace','.a04-folder-toolbar','add','is-searching');
c('session action','<div class="a04-session-item has-operation"><button class="a04-session-action">action</button></div>','.a04-session-action','.a04-session-item','remove','has-operation');
c('chart page','<div id="d02-usage"><div class="d02-chart-page"></div></div>','.d02-chart-page','#d02-usage','add','shows-details');
c('usage calls','<div id="d02-usage" class="shows-details"><div class="d02-usage-details"></div></div>','.d02-usage-details','#d02-usage','remove','shows-details');
c('tool page','<div class="d02-tool-page is-current"></div>','.d02-tool-page','.d02-tool-page','remove','is-current');
c('fold','<div class="d02-card is-active"><div class="d02-fold"></div></div>','.d02-fold','.d02-card','remove','is-active');
c('edit context','<div id="d02-service" class="is-editing"><div class="d02-edit-context"></div></div>','.d02-edit-context','#d02-service','remove','is-editing');
c('model row','<div id="d02-service"><div class="d02-service-overview"><div class="d02-model-row"></div></div></div>','.d02-model-row','#d02-service','add','is-editing');
c('service meta','<div id="d02-service"><div class="d02-service-overview"><div class="d02-service-meta"></div></div></div>','.d02-service-meta','#d02-service','add','is-editing');
c('service setup','<div id="d02-service" class="is-active"><div class="d02-service-setup"></div></div>','.d02-service-setup','#d02-service','add','is-editing');
c('profile list','<div id="d02-service" class="is-active"><div class="d02-profile-list"></div></div>','.d02-profile-list','#d02-service','add','is-editing');
c('profile actions','<div class="d02-profile-item is-expanded"><div class="d02-profile-actions"></div></div>','.d02-profile-actions','.d02-profile-item','remove','is-expanded');
c('browse label','<div class="d02-service-footer" data-mode="browse"><div class="d02-action-left"><span class="d02-primary-label d02-primary-browse"></span></div></div>','.d02-primary-browse','.d02-service-footer','attr','data-mode','edit');
c('cancel label','<div class="d02-service-footer" data-mode="edit"><span class="d02-primary-label d02-primary-cancel"></span></div>','.d02-primary-cancel','.d02-service-footer','attr','data-mode','browse');
c('edit label','<div class="d02-service-footer" data-mode="edit"><span class="d02-primary-label d02-primary-edit"></span></div>','.d02-primary-edit','.d02-service-footer','attr','data-mode','browse');
c('editor','<div id="d02-service" class="is-editing"><div id="d02-profile-editor"></div></div>','#d02-profile-editor','#d02-service','remove','is-editing');
c('plugin toolbar','<div id="d02-plugins" class="is-active"><div class="d02-plugin-toolbar"></div></div>','.d02-plugin-toolbar','#d02-plugins','remove','is-active');
c('batch actions','<div id="d02-plugins" class="is-active"><div class="d02-batch-actions"></div></div>','.d02-batch-actions','#d02-plugins','remove','is-active');
c('batch check','<button class="d02-batch-toggle" aria-pressed="true"></button>','.d02-batch-toggle','.d02-batch-toggle','attr','aria-pressed','false','::after');
c('install label','<div class="d02-plugin-list"><span class="d02-install-label"></span></div>','.d02-install-label','.d02-plugin-list','add','is-batch');
c('install blocks','<button class="d02-plugin-quick is-installing"><div class="d02-install-blocks"></div></button>','.d02-install-blocks','.d02-plugin-quick','remove','is-installing');
c('install tile','<div class="d02-install-blocks"><i class="is-filled"></i></div>','.d02-install-blocks i','.d02-install-blocks i','remove','is-filled');
c('plugin detail','<article class="d02-plugin-item is-expanded"><div class="d02-plugin-detail"></div></article>','.d02-plugin-detail','.d02-plugin-item','remove','is-expanded');
c('call detail','<article class="d02-call-card is-expanded"><div class="d02-call-detail"></div></article>','.d02-call-detail','.d02-call-card','remove','is-expanded');
async function matrix(dir){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),source=fs.readFileSync(path.join(dir,m.frontend),'utf8'),css=source.match(/<style>([\s\S]*?)<\/style>/)[1],p=await browser.newPage();const rows=[];
 for(const item of cases){
  await p.setContent('<style>'+css+'</style><div id="d02-tools">'+item.html+'</div>');
  rows.push(await p.evaluate(item=>{
   const n=document.querySelector(item.target),owner=document.querySelector(item.owner),read=()=>{const s=getComputedStyle(n,item.pseudo);return {property:s.transitionProperty,duration:s.transitionDuration,delay:s.transitionDelay,easing:s.transitionTimingFunction,opacity:s.opacity,visibility:s.visibility};};const enter=read();
   if(item.kind==='attr')owner.setAttribute(item.key,item.value);else owner.classList[item.kind](item.key);const exit=read();
   const animations=n.getAnimations({subtree:true});for(const a of animations){a.pause();a.currentTime=100;}const at100=read();return {name:item.name,enter,exit,at100,animations:animations.map(a=>({property:a.transitionProperty,duration:a.effect.getTiming().duration}))};
  },item));
 }
 await p.close();return rows;
}
const split=s=>{let depth=0,start=0,out=[];for(let i=0;i<s.length;i++){if(s[i]==='(')depth++;else if(s[i]===')')depth--;else if(s[i]===','&&!depth){out.push(s.slice(start,i).trim());start=i+1;}}out.push(s.slice(start).trim());return out;};
function timing(style){const names=split(style.property),dur=split(style.duration),delay=split(style.delay),easing=split(style.easing);return Object.fromEntries(names.map((name,i)=>[name,{duration:parseFloat(dur[i%dur.length])*1000,delay:parseFloat(delay[i%delay.length])*1000,easing:easing[i%easing.length]}]));}
const readFade=(p,selector)=>p.locator(selector).first().evaluate(n=>({opacity:Number(getComputedStyle(n).opacity),visibility:getComputedStyle(n).visibility,rect:n.getBoundingClientRect().toJSON()}));
const ready=(p,selector)=>p.locator(selector).first().evaluate(async n=>{n.getBoundingClientRect();const start=performance.now();await Promise.allSettled(n.getAnimations().map(a=>a.ready));return {compositorReadyWaitMs:performance.now()-start};});
(async()=>{
 assert(process.env.DSH_TEST_BASELINE,'Provide frozen104');browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});const baseline=path.resolve(process.env.DSH_TEST_BASELINE);
 const before=await matrix(baseline),after=await matrix(root);
 for(let i=0;i<cases.length;i++){
  const old=before[i],now=after[i],ei=timing(old.enter),ni=timing(now.enter),eo=timing(old.exit),no=timing(now.exit);
  assert(ei.opacity&&eo.opacity,JSON.stringify(old));assert.deepEqual(ni,ei,'Entry changed: '+old.name);assert.equal(no.opacity.duration,Math.min(80,eo.opacity.duration*.5),'Exit changed incorrectly: '+old.name);assert.equal(no.opacity.delay,0,'Exit wait remains: '+old.name);
  for(const [key,value] of Object.entries(eo))if(!['opacity','visibility'].includes(key))assert.deepEqual(no[key],value,'Geometry changed: '+old.name+' '+key);
  if(no.visibility)assert(no.visibility.duration===0&&no.visibility.delay<=no.opacity.duration,'Hide lag remains: '+old.name);
  if(!cases[i].pseudo&&now.animations.some(a=>a.property==='opacity'))assert(Number(now.at100.opacity)<.002,'Paint remains after100ms: '+old.name);
 }
 records.push({matrix:after,baseline:before});pass(`${cases.length} production CSS state pairs preserve entry durations/delays/easing and geometry, halve exits with80ms cap and remove hide lag`);
 const old=await open(baseline),p=await open(root);
 for(const page of [old,p]){await range(page,2);await page.locator('.d02-calls-tab').tap();await page.waitForTimeout(350);await page.locator('.d02-call-summary').first().tap();await page.waitForTimeout(400);}
 for(const page of [old,p])await page.evaluate(async()=>{document.querySelector('.d02-call-summary').click();await Promise.resolve();document.querySelector('.d02-call-card').getBoundingClientRect();for(const a of document.querySelector('.d02-call-card').getAnimations({subtree:true})){a.pause();a.currentTime=100;}});
 const oldCall=await readFade(old,'.d02-call-detail'),call=await readFade(p,'.d02-call-detail');assert(oldCall.opacity>.01&&call.opacity<.002,JSON.stringify({oldCall,call}));assert.equal(call.visibility,'hidden');assert(Math.abs(oldCall.rect.height-call.rect.height)<.5);
 await old.screenshot({path:path.join(output,'before104-call-exit-100ms.png')});await p.screenshot({path:path.join(output,'after105-call-exit-100ms.png')});records.push({oldCall,call});
 for(const page of [old,p])await page.evaluate(()=>document.querySelector('.d02-call-card').getAnimations({subtree:true}).forEach(a=>a.finish()));
 pass('Actual call-card close removes detail text at100ms while the old page still paints it; the card keeps the same height trajectory');
 for(const page of [old,p]){await plugins(page);await page.locator('.d02-plugin-name').first().tap();await page.waitForTimeout(420);await page.locator('.d02-plugin-name').first().tap();await ready(page,'.d02-plugin-detail');await page.waitForTimeout(110);}
 const plugin=await readFade(p,'.d02-plugin-detail');assert(plugin.opacity<.002&&plugin.visibility==='hidden');assert((await pluginPose(p)).rows.slice(1).every(r=>Math.abs(r.rect.height-60)<.2));records.push(plugin);
 for(let i=0;i<4;i++){await p.locator('.d02-plugin-name').first().tap();await p.waitForTimeout(60);await p.locator('.d02-plugin-name').first().tap();await ready(p,'.d02-plugin-detail');await p.waitForTimeout(120);}assert((await readFade(p,'.d02-plugin-detail')).opacity<.002);
 await p.evaluate(()=>wbD02Focus('service'));await p.locator('.d02-service-primary').tap();await settle(p);const fill=await pose(p);joined(fill);await p.locator('#d02-profile-editor input[aria-label="模型 ID"]').tap();await ime(p,908);joined(await pose(p));await p.locator('.d02-service-cancel').tap();await ime(p,0);await settle(p);joined(await pose(p));
 pass('Real plugin reversal clears detail residue and keeps60px neighbors; API edit/fill and native97 simulated IME return retain geometry');
 await p.evaluate(()=>{shiftPoolTrack(POOL_SLOTS.CENTER);setF01FunctionMode(0);});await p.waitForTimeout(500);const f01Start=await p.evaluate(async()=>{setF01FunctionMode(1);const node=document.getElementById('f01PoolAttach');node.getBoundingClientRect();const start=performance.now();await Promise.allSettled(node.getAnimations().map(a=>a.ready));return {compositorReadyWaitMs:performance.now()-start};});await p.waitForTimeout(110);const f01=await readFade(p,'#f01PoolAttach');assert(f01.opacity<.002&&f01.visibility==='hidden',JSON.stringify({f01,mode:await p.evaluate(()=>({index:f01ActivePoolIndex,classes:f01FunctionPanel.className,states:f01FunctionPools.map(n=>({id:n.id,class:n.className,style:getComputedStyle(n).transition,opacity:getComputedStyle(n).opacity,vis:getComputedStyle(n).visibility}))}))}));records.push({f01,f01Start});
 const hint=await p.evaluate(async()=>{setF01FunctionMode(null);chatRealInput.value='';renderF01ComposerHint();const before=f01HintLead.textContent,tail=f01HintTail.textContent;f01ComposerIntent='schedule';renderF01ComposerHint({animate:true});const wait=uiFadeOutMs(140);await new Promise(r=>setTimeout(r,wait+15));return {before,after:f01HintLead.textContent,tailSame:f01HintTail.textContent===tail,wait,enter:getComputedStyle(f01HintLead).transitionDuration};});assert.equal(hint.wait,70);assert.notEqual(hint.before,hint.after);assert(hint.tailSame);assert.equal(hint.enter,'0.14s');records.push(hint);
 pass('Actual F01 page switch clears the previous page by110ms after compositor readiness; hint swaps after70ms with its140ms reveal and trailing phrase preserved');
 await p.evaluate(()=>{shiftPoolTrack(POOL_SLOTS.LEFT);setA04View('folders');});await p.waitForTimeout(550);await p.locator('#a04SearchToggle').tap();await p.waitForTimeout(400);await p.locator('#a04SearchClose').tap();const searchReady=await ready(p,'#a04SessionSearch');await p.waitForTimeout(110);const search=await readFade(p,'#a04SessionSearch');assert(search.opacity<.002&&search.visibility==='hidden',JSON.stringify({search,searchReady}));records.push({search,searchReady});
 const deletion=await p.evaluate(async()=>{window.confirm=()=>true;const folder=A04_FOLDERS[0];folder.expanded=true;const id=appendA04Session(folder),session=SESSION_DATA.find(s=>s.sessionId===id);renderA04Sessions();const node=a04SessionUI.rows.get(folder.id).rows.get(id).node;const deleting=a04Delete(folder,session);node.getBoundingClientRect();const motion=node._a04Motion;await Promise.allSettled(node.getAnimations().map(a=>a.ready));for(const a of node.getAnimations()){a.pause();a.currentTime=100;}const pose={opacity:Number(getComputedStyle(node).opacity),duration:motion?.effect?.getTiming().duration,keyframes:motion?.effect?.getKeyframes().map(f=>({height:f.height,opacity:f.opacity})),height:node.getBoundingClientRect().height};motion?.finish();await deleting;return {...pose,removed:!SESSION_DATA.some(s=>s.sessionId===id)};});assert(deletion.opacity<.002&&deletion.removed,JSON.stringify(deletion));assert.equal(deletion.duration,160);assert(deletion.keyframes.every(f=>f.opacity===undefined));records.push(deletion);
 pass('Actual A04 search closes without residue; deletion fades sooner while retaining the160ms height job and original data cleanup');
 await p.evaluate(()=>{shiftPoolTrack(POOL_SLOTS.LEFT);setA04View('library');});await p.waitForTimeout(550);const owner=await p.evaluate(async()=>{await openA04Overview();const selected=a04ActiveProjectId;window.__fadeOverview=[];const original=animateA04Overview;animateA04Overview=function(el,frames,options,job){window.__fadeOverview.push({frames,options});return original(el,frames,options,job);};await exitA04Overview(selected);animateA04Overview=original;return window.__fadeOverview;});
 assert(owner.some(a=>a.frames.at(-1).opacity===0&&a.options.duration===40),JSON.stringify(owner));assert(owner.filter(a=>a.frames.at(-1).opacity===1).every(a=>a.options.duration===80));records.push(owner);
 pass('Actual project-overview return uses40ms only for departing cards; the selected card and geometry retain their original timing');
 const counter=await p.evaluate(()=>{shiftPoolTrack(POOL_SLOTS.RIGHT);wbD02Focus('token');const n=document.querySelector('.d02-category strong');wbD02SetCounter(n,10000,false);wbD02SetCounter(n,999,true);const job=n._d02Counter,fade=job.cells.filter(c=>c.separator&&c.to==='').map(c=>getComputedStyle(c.slot.querySelector('.d02-fixed-glyph')).animationDuration),roll=[...n.querySelectorAll('.d02-digit-reel')].map(c=>getComputedStyle(c).animationDuration);job.finish();return {fade,roll,text:n.textContent};});assert(counter.fade.includes('0.08s'));assert(counter.roll.every(t=>t==='0.34s'));assert.equal(counter.text,'999');records.push(counter);
 await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>{wbD02Focus('plugins');wbD02UI.selectedPlugin=null;wbD02RefreshPlugins();});await p.locator('.d02-plugin-name').first().tap();await p.locator('.d02-plugin-name').first().tap();assert((await readFade(p,'.d02-plugin-detail')).opacity===0);
 pass('Departing number separators fade in80ms while digit tracks keep340ms; reduced motion still hides directly');
 assert.deepEqual(errors,[]);pass('No production page script errors');fs.writeFileSync(path.join(root,'docs/fade105-checks.json'),JSON.stringify({version:manifest.version,passed:true,checks,records,errors,browser:await browser.version(),cssFixtureCases:cases.length,nativeBridge:'simulated',android:false},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();});
