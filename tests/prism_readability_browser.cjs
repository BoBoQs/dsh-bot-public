// Real D02 overlap from 10582.mp4, against the frozen UI. Native packets are simulated.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-readability-');fs.mkdirSync(output,{recursive:true});
const records={},checks=[],errors=[];let browser;
const pass=name=>{checks.push(name);console.log('PASS',name)};
async function idle(p){await p.waitForFunction(()=>!DSHGlass.diagnostics().pending&&[...(DSHGlass.svgCache?.values()||[])].every(i=>i.complete),null,{timeout:10000});await p.waitForTimeout(160);}
async function open(file,cpu=false){
 const p=await browser.newPage({viewport:{width:393,height:873},deviceScaleFactor:2,isMobile:true,hasTouch:true});p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(cpu=>{window.__DSH_PRISM_OPTIONS__={forceCanvas:cpu};window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.72',frontendInApk:true,windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true})}},cpu);
 await p.route('http://127.0.0.1:8765/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({body:fs.readFileSync(file,'utf8'),contentType:'text/html'}):r.fulfill({status:503,body:'{}',contentType:'application/json'}));
 await p.goto('http://127.0.0.1:8765/');
 if(process.env.DSH_TEST_FONT){await p.route('**/font.otf',r=>r.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}));await p.addStyleTag({content:'@font-face{font-family:DSHQA;src:url(/font.otf)}body,button,input,textarea,svg text,#comp-AA01 span,#titleBarText{font-family:DSHQA,sans-serif!important}'});await p.evaluate(()=>document.fonts.ready);}
 await p.evaluate(()=>{__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:0,overlapPx:0,safeTopPx:84,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,visible:false,animating:false,nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:0,animationFraction:1});jumpToStep(3);shiftPoolTrack(1);wbD02Focus('plugins')});
 await idle(p);await p.evaluate(()=>{const input=document.getElementById('d02-plugins')._d02PluginView.search;window.__originalSearch=input;input.focus()});await idle(p);return p;
}
async function sample(p){return p.evaluate(()=>{
 const el=document.getElementById('d02-tools'),item=DSHGlass.items.get(el),g=DSHGlass.geometry(item),r=document.querySelector('.d02-usage-title').getBoundingClientRect(),D=DSHGlass.dpr;
 const left=Math.max(0,Math.ceil((r.left-g.tile.left)*D)),top=Math.max(0,Math.ceil((r.top-g.tile.top)*D)),w=Math.min(item.canvas.width-left,Math.floor(r.width*D)),h=Math.min(item.canvas.height-top,Math.floor(r.height*D));
 const data=item.ctx.getImageData(left,top,w,h).data;let gradient=0,peak=0,mean=0,checksum=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,v=data[i];peak=Math.max(peak,v);mean+=v;checksum=(checksum+(i+1)*v)%2147483647;if(x)gradient+=Math.abs(v-data[i-4]);if(y)gradient+=Math.abs(v-data[i-w*4]);}
 const input=document.getElementById('d02-plugins')._d02PluginView.search,styles=[];for(let e=input;e&&e!==document.body;e=e.parentElement)styles.push({filter:getComputedStyle(e).filter,opacity:getComputedStyle(e).opacity});
 return {gradient:gradient/(w*h*2),peak,mean:mean/(w*h),checksum,rect:g.r.toJSON(),underlay:r.toJSON(),foreground:el.innerText,inputFont:getComputedStyle(input).font,styles,stats:DSHGlass.diagnostics()};
})}
(async()=>{
 assert(process.env.DSH_TEST_BASELINE_HTML,'Provide the frozen uploaded90 index.html');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const old=await open(process.env.DSH_TEST_BASELINE_HTML);records.before=await sample(old);await old.screenshot({path:path.join(output,'90-overlap.png')});await old.close();
 const p=await open(path.join(root,m.frontend));records.after=await sample(p);await p.screenshot({path:path.join(output,'91-overlap.png')});
 assert(records.before.gradient>2,JSON.stringify(records.before));assert(records.after.gradient<records.before.gradient*.25);assert(records.after.peak<records.before.peak*.65);
 assert(records.after.underlay.top<records.after.rect.bottom&&records.after.underlay.bottom>records.after.rect.top);
 pass('The real lifted market card overlaps Token: lower-title edge energy falls by at least 75% and no sharp bright glyph survives in its backdrop');
 assert.deepEqual(records.after.rect,records.before.rect);assert.equal(records.after.foreground,records.before.foreground);assert.equal(records.after.inputFont,records.before.inputFont);assert(records.after.styles.every(s=>s.filter==='none'&&s.opacity==='1'));
 pass('Foreground text, input font, opacity and geometry are unchanged; no foreground or ancestor receives a blur filter');
 await p.evaluate(()=>document.querySelector('.d02-usage-title').textContent='更新中的下层内容');await idle(p);records.updated=await sample(p);assert.notEqual(records.updated.checksum,records.after.checksum);assert(records.updated.gradient<records.before.gradient*.25);
 await p.evaluate(()=>document.querySelector('.d02-usage-title').textContent='Token 用量');await idle(p);
 pass('Changing lower content refreshes the diffused backdrop through the existing observer, without stale sampled text');
 await p.locator('#d02-plugins input.d02-search').fill('输入选区保持');
 records.ime=await p.evaluate(()=>{const input=__originalSearch;input.setSelectionRange(2,4);const samples=[];for(const height of [90,180,300,180,90,0]){const accepted=__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:height*1080/393,overlapPx:height*1080/393,safeTopPx:84,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,visible:height>0,animating:height>0,nativeTimeMs:performance.now(),animationStartMs:0,animationDurationMs:0,animationFraction:1});samples.push({accepted,same:input===document.getElementById('d02-plugins')._d02PluginView.search,focused:document.activeElement===input,start:input.selectionStart,end:input.selectionEnd,value:input.value})}return samples});
 assert(records.ime.every(s=>s.accepted&&s.same&&s.focused&&s.start===2&&s.end===4&&s.value==='输入选区保持'));
 await p.locator('#d02-plugins input.d02-search').fill('');await p.evaluate(()=>document.activeElement.blur());await idle(p);
 pass('Six native IME simulation packets retain the original search node, input value, focus and selection');
 const start=await p.evaluate(()=>DSHGlass.diagnostics());await p.waitForTimeout(450);const end=await p.evaluate(()=>DSHGlass.diagnostics());assert.equal(end.draws,start.draws);assert.equal(end.backdropBlurs,start.backdropBlurs);assert.equal(end.pending,false);assert.equal(end.contexts,1);assert.equal(end.inputEncodes,0);assert.deepEqual(end.errors,[]);records.idle={start,end};
 pass('After settling, both drawing and diffusion stop: one GL context, no image encoding and no pending animation');
 await p.evaluate(()=>{shiftPoolTrack(-1);setA04View('library')});await idle(p);records.files=await p.evaluate(()=>[...DSHGlass.items.values()].filter(i=>i.el.matches('.a04-shelf-object')).map(i=>({backing:i.backing,blur:i.backdropBlur,hidden:i.el.style.visibility})));
 assert(records.files.length>=20&&records.files.every(i=>i.backing==='#17181a'&&i.blur===0&&i.hidden!=='hidden'));
 pass('All physical shelf files retain their opaque content backing, visible content and existing material ownership');
 await p.close();
 const cpuOld=await open(process.env.DSH_TEST_BASELINE_HTML,true);records.cpuBefore=await sample(cpuOld);await cpuOld.close();
 const cpu=await open(path.join(root,m.frontend),true);records.cpuAfter=await sample(cpu);assert.equal(records.cpuAfter.stats.backend,'canvas2d');assert(records.cpuAfter.gradient<records.cpuBefore.gradient*.3);assert.deepEqual(records.cpuAfter.stats.errors,[]);await cpu.screenshot({path:path.join(output,'91-cpu-overlap.png')});await cpu.close();
 pass('The Canvas2D compatibility path also softens the actual overlapping lower title, without a WebGL-only dependency');
 assert.deepEqual(errors,[]);const report={version:m.version,checks,records,errors,android:false,limitation:'Software ANGLE and simulated APK72/IME. No target-device frame-rate or native keyboard acceptance.'};fs.writeFileSync(path.join(root,'docs/prism-readability'+m.version.split('.').at(-1)+'-checks.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:true,checks:checks.length,output}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close()});
