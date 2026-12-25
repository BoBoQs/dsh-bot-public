// Production HTML; real Chromium layout/transitions, simulated native97 IME.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-usage104-');fs.mkdirSync(output,{recursive:true});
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
async function hold(p,move=false,duration=490){
 const box=await p.locator('.d02-usage-title').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2,cdp=await p.context().newCDPSession(p);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:7}]});
 if(move){await p.waitForTimeout(70);await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+24,y,id:7}]});}
 await p.waitForTimeout(duration);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();await p.waitForTimeout(80);
}
const field=(p,name)=>p.locator(`.d02-usage-test input[name="${name}"]`);
async function custom(p,total){await hold(p);assert.equal(await p.locator('.d02-usage-test[open]').count(),1);await field(p,'total').fill(String(total));await p.getByRole('button',{name:'应用测试值',exact:true}).tap();await p.waitForTimeout(470);}
const usage=p=>p.evaluate(()=>{const c=document.getElementById('d02-usage'),d=c._d02UsageView.data;return {total:d.total,input:d.input.value,hit:d.hit.value,miss:d.miss.value,output:d.output.value,calls:d.calls,custom:wbD02UI.customUsage,preview:wbD02UI.previewUsage,actual:JSON.stringify(wbState.usage),buckets:d.buckets.map(b=>({total:b.total,hit:b.hit,miss:b.miss,output:b.output})),counter:[...c.querySelectorAll('.d02-counter')].map(n=>({text:n.textContent,target:n._d02CounterText,quiet:!n._d02Counter})),records:d.records.map(r=>({preview:r.previewOnly,id:r.requestId}))};});
async function lanes(p,selector,from,to){return p.evaluate(({selector,from,to})=>{
 const e=document.querySelector(selector),format=e.classList.contains('d02-number')?wbD02ExactToken:wbD02Token;
 wbD02SetCounter(e,from,false,format);wbD02SetCounter(e,to,true,format);const job=e._d02Counter;const assertJob=Boolean(job);
 if(!job)return {job:false};e.getBoundingClientRect();const animations=e.getAnimations({subtree:true}),seek=t=>animations.forEach(a=>{a.pause();a.currentTime=t===0?0:Number(a.effect.getTiming().delay)+t;});
 seek(0);const start=wbD02ReadCounter(e),rows=[];let index=0;
 for(const cell of job.cells){if(!/^d\d+$/.test(cell.lane||''))continue;const lane=index++;if(!cell.reel)continue;const at=cell.direction===-1?cell.values.length-1:0,node=cell.reel.children[at];rows.push({lane,direction:cell.direction,node,y:node.getBoundingClientRect().top});}
 seek(125);const motion=rows.map(r=>({lane:r.lane,direction:r.direction,dy:r.node.getBoundingClientRect().top-r.y}));seek(340);const end=wbD02ReadCounter(e),full=job.cells.some(c=>c.full);job.finish();return {job:assertJob,start,end,text:e.textContent,target:format(to),full,motion};
 },{selector,from,to});}
