// Actual signed-UI source, real Chromium rendering and input, software GPU.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'))),html=fs.readFileSync(path.join(root,m.frontend),'utf8');
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh94-'),checks=[],records=[],errors=[];
let browser;const pass=name=>{checks.push(name);console.log('PASS',name)};
async function open(cpu){
 const p=await browser.newPage({viewport:{width:393,height:873},deviceScaleFactor:1,isMobile:true,hasTouch:true});p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(cpu=>{window.__DSH_PRISM_OPTIONS__={forceCanvas:cpu,cpuScale:1};window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.72',frontendInApk:true,windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true})};},cpu);
 await p.route('http://127.0.0.1:8765/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({body:html,contentType:'text/html'}):r.fulfill({status:503,body:'{}',contentType:'application/json'}));
 await p.goto('http://127.0.0.1:8765/');return p;
}
async function settle(p){await p.waitForFunction(()=>!DSHGlass.diagnostics().pending&&!DSHGlass.diagnostics().v128Pending,{},{timeout:45000});await p.waitForTimeout(120);}
async function scene(p,color){await p.evaluate(color=>DSHGlass.setBackgroundRenderer((c,w,h)=>{c.fillStyle=color;c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='20px sans-serif';for(let y=140;y<h;y+=32)c.fillText('BACKGROUND 0123456789',5,y);}),color);await settle(p);}
async function fixture(p){await p.addStyleTag({content:'#app{visibility:hidden!important}'});await p.evaluate(()=>{
 const host=document.createElement('div');host.id='material94-fixture';host.style.cssText='position:fixed;inset:0;z-index:30000';
 const small=document.createElement('div');small.id='qa-small';small.className='a04-session-item';small.style.cssText='position:absolute;left:22px;top:95px;width:120px;height:36px;border-radius:10px';small.textContent='SMALL';
 const card=document.createElement('div');card.id='qa-large';card.style.cssText='position:absolute;left:25px;top:180px;width:324px;height:66px;border-radius:18px;color:#fff';card.textContent='OWN FOREGROUND';
 const input=document.createElement('input');input.id='qa-input';input.style.cssText='position:absolute;left:25px;top:340px;width:324px;height:66px;border-radius:18px;box-sizing:border-box;color:#fff';input.value='original input';
 host.append(small,card,input);document.body.append(host);DSHGlass.registerSurface(small,{kind:'inset'});DSHGlass.registerSurface(card,{kind:'card'});DSHGlass.registerSurface(input,{kind:'input'});DSHGlass.reconcile(host);
 });await settle(p);}
async function pixels(p,id){return p.evaluate(id=>{const i=DSHGlass.items.get(document.getElementById(id)),d=i.ctx.getImageData(0,0,i.canvas.width,i.canvas.height).data;return {data:Array.from(d),w:i.canvas.width,h:i.canvas.height,material:i.material,result:i.v128Result&&{backend:i.v128Result.backend,stats:i.v128Result.stats}};},id);}
(async()=>{
 fs.mkdirSync(output,{recursive:true});browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const rendered=[];
 for(const cpu of [false,true]){
  const p=await open(cpu);await settle(p);await fixture(p);await scene(p,'#148f45');
  const a=await pixels(p,'qa-small'),green=await pixels(p,'qa-large');await scene(p,'#cb2639');const b=await pixels(p,'qa-small'),red=await pixels(p,'qa-large');
  assert.deepEqual(a.data,b.data,'Small matte sampled the backdrop');assert.equal(a.material,'matte');const center=(Math.floor(a.h/2)*a.w+Math.floor(a.w/2))*4;assert.equal(a.data[center+3],255);
  assert.equal(green.material,'v128');assert.equal(red.result.backend,cpu?'canvas2d':'webgl');let diff=0;for(let i=0;i<green.data.length;i+=4)diff+=Math.abs(green.data[i]-red.data[i])+Math.abs(green.data[i+1]-red.data[i+1]);assert(diff>50000,'V128 did not respond to actual scene');
  await p.locator('#qa-input').tap();await p.locator('#qa-input').fill('input focus and selection');await p.evaluate(()=>{const e=document.getElementById('qa-input');e.setSelectionRange(2,7)});assert.deepEqual(await p.evaluate(()=>{const e=document.getElementById('qa-input');return [document.activeElement===e,e.value,e.selectionStart,e.selectionEnd]}),[true,'input focus and selection',2,7]);
  const filter=await p.evaluate(()=>getComputedStyle(document.getElementById('qa-large')).filter);assert.equal(filter,'none');assert.equal(await p.locator('#qa-large').textContent(),'OWN FOREGROUND');
  const before=await p.evaluate(()=>DSHGlass.diagnostics());await p.waitForTimeout(350);const after=await p.evaluate(()=>DSHGlass.diagnostics());assert.equal(after.v128Draws,before.v128Draws);assert.deepEqual(after.errors,[]);
  rendered.push(green);records.push({cpu,green:red.result,smallCenter:a.data.slice(center,center+4),idle:after});
  await p.screenshot({path:path.join(output,cpu?'cpu-fixture.png':'gpu-fixture.png')});
  await p.evaluate(()=>DSHGlass.destroy());assert.equal(await p.locator('.prism-card-paint').count(),0);assert.equal(await p.evaluate(()=>DSHGlass.diagnostics().v128Pending),false);await p.close();
  pass((cpu?'CPU':'GPU')+': opaque scene-independent matte, true scene-reactive V128, original input/selection and sharp foreground, idle stop and teardown');
 }
 // Compare after normalizing CPU's lower raster density to GPU pixel centers.
 const [gpu,cpu]=rendered;let total=0,n=0;for(let y=6;y<gpu.h-6;y++)for(let x=6;x<gpu.w-6;x++){const i=(y*gpu.w+x)*4,j=(Math.min(cpu.h-1,Math.floor((y+.5)*cpu.h/gpu.h))*cpu.w+Math.min(cpu.w-1,Math.floor((x+.5)*cpu.w/gpu.w)))*4;if(gpu.data[i+3]===255&&cpu.data[j+3]===255){for(let k=0;k<3;k++)total+=Math.abs(gpu.data[i+k]-cpu.data[j+k]);n+=3;}}
 assert(total/n<2,'GPU/CPU material divergence at identical raster density');records.push({gpuCpuMean:total/n});pass('GPU/CPU share the V128 transport with consistent opaque color after raster normalization');
 const actual=await open(false);await actual.evaluate(()=>{jumpToStep(3);shiftPoolTrack(1)});await settle(actual);
 let scope=await actual.evaluate(()=>[...DSHGlass.items.values()].filter(i=>DSHGlass.geometry(i)).map(i=>({id:i.el.id,cls:i.el.className,mat:i.material,ready:!!i.v128Bitmap})));
 assert(scope.filter(i=>i.cls.includes('d02-card')).every(i=>i.mat==='v128'&&i.ready));assert(scope.filter(i=>i.cls.includes('d02-category')||i.cls.includes('d02-range')).every(i=>i.mat==='matte'));
 await actual.evaluate(()=>wbD02Focus('plugins'));await settle(actual);const search=actual.locator('.d02-search');await search.fill('搜索');assert.equal(await search.inputValue(),'搜索');assert.equal(await search.getAttribute('data-dsh-material'),'v128.1');
 await actual.evaluate(()=>shiftPoolTrack(-1));await settle(actual);assert.equal(await actual.locator('.a04-section').first().getAttribute('data-dsh-material'),'v128.1');assert.equal(await actual.locator('.a04-search-shell').getAttribute('data-dsh-material'),'v128.1');
 await actual.evaluate(()=>shiftPoolTrack(0));await settle(actual);await actual.locator('#chatRealInput').tap();await actual.locator('#chatRealInput').fill('原输入节点和光标');
 const ime=await actual.evaluate(()=>{chatRealInput.setSelectionRange(2,4);__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:0,overlapPx:0,safeTopPx:84,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,animationStartMs:0,animationDurationMs:0,animationFraction:1,visible:false,animating:false,nativeTimeMs:performance.now()});const a=compE01.getBoundingClientRect();const samples=[];for(const h of [70,200,300,160,0]){const ok=__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:h*1080/393,overlapPx:h*1080/393,safeTopPx:84,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,animationStartMs:0,animationDurationMs:0,animationFraction:1,visible:h>0,animating:h>0,nativeTimeMs:performance.now()});const b=compE01.getBoundingClientRect();samples.push({ok,focus:document.activeElement===chatRealInput,value:chatRealInput.value,start:chatRealInput.selectionStart,end:chatRealInput.selectionEnd,width:b.width,height:b.height,originalWidth:a.width,originalHeight:a.height})}return samples;});
 assert(ime.every(s=>s.ok&&s.focus&&s.value==='原输入节点和光标'&&s.start===2&&s.end===4&&Math.abs(s.width-s.originalWidth)<.1&&Math.abs(s.height-s.originalHeight)<.1));
 assert.deepEqual(await actual.evaluate(()=>DSHGlass.diagnostics().errors),[]);records.push({scope,ime});pass('Actual D02 and A04 scope, plugin search, F01 input and simulated native IME preserve original node, caret and full window');
 await actual.screenshot({path:path.join(output,'actual-chat.png')});await actual.close();
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(root,'docs/material94-checks.json'),JSON.stringify({version:m.version,passed:true,checks,records,errors,android:false,limitations:'Chrome145 software GPU and simulated APK72 IME; target-phone rendering, first-open latency and FPS untested.'},null,2));
 console.log(JSON.stringify({passed:true,checks:checks.length,output}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close()});
