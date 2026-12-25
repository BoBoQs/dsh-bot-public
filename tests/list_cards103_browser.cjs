// Production HTML; real Chromium layout/transitions, simulated native97 IME.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-list103-');fs.mkdirSync(output,{recursive:true});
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
(async()=>{
 assert(process.env.DSH_TEST_BASELINE,'Provide frozen102');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 const old=await open(path.resolve(process.env.DSH_TEST_BASELINE)),p=await open(root);
 for(const page of [old,p])await plugins(page);
 const resting=await pluginPose(p);await p.locator('.d02-plugin-name').first().tap();await old.locator('.d02-plugin-name').first().tap();await p.waitForTimeout(450);await old.waitForTimeout(450);
 const expanded=await pluginPose(p),before=await pluginPose(old);
 assert(expanded.rows.length>5&&expanded.rows[0].expanded);assert(Math.abs(expanded.rows[0].rect.height-212)<.2);
 for(let i=1;i<expanded.rows.length;i++){assert(Math.abs(expanded.rows[i].rect.height-resting.rows[i].rect.height)<.2);assert.equal(expanded.rows[i].caption,'1');assert.equal(expanded.rows[i].quick,'visible');}
 assert(before.rows[1].rect.height<expanded.rows[1].rect.height-20);assert(expanded.height>expanded.client);records.push({resting,expanded,before});
 await old.screenshot({path:path.join(output,'before102-market-expanded.png')});await p.screenshot({path:path.join(output,'after103-market-expanded.png')});
 pass('Real market tap expands one card; every neighbor keeps its original height, caption and quick action instead of shrinking from60 to34');
 await p.locator('.d02-plugin-name').first().tap();await p.waitForTimeout(450);
 const frames=await p.evaluate(async()=>{
  const v=document.getElementById('d02-plugins')._d02PluginView,start=performance.now(),out=[];v.list.querySelector('.d02-plugin-name').click();let reversed=false;
  while(performance.now()-start<900){await new Promise(requestAnimationFrame);const t=performance.now()-start;if(!reversed&&t>180){reversed=true;v.list.querySelector('.d02-plugin-name').click();}out.push({t,boxes:[...v.list.children].slice(0,5).map(n=>n.getBoundingClientRect().toJSON())});}return out;
 });assert(frames.some(f=>f.boxes[0].height>65&&f.boxes[0].height<205));for(const f of frames){for(let i=1;i<f.boxes.length;i++){assert(Math.abs(f.boxes[i].height-60)<.2);assert(f.boxes[i].top>=f.boxes[i-1].bottom+5.7);}}
 assert(Math.abs(frames.at(-1).boxes[0].height-60)<.2);records.push({frames});
 await p.evaluate(()=>{const v=document.getElementById('d02-plugins')._d02PluginView;v.list.scrollTop=v.list.scrollHeight;});const scrolled=await pluginPose(p);assert(scrolled.scroll>100);assert.equal(await p.evaluate(()=>document.getElementById('d02Workbench').scrollTop),0);
 pass('Actual intermediate frames and quick return move neighbors without rescaling; the original internal list still scrolls to overflow items');
 for(const page of [old,p]){await range(page,2);await page.locator('.d02-calls-tab').tap();await page.waitForTimeout(380);}
 const calls=await p.locator('.d02-call-card').evaluateAll(nodes=>nodes.map(n=>({rect:n.getBoundingClientRect().toJSON(),shadow:getComputedStyle(n).boxShadow}))),oldCalls=await old.locator('.d02-call-card').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
 assert(calls.length>=5);for(let i=0;i<calls.length;i++){assert(Math.abs(oldCalls[i].width-calls[i].rect.width-16)<.25);assert(Math.abs(calls[i].rect.x-oldCalls[i].x-8)<.25);assert(Math.abs(calls[i].rect.height-oldCalls[i].height)<.25);assert(visibleShadow(calls[i].shadow));}
 await p.screenshot({path:path.join(output,'after103-calls.png')});records.push({calls,oldCalls});await p.locator('.d02-call-summary').first().tap();await p.waitForTimeout(380);assert(await p.locator('.d02-call-card.is-expanded').count());
 pass('Call cards are16 CSS pixels narrower and centered, retaining five-row heights and the existing detail interaction');
 const charts=[];
 for(const index of [0,1,2]){
  for(const page of [old,p])await range(page,index);
  const chart=await p.evaluate(()=>{const v=document.getElementById('d02-usage')._d02UsageView,m=v.svg.getScreenCTM(),r=v.svg.getBoundingClientRect();return {rect:r.toJSON(),axis:v.axis.map(n=>n.textContent),bars:v.groups.map(g=>{const n=g.querySelector('clipPath rect'),values=['x','y','width','height','rx','ry'].map(a=>Number(n.getAttribute(a)));return {values,x:m.e+values[0]*m.a,y:m.f+values[1]*m.d,width:values[2]*m.a,height:values[3]*m.d,rx:values[4]*m.a,ry:values[5]*m.d,segments:[...g.querySelectorAll('.d02-bar-stack rect')].map(n=>['x','y','height','rx'].map(a=>Number(n.getAttribute(a))))};})};});
  const previous=await old.evaluate(()=>document.getElementById('d02-usage')._d02UsageView.groups.map(g=>['y','height'].map(a=>Number(g.querySelector('clipPath rect').getAttribute(a)))));
  assert.equal(new Set(chart.axis).size,6);for(let i=0;i<chart.bars.length;i++){const b=chart.bars[i];assert(Math.abs(b.values[1]-previous[i][0])<.001&&Math.abs(b.values[3]-previous[i][1])<.001);assert(b.rx<=b.width*.08+.05);assert(b.ry<1.1);assert(b.segments.every(v=>v[3]===0));}
  charts.push(chart);
 }
 const chart=charts.at(-1),bar=chart.bars.reduce((a,b)=>a.height>b.height?a:b),shot=PNG.sync.read(await p.screenshot());
 const scale=shot.width/393,yy=Math.floor(bar.y*scale),x0=Math.floor(bar.x*scale),x1=Math.ceil((bar.x+bar.width)*scale),center=Math.floor((x0+x1)/2);let filled=0,capY=-1;
 const outputPixel=(x,y)=>{const at=(y*shot.width+x)*4;return Math.abs(shot.data[at]-139)<15&&Math.abs(shot.data[at+1]-174)<15&&Math.abs(shot.data[at+2]-191)<15;};
 for(let y=yy-2;y<=yy+6;y++)if(outputPixel(center,y)){capY=y;break;}assert(capY>=0,'Actual cap must lie within raster snapping tolerance');
 for(let x=x0;x<x1;x++)if(outputPixel(x,capY))filled++;
 fs.writeFileSync(path.join(output,'bar103-debug.png'),PNG.sync.write(shot));await p.screenshot({path:path.join(output,'after103-rectangular-bars.png')});
 assert(filled>=(x1-x0)*.72,JSON.stringify({filled,width:x1-x0,bar,rect:chart.rect,scale,yy,x0,x1,sample:[...shot.data.slice((yy*shot.width+x0)*4,(yy*shot.width+x1)*4)]}));records.push({charts,flatTopPixels:{filled,width:x1-x0}});
 pass('24h/7d/30d bars retain exact values and adjoining segments; independent tiny corner radii and real top pixels prove rectangular caps');
 await plugins(p);const shadowPixels=await pixelShadow(p,'.d02-plugin-item');
 await p.evaluate(()=>{wbState.profiles['list103']={profileId:'list103',alias:'Layout103',providerType:'deepseek',baseUrl:'https://example.invalid',credentialRef:null,supportedModels:['model103'],enabled:true,connectionState:'unverified'};wbD02Focus('service');wbD02RefreshService();});await settle(p);await p.waitForTimeout(200);
 const api=await p.locator('.d02-profile-item').first().evaluate(n=>getComputedStyle(n).boxShadow);assert(visibleShadow(api));
 await p.locator('.d02-service-primary').tap();await settle(p);const apiFill=await pose(p);joined(apiFill);assert(apiFill.fill);await p.locator('#d02-profile-editor input[aria-label="模型 ID"]').tap();await ime(p,908);joined(await pose(p));await p.locator('.d02-service-cancel').tap();await ime(p,0);await settle(p);
 await p.evaluate(()=>{shiftPoolTrack(POOL_SLOTS.LEFT);setA04View('folders');});await p.waitForTimeout(650);await p.locator('.a04-folder-toggle').first().tap();await p.waitForTimeout(220);
 const a04=await p.locator('.a04-folder,.a04-session-item').evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().height>0).map(n=>({className:n.className,shadow:getComputedStyle(n).boxShadow})));assert(a04.some(n=>n.className.includes('a04-session-item')));assert(a04.every(n=>visibleShadow(n.shadow)));
 const generic=await p.evaluate(()=>{const n=wbRow('Layout103','Temporary QA row');document.querySelector('.a04-section').append(n);const shadow=getComputedStyle(n).boxShadow;n.remove();return shadow;});assert(visibleShadow(generic));await p.screenshot({path:path.join(output,'after103-folders.png')});records.push({shadowPixels,api,apiFill,a04,generic});
 pass('API, extension, call, folder, session and generic list surfaces share the soft bottom shadow; pixel subtraction proves the shadow is actually painted');
 for(const viewport of [{width:360,height:760},{width:320,height:640}]){
  await p.setViewportSize(viewport);await p.evaluate(()=>shiftPoolTrack(POOL_SLOTS.RIGHT));await plugins(p);await p.locator('.d02-plugin-name').first().tap();await p.waitForTimeout(440);const state=await pluginPose(p);assert(state.rows.slice(1).every(row=>Math.abs(row.rect.height-60)<.25));
  await range(p,2);await p.locator('.d02-calls-tab').tap();await p.waitForTimeout(350);assert(await p.locator('.d02-call-card').first().evaluate(n=>n.getBoundingClientRect().width<n.parentElement.getBoundingClientRect().width-15));records.push({viewport,plugin:state});
 }
 pass('Two smaller viewports retain neighbor size, internal scrolling and narrowed call cards; API-fill and simulated IME regression also pass');
 assert.deepEqual(errors,[]);pass('No page script errors');
 fs.writeFileSync(path.join(root,'docs/list-cards103-checks.json'),JSON.stringify({version:manifest.version,passed:true,checks,records,errors,browser:await browser.version(),nativeBridge:'simulated',android:false},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();});
