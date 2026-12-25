// Real CSS/layout checks for alternating digit lanes. APK97 bridge is simulated.
// Paused CSS samples inspect exact poses; date taps and interruption run live too.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const output=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-counter-');fs.mkdirSync(output,{recursive:true});
let browser;const checks=[],records=[],errors=[],warnings=[];
const pass=name=>{checks.push(name);console.log('PASS',name);};
async function open(dir){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),html=fs.readFileSync(path.join(dir,m.frontend),'utf8');
 const p=await browser.newPage({viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:3});
 p.on('pageerror',e=>(e.message.includes('ResizeObserver')?warnings:errors).push({version:m.version,message:e.message}));
 await p.addInitScript(()=>{window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.97',frontendInApk:true,windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true})};});
 await p.route('http://127.0.0.1:8765/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({body:html,contentType:'text/html'}):r.fulfill({status:503,body:'{}',contentType:'application/json'}));
 await p.goto('http://127.0.0.1:8765/');
 if(process.env.DSH_TEST_FONT){await p.route('**/__qa_font.otf',r=>r.fulfill({body:fs.readFileSync(process.env.DSH_TEST_FONT),contentType:'font/otf'}));await p.addStyleTag({content:'@font-face{font-family:DSHQA;src:url(/__qa_font.otf)}body,button,input,textarea,svg text{font-family:DSHQA,sans-serif!important}'});await p.evaluate(()=>document.fonts.ready);}
 await p.evaluate(()=>{window.__DSH_NATIVE_IME__.update({protocol:1,sequence:imeNativeSequence+1,viewWidthPx:1080,viewHeightPx:2400,windowHeightPx:2400,viewTopPx:0,imeBottomPx:0,overlapPx:0,safeTopPx:120,safeBottomPx:72,safeLeftPx:0,safeRightPx:0,visible:false,animating:false,nativeTimeMs:performance.now()});jumpToStep(3);shiftPoolTrack(POOL_SLOTS.RIGHT);wbD02UI.previewUsage=true;renderD02Page();wbD02Focus('token');});
 await p.waitForTimeout(650);return p;
}
async function poses(p,from,to,key='hit'){return p.evaluate(({from,to,key})=>{
 const e=document.getElementById('d02-usage')._d02UsageView.counters[key];
 const naturalWidth=()=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect().width;};
 wbD02SetCounter(e,from,false);const fromWidth=naturalWidth();
 wbD02SetCounter(e,from,false);wbD02SetCounter(e,to,true);
 const job=e._d02Counter,rows=[],reels=[];let digitIndex=0;
 e.getBoundingClientRect();const animations=e.getAnimations({subtree:true});
 const seek=time=>animations.forEach(animation=>{animation.pause();animation.currentTime=time===0?0:Number(animation.effect.getTiming().delay)+time;});
 const lanesWidth=()=>[...e.children].reduce((sum,n)=>sum+n.getBoundingClientRect().width,0);
 seek(0);const startWidth=lanesWidth(),startText=wbD02ReadCounter(e);
 job.cells.forEach((cell,index)=>{
  const lane=cell.separator?null:digitIndex++;
  if(!cell.reel)return;
  const reel=cell.reel,slot=reel.parentElement;slot.getBoundingClientRect();
  const glyphs=[...reel.children],center=()=>{const r=slot.getBoundingClientRect();return (r.top+r.bottom)/2;};
  const visible=()=>glyphs.reduce((best,node)=>{const r=node.getBoundingClientRect(),distance=Math.abs((r.top+r.bottom)/2-center());return !best||distance<best.distance?{text:node.textContent,distance,node}:best;},null);
  const initial=visible(),y0=initial.node.getBoundingClientRect().top;
  reels.push({index,lane,initial,y0,visible});
 });
 seek(125);const middleWidth=lanesWidth();reels.forEach(r=>r.dy=r.initial.node.getBoundingClientRect().top-r.y0);
 seek(340);const endWidth=lanesWidth(),endText=wbD02ReadCounter(e);
 reels.forEach(r=>{const final=r.visible();rows.push({index:r.index,digitIndex:r.lane,initial:r.initial.text,final:final.text,initialError:r.initial.distance,finalError:final.distance,dy:r.dy});});
 const semantic=e.getAttribute('aria-label');job.finish();return {from,to,key,rows,semantic,text:e.textContent,quiet:!e._d02Counter,fromWidth,startWidth,middleWidth,endWidth,finalWidth:naturalWidth(),startText,endText};
},{from,to,key});}
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 assert(process.env.DSH_TEST_BASELINE,'Provide frozen98 or the original 86/87 numeric baseline');
 const baselineRoot=path.resolve(process.env.DSH_TEST_BASELINE),baselineVersion=JSON.parse(fs.readFileSync(path.join(baselineRoot,'manifest.json'))).version;
 const old=await open(baselineRoot);const negative=await poses(old,8680,11760,'miss');
 if(['17.4.86','17.4.98'].includes(baselineVersion)){assert.equal(negative.rows.length,1);assert.equal(negative.rows[0].initial,'8,680');assert(negative.rows[0].dy<0);}
 else{assert.equal(baselineVersion,'17.4.87');assert.equal(negative.rows.length,4);for(const r of negative.rows)assert(r.digitIndex%2===0?r.dy<0:r.dy>0);assert.equal(negative.text,'11,760');}
 records.push({case:'Frozen '+baselineVersion+' numeric baseline',...negative});await old.close();
 const p=await open(root);
 for(const [from,to,key] of [[12984,98421,'hit'],[98421,12984,'hit'],[129,134,'hit'],[1248,1743,'hit'],[8680,11760,'miss'],[11760,8680,'miss'],[7840,10280,'output'],[10280,7840,'output'],[999,1000,'hit'],[1000,999,'hit'],[9999,10000,'hit'],[10000,9999,'hit']]){
  const r=await poses(p,from,to,key),before=String(from),afterDigits=String(to),count=Math.max(before.length,afterDigits.length),after=new Intl.NumberFormat('zh-CN').format(to);
  for(const row of r.rows){const i=row.digitIndex;assert(i%2===0?row.dy<0:row.dy>0,JSON.stringify(r));assert.equal(row.initial,before[i-(count-before.length)]||'');assert.equal(row.final,afterDigits[i-(count-afterDigits.length)]||'');assert(row.initialError<1&&row.finalError<1);}
  assert.equal(r.startText,new Intl.NumberFormat('zh-CN').format(from));assert.equal(r.endText,after);assert(Math.abs(r.startWidth-r.fromWidth)<1,JSON.stringify(r));assert(Math.abs(r.endWidth-r.finalWidth)<1,JSON.stringify(r));
  if(count!==before.length||count!==afterDigits.length)assert(r.middleWidth>Math.min(r.startWidth,r.endWidth)&&r.middleWidth<Math.max(r.startWidth,r.endWidth));
  assert.equal(r.text,after);assert(r.quiet);records.push(r);
 }
 pass('All three counters alternate per digit in both directions, including digit-count/grouping changes; first digit and comma resize continuously without endpoint width jumps');
 const interrupt=await p.evaluate(()=>{
  const e=document.getElementById('d02-usage')._d02UsageView.counters.hit;wbD02SetCounter(e,100,false);wbD02SetCounter(e,188,true);const old=e._d02Counter;
  const visible=old.cells.map(cell=>{
   if(!cell.reel)return cell.text;const reel=cell.reel,slot=reel.parentElement;slot.getBoundingClientRect();const a=reel.getAnimations()[0];a.pause();a.currentTime=Number(a.effect.getTiming().delay)+105;
   const r=slot.getBoundingClientRect(),center=(r.top+r.bottom)/2;
   return [...reel.children].map(n=>{const g=n.getBoundingClientRect();return {text:n.textContent,d:Math.abs((g.top+g.bottom)/2-center)};}).sort((a,b)=>a.d-b.d)[0].text;
  }).join('');
  const read=wbD02ReadCounter(e);wbD02SetCounter(e,150,true);const latest=e._d02Counter;
  const source=latest.cells.map(c=>c.reel?String(c.from):c.text).join('');old.finish();const guarded=e._d02Counter===latest;latest?.finish();return {visible,read,source,guarded,final:e.textContent};
 });assert.equal(interrupt.read,interrupt.visible);assert.equal(interrupt.source,interrupt.visible);assert(interrupt.guarded);assert.equal(interrupt.final,'150');records.push(interrupt);
 pass('An interrupted downward lane reads the actual visible glyph; stale completion cannot replace the new job');
 const reversal=await p.evaluate(()=>{
  const e=document.getElementById('d02-usage')._d02UsageView.counters.miss,width=()=>[...e.children].reduce((sum,n)=>sum+n.getBoundingClientRect().width,0);
  wbD02SetCounter(e,9999,false);wbD02SetCounter(e,10000,true);e.getBoundingClientRect();
  e.getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=Number(a.effect.getTiming().delay)+95;});
  const before=width(),source=wbD02ReadCounter(e),old=e._d02Counter;wbD02SetCounter(e,8680,true);e.getBoundingClientRect();
  const latest=e._d02Counter;e.getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=0;});const after=width(),read=wbD02ReadCounter(e);
  old.finish();const guarded=e._d02Counter===latest;e.getAnimations({subtree:true}).forEach(a=>{a.currentTime=Number(a.effect.getTiming().delay)+340;});const settled=width();latest.finish();
  const range=document.createRange();range.selectNodeContents(e);return {before,after,source,read,guarded,settled,finalWidth:range.getBoundingClientRect().width,final:e.textContent};
 });assert(Math.abs(reversal.before-reversal.after)<1,JSON.stringify(reversal));assert.equal(reversal.source,reversal.read);assert(reversal.guarded);assert(Math.abs(reversal.settled-reversal.finalWidth)<1);assert.equal(reversal.final,'8,680');records.push(reversal);
 pass('Reversing a partially entering leading digit preserves its current width and visible value, then collapses cleanly to the final number');
 const setup=await p.evaluate(()=>{const card=document.getElementById('d02-usage');wbD02RefreshUsage(card);wbD02CancelUsageCounters(card);window.__counterNodes=[...card.querySelectorAll('.d02-counter')];window.__counterUsage=JSON.stringify(wbState.usage);const r=card.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});
 for(const index of [0,1,2,0,2,1]){await p.locator('.d02-range button').nth(index).tap();assert(await p.evaluate(()=>Object.values(document.getElementById('d02-usage')._d02UsageView.counters).every(e=>!e._d02Counter||!e._d02Counter.cells.some(cell=>cell.full))));await p.waitForTimeout(70);}
 await p.waitForTimeout(450);
 const live=await p.evaluate(()=>{const c=document.getElementById('d02-usage'),v=c._d02UsageView,r=c.getBoundingClientRect();return {same:window.__counterNodes.every((n,i)=>c.querySelectorAll('.d02-counter')[i]===n),unchanged:window.__counterUsage===JSON.stringify(wbState.usage),values:['hit','miss','output'].map(k=>({text:v.counters[k].textContent,expected:wbD02Token(v.data[k].value),quiet:!v.counters[k]._d02Counter})),x:r.x,y:r.y,width:r.width,height:r.height};});
 assert(live.same&&live.unchanged);assert(live.values.every(v=>v.quiet&&v.text===v.expected));for(const k of ['x','y','width','height'])assert(Math.abs(live[k]-setup[k])<1);records.push(live);
 pass('Rapid real date taps preserve the three nodes, usage data and card geometry; all final totals settle correctly');
 const fallback=await p.evaluate(async()=>{const e=document.getElementById('d02-usage')._d02UsageView.counters.hit;wbD02SetCounter(e,999,false);wbD02SetCounter(e,1000,true);const start=wbD02ReadCounter(e);await new Promise(r=>setTimeout(r,460));const thousands=e.textContent;wbD02SetCounter(e,99999,false);wbD02SetCounter(e,100000,true);await new Promise(r=>setTimeout(r,460));return {start,thousands,compact:e.textContent,quiet:!e._d02Counter};});assert.equal(fallback.start,'999');assert.equal(fallback.thousands,'1,000');assert.equal(fallback.compact,'10万');assert(fallback.quiet);records.push(fallback);
 pass('Cross-digit-count values remain accurate and compact-unit changes retain their complete meaning');
 const samples=await p.evaluate(()=>{const before=JSON.stringify(wbState.usage),ranges={};for(const range of ['day','week','month']){wbUsageRange=range;const d=wbD02UsageData();ranges[range]={hit:d.hit.value,miss:d.miss.value,output:d.output.value,total:d.total};}const unequal=wbD02UsageParts({inputTokens:100,cacheReadTokens:40,outputTokens:23}),equal=wbD02UsageParts({inputTokens:100,cacheReadTokens:40,outputTokens:60});return {ranges,unequal,equal,unchanged:before===JSON.stringify(wbState.usage)};});
 assert.deepEqual(samples.ranges,{day:{hit:12024,miss:4676,output:4676,total:21376},week:{hit:22320,miss:8680,output:8680,total:39680},month:{hit:30240,miss:11760,output:11760,total:53760}});assert.equal(samples.unequal.miss,60);assert.equal(samples.unequal.output,23);assert.equal(samples.equal.miss,samples.equal.output);assert(samples.unchanged);records.push(samples);
 pass('Frozen98 preview values stay unchanged; actual output and cache miss remain independent and real equality is preserved with no preview writes');
 const cancel=await p.evaluate(()=>{const e=document.getElementById('d02-usage')._d02UsageView.counters.hit;wbD02SetCounter(e,12345,false);wbD02SetCounter(e,56789,true);const old=e._d02Counter;wbD02Focus('service');old.finish();const closed={text:e.textContent,quiet:!e._d02Counter};wbD02Focus('token');wbD02SetCounter(e,null,true);const unknown=e.textContent;wbD02SetCounter(e,0,true);return {closed,unknown,zero:e.textContent,quiet:!e._d02Counter};});assert.deepEqual(cancel,{closed:{text:'56,789',quiet:true},unknown:'—',zero:'0',quiet:true});records.push(cancel);
 pass('Closing the card clears both directions; unknown and real zero retain their meaning');
 await p.emulateMedia({reducedMotion:'reduce'});const reduced=await p.evaluate(()=>{const e=document.getElementById('d02-usage')._d02UsageView.counters.hit;wbD02SetCounter(e,12984,false);wbD02SetCounter(e,98421,true);return {text:e.textContent,animations:e.getAnimations({subtree:true}).length,quiet:!e._d02Counter};});assert.deepEqual(reduced,{text:'98,421',animations:0,quiet:true});records.push(reduced);pass('Reduced motion displays the correct value directly with no reel animation');
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.evaluate(()=>{const v=document.getElementById('d02-usage')._d02UsageView;for(const [key,from,to] of [['hit',22320,30240],['miss',8680,11760],['output',7840,10280]]){const e=v.counters[key];wbD02SetCounter(e,from,false);wbD02SetCounter(e,to,true);e.getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=Number(a.effect.getTiming().delay)+105;});}});
 await p.screenshot({path:path.join(output,'alternating-digits.png')});await p.evaluate(()=>wbD02CancelUsageCounters());
 assert.equal(errors.length,0,JSON.stringify(errors));assert.equal(warnings.length,0,JSON.stringify(warnings));
 const report={version:manifest.version,passed:true,browser:true,android:false,checks,records,errors,warnings,environment:{chromium:await browser.version(),viewport:'393x873',native:'APK97 bridge and system insets simulated',screenshot:'Production CSS paused at105ms only for pose inspection'}};
 fs.writeFileSync(path.join(root,`docs/d02-counter${manifest.version.split('.').at(-1)}-checks.json`),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:true,checks:checks.length,errors,warnings}));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();});