(async()=>{
 assert(process.env.DSH_TEST_BASELINE,'Provide frozen103');browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 const old=await open(path.resolve(process.env.DSH_TEST_BASELINE)),p=await open(root);await range(p,2);await range(old,2);
 const initial=await usage(p);assert.equal(initial.total,53760);const actual=initial.actual;
 const selectors=['.d02-number','.d02-stat.input strong','.d02-stat.output strong','.d02-category.hit strong','.d02-category.miss strong','.d02-category.output strong'];
 for(const selector of selectors)for(const [from,to] of [[12984,98421],[98421,12984],[8680,11760],[11760,8680],[999,1000],[10000,9999],[99999,100000],[999000,100000000]]){
  const state=await lanes(p,selector,from,to);assert(state.job&&!state.full,JSON.stringify(state));assert(state.motion.length);for(const r of state.motion)assert(r.lane%2===0?r.dy<-.1:r.dy>.1,JSON.stringify({selector,state}));assert.equal(state.text,state.target);assert.equal(state.end,state.target);records.push({selector,from,to,...state});
 }
 pass('All six counters, including exact total, alternate real digit tracks in both directions across grouping, digit-count, decimal and compact-unit changes');
 const interrupted=await p.evaluate(()=>{
  const e=document.querySelector('.d02-number');wbD02SetCounter(e,9999,false,wbD02ExactToken);wbD02SetCounter(e,10000,true,wbD02ExactToken);e.getBoundingClientRect();e.getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=Number(a.effect.getTiming().delay)+90;});
  const width=()=>[...e.children].reduce((s,n)=>s+n.getBoundingClientRect().width,0),before=width(),visible=wbD02ReadCounter(e),old=e._d02Counter;wbD02SetCounter(e,8680,true,wbD02ExactToken);const latest=e._d02Counter;e.getBoundingClientRect();e.getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=0;});const after=width(),read=wbD02ReadCounter(e);old.finish();const guarded=e._d02Counter===latest;latest.finish();return {before,after,visible,read,guarded,text:e.textContent};
 });assert.equal(interrupted.visible,interrupted.read);assert(Math.abs(interrupted.before-interrupted.after)<1);assert(interrupted.guarded);assert.equal(interrupted.text,'8,680');records.push(interrupted);
 await p.evaluate(()=>wbD02RefreshUsage(document.getElementById('d02-usage')));await p.waitForTimeout(450);
 for(const index of [0,2,1,0,2,1]){await p.locator('.d02-range button').nth(index).tap();await p.waitForTimeout(50);}await p.waitForTimeout(460);
 const rapid=await usage(p);assert(rapid.counter.every(n=>n.quiet&&n.target===n.text));assert.equal(rapid.actual,actual);assert.equal(rapid.total,39680);records.push(rapid);
 pass('Interrupted total preserves visible digits and lane widths; rapid date taps settle every counter without stale callbacks or data writes');
 await hold(p,true);assert.equal(await p.locator('.d02-usage-test').count(),0);assert.equal((await usage(p)).preview,true);
 await hold(p,false,140);assert.equal(await p.locator('.d02-usage-test').count(),0);assert.equal((await usage(p)).preview,false);await p.locator('.d02-usage-title').tap();await p.waitForTimeout(470);
 await hold(p);assert.equal(await p.locator('.d02-usage-test[open]').count(),1);assert.equal((await usage(p)).preview,true);
 for(const [key,value] of [['hit','40'],['miss','35'],['output','25']])await field(p,key).fill(value);
 assert.equal(await field(p,'total').inputValue(),'100');assert((await p.locator('.d02-usage-test').textContent()).includes('输入 75 ＋ 输出 25 ＝ 总量 100'));
 await p.screenshot({path:path.join(output,'custom104-dialog.png')});await p.getByRole('button',{name:'应用测试值',exact:true}).tap();await p.waitForTimeout(470);
 let state=await usage(p);assert.deepEqual([state.total,state.input,state.hit,state.miss,state.output,state.calls],[100,75,40,35,25,1]);assert.deepEqual(state.buckets.filter(b=>b.total).map(b=>[b.hit,b.miss,b.output]),[[40,35,25]]);assert.equal(state.actual,actual);assert(state.records.every(r=>r.preview));records.push(state);
 pass('Real touch long press opens once without short-click toggle; movement cancels; custom category edits link total/input, chart and preview call through the original statistics');
 await hold(p);await field(p,'total').fill('1001');assert.deepEqual(await p.locator('.d02-usage-test input').evaluateAll(ns=>ns.map(n=>n.value)),['1001','401','350','250']);await p.getByRole('button',{name:'应用测试值',exact:true}).tap();await p.waitForTimeout(470);assert.equal((await usage(p)).total,1001);
 await hold(p);for(const value of ['-1','1.5','','9007199254740992']){await field(p,'total').fill(value);assert(await p.getByRole('button',{name:'应用测试值',exact:true}).isDisabled());assert.equal((await usage(p)).total,1001);}
 await field(p,'total').fill('9007199254740991');assert(!(await p.getByRole('button',{name:'应用测试值',exact:true}).isDisabled()));const shares=await p.locator('.d02-usage-test input').evaluateAll(ns=>ns.slice(1).map(n=>n.value));assert.equal(shares.reduce((s,n)=>s+BigInt(n),0n),9007199254740991n);
 await field(p,'hit').fill('9007199254740991');await field(p,'miss').fill('1');assert(await p.getByRole('button',{name:'应用测试值',exact:true}).isDisabled());await p.getByRole('button',{name:'取消',exact:true}).tap();assert.equal((await usage(p)).total,1001);
 await custom(p,0);state=await usage(p);assert.deepEqual([state.total,state.hit,state.miss,state.output],[0,0,0,0]);await custom(p,128);state=await usage(p);assert.deepEqual([state.hit,state.miss,state.output],[72,28,28]);records.push({shares,zeroAndRestart:state});
 pass('Total edits conserve integer proportions exactly; zero can restart; invalid, fractional, empty and overflowing totals cannot apply; cancel preserves the prior test');
 for(const viewport of [{width:393,height:873},{width:360,height:760},{width:320,height:640}]){
  await p.setViewportSize(viewport);await p.waitForTimeout(250);await custom(p,9007199254740991);
  const fit=await p.locator('.d02-number').evaluate(n=>{const range=document.createRange();range.selectNodeContents(n);const b=n.parentElement.getBoundingClientRect(),r=range.getBoundingClientRect();return {font:getComputedStyle(n).fontSize,text:n.textContent,width:r.width,available:b.width,bottom:r.bottom,boxBottom:b.bottom};});assert(fit.width<=fit.available+.7,JSON.stringify({viewport,fit}));assert.equal(fit.text,'9,007,199,254,740,991');
  const slots=await p.locator('.d02-stat .d02-counter,.d02-category .d02-counter,.d02-y-axis > span').evaluateAll(ns=>ns.map(n=>{const r=document.createRange();r.selectNodeContents(n);return {text:n.textContent,width:r.getBoundingClientRect().width,available:n.classList.contains('d02-counter')?n.clientWidth:n.parentElement.clientWidth};}));assert(slots.every(n=>n.width<=n.available+.7),JSON.stringify({viewport,slots}));records.push({viewport,fit,slots});await p.screenshot({path:path.join(output,`custom104-large-${viewport.width}.png`)});
 }
 await p.setViewportSize({width:393,height:873});await hold(p);await field(p,'output').tap();await ime(p,908);
 const modal=await p.locator('.d02-usage-test').evaluate(n=>({r:n.getBoundingClientRect().toJSON(),scroll:n.scrollHeight,client:n.clientHeight,available:imeBaselineHeight-imeOcclusionMotion.value}));assert(modal.r.bottom<=modal.available-10,JSON.stringify(modal));await p.screenshot({path:path.join(output,'custom104-ime.png')});await p.keyboard.press('Escape');await ime(p,0);assert.equal(await p.locator('.d02-usage-test').count(),0);records.push(modal);
 pass('Maximum safe total fits three phone widths; custom dialog follows the existing native IME geometry and scrolls within the remaining space');
 await hold(p);await p.getByRole('button',{name:'示例数值',exact:true}).tap();await p.waitForTimeout(470);await range(p,2);await p.locator('.d02-calls-tab').tap();await p.waitForTimeout(350);
 await old.locator('.d02-calls-tab').tap();await old.waitForTimeout(350);
 const closed=await p.locator('.d02-call-card').evaluateAll(ns=>ns.map(n=>({r:n.getBoundingClientRect().toJSON(),width:n.parentElement.clientWidth,font:getComputedStyle(n.querySelector('strong')).fontSize,shadow:getComputedStyle(n).boxShadow}))),previous=await old.locator('.d02-call-card').evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().toJSON()));
 assert.equal(closed.length,7);for(let i=0;i<closed.length;i++){assert(Math.abs(closed[i].r.width-closed[i].width)<.2);assert(Math.abs(closed[i].r.height-56)<.2);assert(Math.abs(closed[i].r.width-previous[i].width-16)<.3);assert(closed[i].r.height<previous[i].height-10);assert(visibleShadow(closed[i].shadow));}
 await p.screenshot({path:path.join(output,'custom104-short-full-width-calls.png')});
 const frames=await p.evaluate(async()=>{const list=document.querySelector('.d02-call-list'),out=[],start=performance.now();list.scrollTop=0;list.querySelector('button').click();while(performance.now()-start<500){await new Promise(requestAnimationFrame);out.push([...list.children].slice(0,4).map(n=>({r:n.getBoundingClientRect().toJSON(),font:getComputedStyle(n.querySelector('strong')).fontSize})));}return out;});
 assert(Math.abs(frames.at(-1)[0].r.height-116)<.3);for(const f of frames)for(let i=1;i<f.length;i++){assert(Math.abs(f[i].r.height-56)<.2);assert.equal(f[i].font,closed[i].font);assert(f[i].r.top>=f[i-1].r.bottom+5.7);}assert(frames.some(f=>f[0].r.height>57&&f[0].r.height<115));
 await p.locator('.d02-call-summary').first().tap();await p.waitForTimeout(380);assert(await p.locator('.d02-call-card').evaluateAll(ns=>ns.every(n=>Math.abs(n.getBoundingClientRect().height-56)<.2)));records.push({closed,previous,frames});
 pass('Call rows restore full width and reduce to56px; one grows to116px while neighbors keep size/font, move continuously and return without compression');
 await range(p,1);await range(old,1);
 const geometry=await p.evaluate(()=>{const v=document.getElementById('d02-usage')._d02UsageView,m=v.svg.getScreenCTM();return {axis:v.axis.map(n=>n.textContent),bars:v.groups.map(g=>{const clip=g.querySelector('clipPath rect');return {height:Number(clip.getAttribute('height')),y:Number(clip.getAttribute('y')),parts:[...g.querySelectorAll('.d02-bar-stack rect')].map(n=>({key:n.dataset.part,height:Number(n.getAttribute('height')),y:Number(n.getAttribute('y')),shape:n.getAttribute('shape-rendering')})),joins:[...g.querySelectorAll('[data-boundary]')].map(n=>({x:m.e+(Number(n.getAttribute('x1'))+Number(n.getAttribute('x2')))/2*m.a,y:m.f+Number(n.getAttribute('y1'))*m.d}))};})};});
 const before=await old.evaluate(()=>document.getElementById('d02-usage')._d02UsageView.groups.map(g=>{const n=g.querySelector('clipPath rect');return {height:Number(n.getAttribute('height')),y:Number(n.getAttribute('y'))};}));for(let i=0;i<before.length;i++){assert.equal(geometry.bars[i].height,before[i].height);assert.equal(geometry.bars[i].y,before[i].y);assert(geometry.bars[i].parts.every(n=>n.shape==='crispEdges'));}assert.equal(new Set(geometry.axis).size,6);
 const shot=PNG.sync.read(await p.screenshot()),prior=PNG.sync.read(await old.screenshot()),scale=shot.width/393,joins=[];
 for(const b of geometry.bars)for(const j of b.joins){const x=Math.round(j.x*scale),y=Math.round(j.y*scale),sample=[];for(let k=-4;k<=4;k++){const at=((y+k)*shot.width+x)*4,idx=((y+k)*prior.width+x)*4;sample.push({offset:k,rgb:[...shot.data.slice(at,at+3)],before:[...prior.data.slice(idx,idx+3)]});}const clear=sample.filter(v=>v.rgb[0]>210&&v.rgb[1]>225&&v.rgb[2]>230).length;assert(clear>=1&&clear<=3,JSON.stringify({j,sample}));joins.push({j,sample});}
 assert(joins.length>=4);await p.screenshot({path:path.join(output,'custom104-clear-stack-boundaries.png')});await old.screenshot({path:path.join(output,'before103-stack-boundaries.png')});records.push({geometry,joins});
 pass('Real pixels show thin crisp internal dividers in all nonempty stacks; exact segment heights, bar totals, axes and outer micro-rounded rectangles remain unchanged');
 await hold(p);await p.getByRole('button',{name:'退出测试',exact:true}).tap();await p.waitForTimeout(450);state=await usage(p);assert(!state.preview&&!state.custom);assert.equal(state.total,null);assert.equal(state.actual,actual);
 await p.locator('.d02-usage-title').focus();await p.keyboard.press('Shift+F10');assert.equal(await p.locator('.d02-usage-test[open]').count(),1);await p.keyboard.press('Escape');
 await p.emulateMedia({reducedMotion:'reduce'});const reduced=await p.evaluate(()=>{const e=document.querySelector('.d02-number');wbD02SetCounter(e,12345,false,wbD02ExactToken);wbD02SetCounter(e,56789,true,wbD02ExactToken);return {text:e.textContent,quiet:!e._d02Counter,animations:e.getAnimations({subtree:true}).length};});assert.deepEqual(reduced,{text:'56,789',quiet:true,animations:0});await p.emulateMedia({reducedMotion:'no-preference'});
 await plugins(p);await p.locator('.d02-plugin-name').first().tap();await p.waitForTimeout(440);assert((await pluginPose(p)).rows.slice(1).every(row=>Math.abs(row.rect.height-60)<.2));await p.evaluate(()=>wbD02Focus('service'));await p.locator('.d02-service-primary').tap();await settle(p);joined(await pose(p));await p.locator('#d02-profile-editor input[aria-label="模型 ID"]').tap();await ime(p,908);joined(await pose(p));await p.locator('.d02-service-cancel').tap();await ime(p,0);await settle(p);joined(await pose(p));
 pass('Exit restores actual usage; keyboard access, reduced motion, extension neighbor sizes and API-fill/return with simulated native IME retain their behavior');
 const reset=await p.evaluate(()=>{const session=getActiveSession(),before=session.folderId;wbD02UI.customUsage={hit:1,miss:2,output:3};wbD02UI.previewUsage=true;session.folderId='qa104-other';renderD02Page();const reset=!wbD02UI.customUsage&&!wbD02UI.previewUsage;session.folderId=before;renderD02Page();return reset;});assert(reset);await p.reload();await p.waitForTimeout(300);assert(await p.evaluate(()=>!wbD02UI.customUsage&&!wbD02UI.previewUsage));pass('Workspace change and page reload clear custom tests; no preview state is restored');
 assert.deepEqual(errors,[]);pass('No page script errors');
 fs.writeFileSync(path.join(root,'docs/usage104-checks.json'),JSON.stringify({version:manifest.version,passed:true,checks,records,errors,browser:await browser.version(),nativeBridge:'simulated',android:false},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();});
