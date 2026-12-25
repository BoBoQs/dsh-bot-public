// Optical-region acceptance on the formal frontend. Software GPU, not phone FPS.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'))),output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-frost-');fs.mkdirSync(output,{recursive:true});
let browser;const checks=[],records={},errors=[],pass=s=>{checks.push(s);console.log('PASS',s)};
async function open(cpu=false){
 const p=await browser.newPage({viewport:{width:393,height:873},deviceScaleFactor:2,isMobile:true,hasTouch:true});p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(cpu=>{window.__DSH_PRISM_OPTIONS__={forceCanvas:cpu};window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.72',frontendInApk:true,windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true})}},cpu);
 await p.route('http://127.0.0.1:8765/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({body:fs.readFileSync(path.join(root,m.frontend),'utf8'),contentType:'text/html'}):r.fulfill({status:503,body:'{}',contentType:'application/json'}));await p.goto('http://127.0.0.1:8765/');
 await p.addStyleTag({content:'#app{visibility:hidden!important}'});
 await p.evaluate(()=>{const host=document.createElement('div');host.id='frost-fixture';host.style.cssText='position:fixed;inset:0;z-index:29000;pointer-events:none';document.body.append(host);DSHGlass.setBackgroundRenderer((c,w,h)=>{c.fillStyle='#17181a';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,90,w,330);g.addColorStop(0,'#168cba');g.addColorStop(.48,'#bd7735');g.addColorStop(1,'#765bba');c.fillStyle=g;c.fillRect(0,90,w,260);c.fillStyle='#eceef4';c.font='bold 19px sans-serif';for(let y=105;y<350;y+=27)c.fillText('LOWER CONTENT 0123456789',10,y);for(let x=0;x<w;x+=5){c.fillStyle=x%10?'rgba(250,252,255,.36)':'rgba(15,18,24,.36)';c.fillRect(x,90,2,260);}})});await p.waitForTimeout(130);return p;
}
async function regions(p){return p.evaluate(()=>{
 const host=document.getElementById('frost-fixture'),el=document.createElement('div');el.id='frost-card';el.style.cssText='position:absolute;left:35px;top:120px;width:320px;height:190px;border-radius:32px;color:#fff;font:16px/24px sans-serif';el.textContent='Own foreground stays sharp';host.append(el);
 const draw=options=>{DSHGlass.unmount(el);const i=DSHGlass.registerSurface(el,options);DSHGlass.frame(performance.now());const g=DSHGlass.geometry(i);return {data:i.ctx.getImageData(0,0,i.canvas.width,i.canvas.height).data,W:i.canvas.width,H:i.canvas.height,D:DSHGlass.dpr,g};};
 const raw=draw({backdropBlur:0}),frost=draw({}),noWarp=draw({frostWarp:0});const stat={rim:{count:0,sum:0,max:0},body:{count:0,sum:0,max:0},warp:{count:0,sum:0,max:0},alphaMax:0,rawGradient:0,frostGradient:0};
 for(let y=0;y<frost.H;y++)for(let x=0;x<frost.W;x++){const at=(y*frost.W+x)*4,cssX=(x+.5)/frost.D,cssY=(y+.5)/frost.D;stat.alphaMax=Math.max(stat.alphaMax,Math.abs(raw.data[at+3]-frost.data[at+3]));
  const rim=cssY>65&&cssY<125&&(cssX<3||cssX>317),body=cssX>22&&cssX<298&&cssY>22&&cssY<168;
  for(let k=0;k<3;k++){const delta=Math.abs(frost.data[at+k]-raw.data[at+k]);if(rim){stat.rim.count++;stat.rim.sum+=delta;stat.rim.max=Math.max(stat.rim.max,delta);}if(body){stat.body.count++;stat.body.sum+=delta;stat.body.max=Math.max(stat.body.max,delta);const w=Math.abs(frost.data[at+k]-noWarp.data[at+k]);stat.warp.count++;stat.warp.sum+=w;stat.warp.max=Math.max(stat.warp.max,w);if(x>0){stat.rawGradient+=Math.abs(raw.data[at+k]-raw.data[at+k-4]);stat.frostGradient+=Math.abs(frost.data[at+k]-frost.data[at+k-4]);}}}
 }
 for(const s of [stat.rim,stat.body,stat.warp])s.mean=s.sum/s.count;stat.gradientRatio=stat.frostGradient/stat.rawGradient;
 const item=DSHGlass.items.get(el);item.frostWarp=4.5;item.signature='';DSHGlass.frame(performance.now());const buffer=item.backCache,draws=DSHGlass.metrics.draws,uploads=DSHGlass.metrics.textureUploads,hits=DSHGlass.metrics.backdropCacheHits;
 Object.assign(item.flow,{x:.15,y:-.1,energy:.5,phase:.3});const geometry=DSHGlass.geometry(item);DSHGlass.paint(item,geometry);stat.cacheReuse={same:buffer===item.backCache,uploads:DSHGlass.metrics.textureUploads-uploads,hits:DSHGlass.metrics.backdropCacheHits-hits,bytes:item.backCache.bytes,sharp:[buffer.W,buffer.H],frost:[buffer.FW,buffer.FH],draws};
 item.flow.energy=item.flow.x=item.flow.y=0;item.signature='';DSHGlass.frame(performance.now());const before=item.ctx.getImageData(0,0,item.canvas.width,item.canvas.height).data;el.textContent='New foreground';DSHGlass.changed(el,true);DSHGlass.frame(performance.now());const after=item.ctx.getImageData(0,0,item.canvas.width,item.canvas.height).data;stat.foregroundBackdropDelta=0;for(let n=0;n<before.length;n++)stat.foregroundBackdropDelta=Math.max(stat.foregroundBackdropDelta,Math.abs(before[n]-after[n]));stat.foregroundFilter=getComputedStyle(el).filter;stat.stats=DSHGlass.diagnostics();return stat;
})}
async function shapes(p){return p.evaluate(()=>{
 const host=document.getElementById('frost-fixture'),results=[];
 for(const [name,w,h,r,path]of [['large',320,190,32,null],['small',112,38,14,null],['narrow',44,30,12,null],['path',260,140,0,'M25 0 H235 Q260 0 260 25 V115 Q260 140 235 140 H25 Q0 140 0 115 V25 Q0 0 25 0Z']]){
  const e=document.createElement('div');e.style.cssText=`position:absolute;left:25px;top:450px;width:${w}px;height:${h}px;border-radius:${r}px`;if(path)e.style.clipPath=`path("${path}")`;host.append(e);const i=DSHGlass.registerSurface(e);DSHGlass.frame(performance.now());const g=DSHGlass.geometry(i),data=i.ctx.getImageData(0,0,i.canvas.width,i.canvas.height).data;let opaque=0;for(let n=3;n<data.length;n+=4)if(data[n]===255)opaque++;results.push({name,opaque,frost:i.frost,warp:i.frostWarp,ratio:i.backCache.FW*i.backCache.FH/(i.backCache.W*i.backCache.H),stats:DSHGlass.diagnostics()});DSHGlass.unmount(e);e.remove();
 }return results;
})}
async function resized(p){return p.evaluate(()=>{
 const el=document.getElementById('frost-card'),results=[];let item=DSHGlass.items.get(el);
 for(const [w,h]of [[320,190],[200,90],[112,38],[280,155],[60,28]]){
  el.style.width=w+'px';el.style.height=h+'px';DSHGlass.changed(el,true);DSHGlass.frame(performance.now());const g=DSHGlass.geometry(item),before=item.ctx.getImageData(0,0,item.canvas.width,item.canvas.height).data,allocated=[item.backCache.FAW,item.backCache.FAH],active=[item.backCache.FW,item.backCache.FH];
  DSHGlass.unmount(el);item=DSHGlass.registerSurface(el);DSHGlass.frame(performance.now());const after=item.ctx.getImageData(0,0,item.canvas.width,item.canvas.height).data;let sum=0,max=0;for(let n=0;n<before.length;n++){const d=Math.abs(before[n]-after[n]);sum+=d;max=Math.max(max,d);}results.push({w,h,mean:sum/before.length,max,allocated,active});
 }return results;
})}
(async()=>{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const cpu of [false,true]){const p=await open(cpu),name=cpu?'cpu':'gpu';records[name]=await regions(p);const r=records[name];console.log(name,JSON.stringify(r));assert(r.rim.mean<.4&&r.rim.max<=3,'Clear rim changed');assert.equal(r.alphaMax,0);assert(r.gradientRatio<.15,'Internal glyph texture is too clear');assert(r.body.mean>12&&r.warp.mean>.2&&r.warp.max>2,'Internal diffusion or warp is ineffective');assert.equal(r.foregroundBackdropDelta,0);assert.equal(r.foregroundFilter,'none');assert(r.cacheReuse.same&&r.cacheReuse.uploads===0&&r.cacheReuse.hits===1);assert.deepEqual(r.stats.errors,[]);
  await p.screenshot({path:path.join(output,name+'-frost.png')});records[name].shapes=await shapes(p);assert(records[name].shapes.every(s=>s.opaque>0&&s.frost&&s.ratio<.5&&s.stats.errors.length===0));
  records[name].resized=await resized(p);assert(records[name].resized.every(s=>s.mean<.4&&s.max<=3&&s.allocated[0]>=s.active[0]&&s.allocated[1]>=s.active[1]),JSON.stringify(records[name].resized));
  await p.evaluate(()=>DSHGlass.destroy());await p.waitForTimeout(150);assert.deepEqual(await p.evaluate(()=>({bytes:DSHGlass.metrics.backdropBytes,pending:!!DSHGlass.raf,frostPixels:DSHGlass.frostPixels,canvas:document.querySelectorAll('.prism-card-paint').length})),{bytes:0,pending:false,frostPixels:null,canvas:0});await p.close();
  pass(name+': clear outer optics and alpha preserved; inner glyph texture diffused with effective warp; own text excluded, cached motion reused and both planes released');
 }
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(root,'docs/prism-frost'+m.version.split('.').at(-1)+'-checks.json'),JSON.stringify({version:m.version,checks,records,errors,android:false,limitation:'Controlled textures and software ANGLE/CPU, not Android GPU or physical FPS acceptance.'},null,2)+'\n');console.log(JSON.stringify({passed:true,checks:checks.length,output}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close()});
