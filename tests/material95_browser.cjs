// Real UI rendering/input checks. Software GPU and simulated APK72 IME.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'))),html=fs.readFileSync(path.join(root,m.frontend),'utf8');
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh95-'),checks=[],records=[],errors=[];
let browser;const pass=name=>{checks.push(name);console.log('PASS',name)};
async function open(cpu,body=html){
 const p=await browser.newPage({viewport:{width:393,height:873},deviceScaleFactor:1,isMobile:true,hasTouch:true});p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(cpu=>{window.__DSH_PRISM_OPTIONS__={forceCanvas:cpu,cpuScale:1};window.__qaWorkerCount=0;const W=window.Worker;window.Worker=new Proxy(W,{construct(t,a,n){window.__qaWorkerCount++;return Reflect.construct(t,a,n)}});window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.72',frontendInApk:true,windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true})};},cpu);
 await p.route('http://127.0.0.1:8765/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({body,contentType:'text/html'}):r.fulfill({status:503,body:'{}',contentType:'application/json'}));
 await p.goto('http://127.0.0.1:8765/');return p;
}
async function settle(p){await p.waitForFunction(()=>!DSHGlass.diagnostics().pending&&!DSHGlass.diagnostics().v128Pending,{},{timeout:45000});await p.waitForTimeout(120);}
async function scene(p,color){await p.evaluate(color=>DSHGlass.setBackgroundRenderer((c,w,h)=>{c.fillStyle=color;c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='20px sans-serif';for(let y=140;y<h;y+=32)c.fillText('BACKGROUND 0123456789',5,y);}),color);await settle(p);}
async function fixture(p){await p.addStyleTag({content:'#app{visibility:hidden!important}'});await p.evaluate(()=>{
 const host=document.createElement('div');host.id='material95-fixture';host.style.cssText='position:fixed;inset:0;z-index:30000';
 for(const [id,kind,top,w,h] of [['qa-small','inset',95,120,36],['qa-large','card',180,324,90],['qa-input','input',340,324,66]]){
  const el=document.createElement(kind==='input'?'input':'div');el.id=id;el.style.cssText=`position:absolute;left:25px;top:${top}px;width:${w}px;height:${h}px;border-radius:18px;box-sizing:border-box;color:#fff`;
  if(kind==='input')el.value='original input';else el.textContent='OWN FOREGROUND';host.append(el);
 }document.body.append(host);for(const [id,kind]of [['qa-small','inset'],['qa-large','card'],['qa-input','input']])DSHGlass.registerSurface(document.getElementById(id),{kind});DSHGlass.reconcile(host);
 });await settle(p);}
async function pixels(p){return p.evaluate(()=>['qa-small','qa-large','qa-input'].map(id=>{const i=DSHGlass.items.get(document.getElementById(id));return {id,material:i.material,w:i.canvas.width,h:i.canvas.height,data:Array.from(i.ctx.getImageData(0,0,i.canvas.width,i.canvas.height).data),sampled:!!i.backCache};}));}
const center=i=>{const n=(Math.floor(i.h/2)*i.w+Math.floor(i.w/2))*4;return i.data.slice(n,n+4)};
(async()=>{
 fs.mkdirSync(output,{recursive:true});browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const rendered=[];
 for(const cpu of [false,true]){
  const p=await open(cpu);await settle(p);await fixture(p);await scene(p,'#148f45');const a=await pixels(p);await scene(p,'#cb2639');const b=await pixels(p);
  assert.deepEqual(a,b,'A card or input sampled the backdrop');assert(a.every(i=>i.material==='matte'&&center(i)[3]===255&&!i.sampled));
  assert.equal(await p.evaluate(()=>window.__qaWorkerCount),0);assert.equal(await p.locator('#dsh-prism-v128-worker').count(),0);
  const beforeSize=await p.locator('#qa-large').boundingBox();await p.locator('#qa-large').evaluate(el=>{el.style.width='210px';el.style.height='46px'});await settle(p);const afterSize=await p.locator('#qa-large').boundingBox();assert(afterSize.width<beforeSize.width&&afterSize.height<beforeSize.height);
  await p.locator('#qa-input').tap();await p.locator('#qa-input').fill('input focus and selection');await p.evaluate(()=>document.getElementById('qa-input').setSelectionRange(2,7));
  assert.deepEqual(await p.evaluate(()=>{const e=document.getElementById('qa-input');return [document.activeElement===e,e.value,e.selectionStart,e.selectionEnd]}),[true,'input focus and selection',2,7]);
  assert.equal(await p.locator('#qa-large').textContent(),'OWN FOREGROUND');assert.equal(await p.locator('#qa-large').evaluate(e=>getComputedStyle(e).filter),'none');
  await p.waitForTimeout(1000);await settle(p);const idle=await p.evaluate(()=>DSHGlass.diagnostics());await p.waitForTimeout(350);const after=await p.evaluate(()=>DSHGlass.diagnostics());assert.equal(after.frames,idle.frames);assert.deepEqual(after.errors,[]);
  rendered.push(a.map(center));records.push({cpu,centers:a.map(i=>({id:i.id,rgba:center(i)})),idle:after});await p.screenshot({path:path.join(output,cpu?'cpu-fixture.png':'gpu-fixture.png')});
  await p.evaluate(()=>DSHGlass.destroy());assert.equal(await p.locator('.prism-card-paint').count(),0);await p.close();pass((cpu?'CPU':'GPU')+': small/large/input surfaces opaque and scene-independent; no card worker/sampling; resize, original input, idle and cleanup');
 }
 assert.deepEqual(rendered[0],rendered[1]);pass('GPU and CPU card center colors match exactly');
 const p=await open(false);await p.evaluate(()=>{jumpToStep(3);shiftPoolTrack(1)});await settle(p);
 const scope=await p.evaluate(()=>[...DSHGlass.items.values()].filter(i=>DSHGlass.geometry(i)).map(i=>({id:i.el.id,cls:i.el.className,mat:i.material})));
 assert(scope.some(i=>i.cls.includes('d02-card')));assert(scope.every(i=>i.mat==='matte'||i.mat==='liquid'));
 await p.screenshot({path:path.join(output,'actual-d02.png')});await p.evaluate(()=>wbD02Focus('plugins'));await settle(p);await p.locator('.d02-search').fill('搜索');assert.equal(await p.locator('.d02-search').inputValue(),'搜索');assert.equal(await p.locator('.d02-search').getAttribute('data-dsh-material'),'matte');
 await p.evaluate(()=>shiftPoolTrack(-1));await settle(p);assert.equal(await p.locator('.a04-section').first().getAttribute('data-dsh-material'),'matte');assert.equal(await p.locator('.a04-search-shell').getAttribute('data-dsh-material'),'matte');await p.screenshot({path:path.join(output,'actual-a04.png')});
 await p.evaluate(()=>shiftPoolTrack(0));await settle(p);assert.equal(await p.locator('#comp-F01').getAttribute('data-dsh-material'),'matte');await p.locator('#chatRealInput').tap();await p.locator('#chatRealInput').fill('原输入节点和光标');
 const ime=await p.evaluate(()=>{chatRealInput.setSelectionRange(2,4);__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:0,overlapPx:0,safeTopPx:84,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,animationStartMs:0,animationDurationMs:0,animationFraction:1,visible:false,animating:false,nativeTimeMs:performance.now()});const a=compE01.getBoundingClientRect();return [70,200,300,160,0].map(h=>{const ok=__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:h*1080/393,overlapPx:h*1080/393,safeTopPx:84,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,animationStartMs:0,animationDurationMs:0,animationFraction:1,visible:h>0,animating:h>0,nativeTimeMs:performance.now()});const b=compE01.getBoundingClientRect();return {ok,focus:document.activeElement===chatRealInput,value:chatRealInput.value,start:chatRealInput.selectionStart,end:chatRealInput.selectionEnd,width:b.width,height:b.height,originalWidth:a.width,originalHeight:a.height}})});
 assert(ime.every(s=>s.ok&&s.focus&&s.value==='原输入节点和光标'&&s.start===2&&s.end===4&&Math.abs(s.width-s.originalWidth)<.1&&Math.abs(s.height-s.originalHeight)<.1));
 await p.screenshot({path:path.join(output,'actual-chat.png')});assert.equal(await p.evaluate(()=>window.__qaWorkerCount),0);assert.deepEqual(await p.evaluate(()=>DSHGlass.diagnostics().errors),[]);records.push({scope,ime});pass('Actual D02/A04/F01 solid surfaces, plugin search, original caret and simulated native IME');
 if(process.env.DSH_BASELINE_HTML){const base=await open(false,fs.readFileSync(process.env.DSH_BASELINE_HTML,'utf8'));await base.evaluate(()=>{jumpToStep(3);shiftPoolTrack(1)});await settle(base);await base.screenshot({path:path.join(output,'baseline94-d02.png')});await base.close();pass('Matched-position 94/95 D02 screenshots captured for visual inspection');}
 await p.close();assert.deepEqual(errors,[]);fs.writeFileSync(path.join(root,'docs/material95-checks.json'),JSON.stringify({version:m.version,passed:true,checks,records,errors,android:false,limitations:'Chrome145 software GPU and simulated APK72 IME; Android device appearance and frame rate untested.'},null,2));console.log(JSON.stringify({passed:true,checks:checks.length,output}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close()});
