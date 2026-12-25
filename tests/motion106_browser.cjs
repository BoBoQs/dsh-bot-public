// Actual production motion with the JVM-produced native profile; simulated Android bridge/IME.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-motion106-');fs.mkdirSync(output,{recursive:true});
const checks=[],records=[],errors=[];let browser;
const pass=s=>{checks.push(s);console.log('PASS',s);};
const nativeProfile=JSON.parse(fs.readFileSync(process.env.DSH_TEST_MOTION_PROFILE));
async function open(dir,profile=nativeProfile){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),p=await browser.newPage({viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 p.on('pageerror',e=>errors.push({version:m.version,message:e.message}));
 await p.addInitScript(profile=>{window.DSHNative={getMotionProfile:()=>JSON.stringify(profile),getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.106',frontendInApk:true,windowPolicy:'overlay',systemBarInsets:'page',systemBars:'persistent',edgeToEdge:true,uiUpdateProtocol:1}),openUiUpdate(){},openAppUpdate(){}};},profile);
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
async function finish(p,selector='body'){
 await p.locator(selector).first().evaluate(async n=>{n.getBoundingClientRect();for(const a of n.getAnimations({subtree:true}))if(Number.isFinite(a.effect.getComputedTiming().endTime))a.finish();await Promise.resolve();});
 await p.waitForTimeout(40);
}
async function bigTrip(p,to){
 return p.evaluate(async to=>{
  const root=document.getElementById('d02Workbench'),card=document.getElementById('d02-usage'),r=id=>document.getElementById(id).getBoundingClientRect().toJSON(),read=()=>({tools:r('d02-tools'),token:r('d02-usage'),root:r('d02Workbench'),gap:parseFloat(getComputedStyle(root).rowGap)});
  const before=read();wbD02Focus(to);root.getBoundingClientRect();const grid=root.getAnimations().find(a=>a.transitionProperty==='grid-template-rows');
  if(!grid)throw Error('Missing live large-card transition');
  const options=grid.effect.getTiming(),jobs=root.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime));jobs.forEach(a=>a.pause());
  const frames=[];for(const t of [0,80,160,260,400]){jobs.forEach(a=>a.currentTime=t);frames.push({t,...read()});}
  jobs.forEach(a=>a.finish());await Promise.resolve();return {to,before,options,frames};
 },to);
}
async function smallTrip(p,row,button,expected){
 await finish(p);const result=await p.evaluate(async({row,button})=>{
  const n=document.querySelector(row),click=async()=>{n.querySelector(button).click();await Promise.resolve();},rect=()=>n.getBoundingClientRect().toJSON();
  const neighbors=()=>[...n.parentElement.children].filter(x=>x!==n).map(x=>x.getBoundingClientRect().height),initial=rect(),before=neighbors();
  const trips=[];
  for(let i=0;i<2;i++){
   await click();n.getBoundingClientRect();const jobs=n.getAnimations({subtree:true}),height=jobs.find(a=>a.transitionProperty==='height');if(!height)throw Error('Missing small card height transition: '+JSON.stringify({row,i,cls:n.className,height:getComputedStyle(n).height,selected:wbD02UI.selectedProfile,focus:wbD02UI.focus,editor:Boolean(wbD02UI.editor),disabled:n.querySelector(button).disabled,live:wbD02ServiceLive(document.getElementById('d02-service')._d02ServiceView),tracks:jobs.map(a=>a.transitionProperty)}));
   const options=height.effect.getTiming();jobs.forEach(a=>a.pause());const frames=[];
   for(const t of [0,64,128,240,320]){jobs.forEach(a=>a.currentTime=t);frames.push({t,rect:rect(),neighbors:neighbors()});}
   trips.push({options,frames});jobs.forEach(a=>a.finish());await new Promise(requestAnimationFrame);n.getBoundingClientRect();
  }
  // Interrupt from the painted pose. Reversal may shorten remaining travel.
  await click();n.getBoundingClientRect();let jobs=n.getAnimations({subtree:true});jobs.forEach(a=>{a.pause();a.currentTime=90;});const interrupted=rect();
  await click();n.getBoundingClientRect();const reversed=rect();jobs=n.getAnimations({subtree:true});jobs.forEach(a=>{a.pause();a.currentTime=100;});
  const detail=n.querySelector('.d02-profile-actions,.d02-plugin-detail,.d02-call-detail'),hidden=detail?{opacity:Number(getComputedStyle(detail).opacity),visibility:getComputedStyle(detail).visibility}:null;
  jobs.forEach(a=>a.finish());await Promise.resolve();return {row,initial,before,trips,interrupted,reversed,hidden,final:rect()};
 },{row,button});
 for(const trip of result.trips){assert.equal(trip.options.duration,nativeProfile.smallMs);assert.equal(trip.options.easing,'cubic-bezier('+nativeProfile.curve.join(', ')+')');assert.equal(trip.options.delay,0);for(const f of trip.frames){assert(Math.abs(f.rect.width-result.initial.width)<.3);assert.deepEqual(f.neighbors.map(Math.round),result.before.map(Math.round));}}
 assert(Math.abs(result.interrupted.height-result.reversed.height)<.5,JSON.stringify(result));assert(Math.abs(result.final.height-expected)<.25);assert(result.hidden.opacity<.002&&result.hidden.visibility==='hidden');return result;
}
(async()=>{
 assert(process.env.DSH_TEST_BASELINE,'Provide frozen105');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 const baseline=path.resolve(process.env.DSH_TEST_BASELINE),before=await matrix(baseline),after=await matrix(root);
 for(let i=0;i<cases.length;i++){
  const old=before[i],now=after[i],ei=timing(old.enter),ni=timing(now.enter),eo=timing(old.exit),no=timing(now.exit);
  assert.deepEqual(ni.opacity,ei.opacity,'Fade entry changed: '+old.name);assert.deepEqual(no.opacity,eo.opacity,'Fade exit changed: '+old.name);
  if(no.visibility)assert(no.visibility.delay<=no.opacity.duration,'Visibility lingers: '+old.name);
 }
 records.push({fadePairs:after});pass('39 production visibility pairs retain105 fade-in and fast fade-out timing while geometry follows component roles');
 const p=await open(root);const profile=await p.evaluate(()=>({profile:DSHMotion.profile,source:DSHMotion.source,frozen:Object.isFrozen(DSHMotion)&&Object.isFrozen(DSHMotion.profile.curve),samples:Array.from({length:101},(_,i)=>DSHMotion.progress(i/100))}));
 assert.deepEqual(profile.profile,nativeProfile);assert.equal(profile.source,'native');assert(profile.frozen);assert.equal(profile.samples[0],0);assert.equal(profile.samples.at(-1),1);assert(profile.samples.every((x,i)=>x>=0&&x<=1&&(!i||x>=profile.samples[i-1])));assert(profile.samples[10]>.1);assert(profile.samples[80]>.97);records.push(profile);
 const alternate={...nativeProfile,largeMs:500,smallMs:400,curve:[.3,.7,.25,1]},custom=await open(root,alternate);
 const nativeRead=await custom.evaluate(()=>({source:DSHMotion.source,large:getComputedStyle(document.getElementById('d02Workbench')).transitionDuration,small:getComputedStyle(document.querySelector('.d02-plugin-item')).transitionDuration,curve:getComputedStyle(document.querySelector('.d02-plugin-item')).transitionTimingFunction}));
 assert.equal(nativeRead.source,'native');assert.equal(nativeRead.large,'0.5s');assert.equal(split(nativeRead.small)[0],'0.4s');assert.equal(split(nativeRead.curve)[0],'cubic-bezier(0.3, 0.7, 0.25, 1)');records.push(nativeRead);await custom.close();
 const m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'))),runtime=fs.readFileSync(path.join(root,m.frontend),'utf8').match(/<script id="dsh-motion-policy">([\s\S]*?)<\/script>/)[1];
 for(const invalid of [null,'not json',{...nativeProfile,largeMs:0},{...nativeProfile,smallMs:401},{...nativeProfile,curve:[.2,1.8,.2,1]}]){
  const fallback=await browser.newPage();await fallback.setContent('<script>window.DSHNative={getMotionProfile:()=>'+JSON.stringify(JSON.stringify(invalid))+'};</script><script>'+runtime+'</script>');
  const value=await fallback.evaluate(()=>({source:DSHMotion.source,profile:DSHMotion.profile}));assert.equal(value.source,'fallback');assert.deepEqual(value.profile,nativeProfile);await fallback.close();
 }
 pass('JVM-native profile is consumed by real CSS; changing native timing/curve changes consumers; invalid profiles use generated, frozen fallback');
 for(const to of ['token','service']){const trip=await bigTrip(p,to);assert.equal(trip.options.duration,nativeProfile.largeMs);assert.equal(trip.options.delay,0);assert.equal(trip.options.easing,'cubic-bezier('+nativeProfile.curve.join(', ')+')');for(const f of trip.frames)joined(f);const values=trip.frames.map(f=>f.tools.height),direction=Math.sign(values.at(-1)-values[0]);assert(values.every((v,i)=>!i||(v-values[i-1])*direction>=-.2));records.push(trip);await finish(p);}
 const reversal=await p.evaluate(()=>{const n=document.getElementById('d02Workbench'),read=()=>document.getElementById('d02-tools').getBoundingClientRect().height;wbD02Focus('token');n.getBoundingClientRect();n.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).forEach(a=>{a.pause();a.currentTime=120;});const before=read();wbD02Focus('service');n.getBoundingClientRect();return {before,after:read(),durations:n.getAnimations().map(a=>a.effect.getTiming().duration)};});assert(Math.abs(reversal.before-reversal.after)<.5);records.push(reversal);await finish(p);joined(await pose(p));
 pass('Both large-card directions use400ms and one curve; sampled real layouts stay joined; reversal starts at the painted pose');
 await p.evaluate(()=>{for(let i=1;i<=2;i++)wbState.profiles['motion-qa-'+i]={profileId:'motion-qa-'+i,alias:'布局示例 '+i,providerType:'deepseek',supportedModels:['demo'],scope:'credential',enabled:true,connectionState:'unverified'};wbD02UI.selectedProfile=null;wbD02RefreshService();});
 records.push(await smallTrip(p,'.d02-profile-item','.d02-profile-name',56));
 await plugins(p);records.push(await smallTrip(p,'.d02-plugin-item','.d02-plugin-name',60));
 await range(p,2);await p.locator('.d02-calls-tab').tap();await p.waitForTimeout(420);records.push(await smallTrip(p,'.d02-call-card','.d02-call-summary',56));
 pass('API, market and call cards open/close with the same320ms curve; neighbor heights and full widths stay stable; interrupted details disappear by100ms');
 await p.evaluate(()=>{wbD02Focus('service');});await finish(p);const filled=await motion(p,'open',540);await settle(p);const editor=await pose(p);joined(editor);assert(editor.fill&&editor.editor);const size=await p.evaluate(()=>({grid:document.getElementById('d02Workbench').style.getPropertyValue('--d02-layout-duration'),window:document.getElementById('d02Workbench').style.getPropertyValue('--d02-tools-size-duration')}));assert.equal(size.grid,'400ms');assert.equal(size.window,'400ms');
 await p.locator('#d02-profile-editor input[aria-label="模型 ID"]').tap();await ime(p,908);joined(await pose(p));await p.locator('.d02-service-cancel').tap();await ime(p,0);await settle(p);joined(await pose(p));records.push({editor,size});
 pass('Editor fill uses the large-card clock; accepted native IME packets and cancel/back preserve one layout owner and the bottom anchor');
 await p.evaluate(()=>{shiftPoolTrack(POOL_SLOTS.CENTER);});await p.waitForTimeout(500);
 const f01=await p.evaluate(async()=>{const n=document.getElementById('comp-F01'),out=[];for(const mode of [0,null]){setF01FunctionMode(mode);await new Promise(requestAnimationFrame);n.getBoundingClientRect();const a=n.getAnimations().find(a=>a.transitionProperty==='height');if(!a)throw Error('F01 height track missing');out.push(a.effect.getTiming());a.finish();await Promise.resolve();}return out;});
 for(const t of f01){assert.equal(t.duration,400);assert.equal(t.easing,'cubic-bezier(0.24, 0.76, 0.24, 1)');}records.push({f01});
 await p.evaluate(()=>shiftPoolTrack(POOL_SLOTS.LEFT));await p.waitForTimeout(500);const folder=await p.locator('.a04-folder-fold').first().evaluate(n=>({duration:getComputedStyle(n).transitionDuration,easing:getComputedStyle(n).transitionTimingFunction}));assert.equal(folder.duration,'0.32s');assert.equal(folder.easing,'cubic-bezier(0.24, 0.76, 0.24, 1)');records.push(folder);
 await p.evaluate(()=>setA04View('library'));await p.waitForTimeout(550);await p.evaluate(()=>{openA04Overview();});await p.waitForTimeout(50);const overview=await p.evaluate(()=>({phase:a04OverviewAnimation?.phase,tracks:a04OverviewAnimation?.animations.map(a=>({duration:a.effect.getTiming().duration,keys:Object.keys(a.effect.getKeyframes()[0])}))}));assert(overview.tracks.some(a=>a.duration===400&&a.keys.includes('transform')));await finish(p);await p.evaluate(()=>exitA04Overview(a04ActiveProjectId));await p.waitForTimeout(540);assert(await p.evaluate(()=>!a04Overview));records.push(overview);
 pass('F01 large surface, A04 folder fold and project overview consume their assigned shared roles');
 await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>{shiftPoolTrack(POOL_SLOTS.RIGHT);wbD02Focus('plugins');});await p.waitForTimeout(50);const reduced=await p.evaluate(async()=>{document.querySelector('.d02-plugin-name').click();await Promise.resolve();const n=document.querySelector('.d02-plugin-item');return {duration:getComputedStyle(n).transitionDuration,height:n.getBoundingClientRect().height,expanded:n.classList.contains('is-expanded'),animations:n.getAnimations().length};});assert.equal(reduced.duration,'0s');assert(reduced.expanded&&reduced.height>60&&reduced.animations===0);records.push(reduced);
 await p.emulateMedia({reducedMotion:'no-preference'});await p.evaluate(()=>wbD02Focus('token'));await p.waitForTimeout(650);await p.screenshot({path:path.join(output,'motion106-token.png')});await plugins(p);await p.locator('.d02-plugin-name').first().tap();await p.waitForTimeout(440);await p.screenshot({path:path.join(output,'motion106-plugin.png')});
 assert.deepEqual(errors,[]);pass('Reduced motion settles without row animation; full production pages have no script errors');
 fs.writeFileSync(path.join(root,'docs/motion106-checks.json'),JSON.stringify({version:manifest.version,passed:true,checks,records,errors,browser:await browser.version(),nativeProfileSource:'production Java compiled and executed on JVM',nativeBridge:'simulated',android:false,trajectorySampling:'real CSS/WAAPI clocks paused and sampled; not device wall-clock latency'},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>browser?.close());
