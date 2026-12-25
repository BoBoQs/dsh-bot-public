// Node-only contract checks. Mock DOM has no layout engine; this is not browser/Android QA.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), manifest = JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const html = fs.readFileSync(path.join(root,manifest.frontend),'utf8');
class Element {
  constructor(tag) { this.tagName=tag.toLowerCase(); this.children=[]; this.attrs={}; this.style={setProperty(k,v){this[k]=v;}}; this.dataset={}; this.clientHeight=608; this.clientWidth=300; this.events={}; this.value=''; this.hidden=false; this._text=''; this.className=''; this.scrollTop=0;
    this.classList={add:(...xs)=>this.className=[...new Set([...this.className.split(' '),...xs])].join(' '),remove:(...xs)=>this.className=this.className.split(' ').filter(x=>!xs.includes(x)).join(' '),contains:x=>this.className.split(' ').includes(x),toggle:(x,on)=>{on ??= !this.classList.contains(x);on?this.classList.add(x):this.classList.remove(x);}};
  }
  set textContent(v) {this._text=String(v);this.children=[];} get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
  append(...xs){for(const x of xs){if(x.parentElement)x.parentElement.children=x.parentElement.children.filter(n=>n!==x);x.parentElement=this;this.children.push(x);}} prepend(...xs){for(const x of xs)x.parentElement=this;this.children.unshift(...xs);}
  replaceChildren(...xs){for(const x of this.children)x.parentElement=null;this.children=[];this._text='';this.append(...xs);} insertBefore(x,b){if(x.parentElement)x.parentElement.children=x.parentElement.children.filter(n=>n!==x);x.parentElement=this;this.children.splice(b==null?this.children.length:this.children.indexOf(b),0,x);}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(n=>n!==this);this.parentElement=null;}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='id')this.id=String(v);} removeAttribute(k){delete this.attrs[k];} getAttribute(k){return this.attrs[k]??null;}
  addEventListener(k,f){(this.events[k]||=[]).push(f);} removeEventListener(k,f){this.events[k]=(this.events[k]||[]).filter(fn=>fn!==f);} contains(x){return x===this||this.children.some(n=>n.contains(x));}
  matches(selector){return selector.split(',').some(s=>{s=s.trim();if(s.startsWith('#'))return this.id===s.slice(1);if(s.startsWith('.'))return this.classList.contains(s.slice(1));const m=s.match(/^([\w-]+)?(?:\[([\w-]+)(?:="([^"]*)")?\])?$/);return m&&(!m[1]||this.tagName===m[1])&&(!m[2]||(m[2]==='type'?this.type===m[3]:m[3]==null?this.attrs[m[2]]!=null:this.attrs[m[2]]===m[3]));});}
  querySelectorAll(s){const out=[];for(const x of this.children){if(x.matches(s))out.push(x);out.push(...x.querySelectorAll(s));}return out;} querySelector(s){return this.querySelectorAll(s)[0]||null;}
  closest(s){return this.matches(s)?this:this.parentElement?.closest(s)||null;} blur(){document.activeElement=null;} focus(){document.activeElement=this;this.fire('focus');dashboard.fire('focusin',{target:this});}
  get firstElementChild(){return this.children[0];} get scrollHeight(){return 200+this.children.length*40;} get offsetHeight(){return this.getBoundingClientRect().height;}
  getBoundingClientRect(){return {height:this.style.height==='auto'?this.scrollHeight:parseFloat(this.style.height)||0,width:this.textContent.length*9};}
  setPointerCapture(id){this.capture=id;} hasPointerCapture(id){return this.capture===id;} releasePointerCapture(){this.capture=null;}
  fire(name,fields={}){const event={isPrimary:true,button:0,pointerId:1,clientY:100,target:this,stopPropagation(){},preventDefault(){},...fields};for(const f of this.events[name]||[])f(event);}
}
const documentRoot=new Element('body'), surface=new Element('div'), dashboard=new Element('section');surface.id='comp-D02';dashboard.id='d02Workbench';documentRoot.append(surface);surface.append(dashboard);
const document={createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),getElementById:id=>documentRoot.querySelector('#'+id),querySelector:s=>documentRoot.querySelector(s),querySelectorAll:s=>documentRoot.querySelectorAll(s),activeElement:null};
let notices=[], saved=[], imeAvailableOverride=null;
const context=vm.createContext({document,console,Intl,Date,URL,setTimeout,clearTimeout,requestAnimationFrame:f=>f(),window:{matchMedia:()=>({matches:false})},
  notify:x=>notices.push(x),save:x=>saved.push(JSON.stringify(x)),Element,
  imeAvailableHeight:node=>imeAvailableOverride??node.clientHeight});
const chunk=(start,end)=>{const a=html.indexOf(start),b=html.indexOf(end,a);assert(a>=0&&b>a,`Missing source boundary: ${start} → ${end}`);return html.slice(a,b);};
document.documentElement=documentRoot;
vm.runInContext(html.match(/<script id="dsh-motion-policy">([\s\S]*?)<\/script>/)[1],context);
vm.runInContext(chunk('    function perfStyle(', '    function triggerTopBarInertiaEntry()'),context);
vm.runInContext(`let workspace='ws-a', currentPoolSlot=1; const POOL_SLOTS={RIGHT:1};
let wbState={configs:{},profiles:{},balances:{},usage:{},installations:{},bindings:{}}; let wbServices={};
let wbUsageRange='week',wbUsageLimit=40; ${html.match(/const wbD02UI =[^\n]+/)[0]}let wbD02ResizeObserver=null;
const wbWorkspace=()=>workspace,wbConfig=(id=workspace)=>wbState.configs[id]||{modelId:'Demo',reasoningLevel:'high',permissionMode:'read-only',workMode:'chat'};
const wbSave=()=>save(wbState),wbNotify=notify,wbTime=t=>String(t),wbPlain=x=>JSON.parse(JSON.stringify(x));let serial=0;const wbId=()=> 'profile-'+(++serial);
function renderAgentConfig(){}
function wbRunPlugin(){} const wbBalanceLabels={ready:'已查询',zero:'余额为零',stale:'旧余额',forbidden:'无权限',unsupported:'不支持',error:'查询失败'};
let WB_D02_PLUGIN_EXAMPLES=[]; const wbPluginCatalog=[{pluginId:'demo',name:'演示插件',purpose:'索引',demo:true,capabilities:[]}];
`+chunk('    function wbEl(tag','    function wbDialog(title')+chunk('    function wbField(body','    function wbRememberDraft()')+
chunk('    function wbSetConfig(','    const wbTaskNotice =')+
chunk('    function renderD02IfVisible()','    function wbReceiveUsage(')+
chunk('    function wbD02UsageParts(','    function initializeWorkbench()'),context);
const run=code=>vm.runInContext(code,context), tick=()=>new Promise(r=>setImmediate(r));let checks=0;
const finishInstalls=async()=>{const end=Date.now()+10000;while(run('wbD02UI.installJobs.size')){assert(Date.now()<end,'installation did not settle');await new Promise(r=>setTimeout(r,20));}await tick();};
const apiFields=editor=>['alias','provider','base','models','secret'].map(key=>editor._d02Fields[key]);
const serviceView=()=>document.getElementById('d02-service')._d02ServiceView;
function pass(name){checks++;console.log('PASS',name);}
let completed=false;process.on('beforeExit',()=>{if(!completed){console.error('FAIL: contract run ended before completion');process.exitCode=1;}});
(async()=>{
 run('renderD02Page()');assert.deepEqual(dashboard.children.map(x=>x.id),['d02-tools','d02-usage']);assert(!dashboard.textContent.includes('运行与配置'));pass('融合卡片在上、Token在下，服务／插件页同属一个上方窗口');
 assert.equal(run('wbD02UsageData().total'),null);assert(dashboard.textContent.includes('暂无调用记录'));pass('无数据不伪造 Token 数字');
 run(`wbState.usage={a:{workspaceId:'ws-a',startedAt:Date.now()-100,inputTokens:100,outputTokens:20,source:'actual'},b:{workspaceId:'ws-a',startedAt:Date.now()-100,inputTokens:5,outputTokens:null,source:'actual'},other:{workspaceId:'ws-b',startedAt:Date.now(),inputTokens:9999,outputTokens:9999,source:'actual'},estimate:{workspaceId:'ws-a',startedAt:Date.now(),inputTokens:999,outputTokens:999,source:'estimated'}};`);
 assert.equal(run('wbD02UsageData().total'),125);assert.equal(run('wbD02UsageData().output.unknown'),1);pass('用量按工作区隔离，估算与未知不混入实际合计');
 run(`wbState.usage={zero:{workspaceId:'ws-a',startedAt:Date.now()-10,inputTokens:0,outputTokens:0,source:'actual'}};`);assert.equal(run('wbD02UsageData().total'),0);pass('真实零用量与未知区分');
 vm.runInContext(chunk("      document.getElementById('d02Workbench').addEventListener('click'",'      renderAgentConfig(); renderAttachmentDraft();'),context);
 run('wbD02Focus("service")');dashboard.fire('click');assert.equal(run('wbD02UI.focus'),'token');
 run('wbD02Focus("plugins")');surface.fire('click');assert.equal(run('wbD02UI.focus'),'token');
 run('wbD02Focus("service")');dashboard.fire('click',{target:document.getElementById('d02-service')});assert.equal(run('wbD02UI.focus'),'service');
 pass('真实注册的空白事件恢复 Token，卡片点击不被空白处理器覆盖');
 const beforeExample = run('JSON.stringify(wbState.usage)');
 run('wbD02UI.previewUsage=true;renderD02Page()');assert(run('wbD02UsageData().total')>0);assert.equal(document.getElementById('d02-usage').querySelector('.d02-usage-title').getAttribute('aria-pressed'),'true');assert.equal(run('JSON.stringify(wbState.usage)'),beforeExample);run('wbD02UI.previewUsage=false;renderD02Page()');pass('隐藏示例可退出，完全独立于真实记录');
 run('renderD02Page()');run("wbD02Focus('service')");assert.equal(document.getElementById('d02-service-fold').inert,false);assert.equal(dashboard.children.length,2);pass('服务原地展开，不跳页');
 run('wbEditProfile()');const editor=document.getElementById('d02-profile-editor');assert(!editor.hidden);const fields=apiFields(editor);fields[0].value='测试配置';fields[1].value='deepseek';fields[2].value='https://api.deepseek.com';fields[3].value='model-a,model-b';assert(fields[4].disabled);pass('API 表单原地打开，未连接时禁止输入 Key');
 run('renderD02IfVisible()');assert.equal(editor._d02Fields.alias.value,'测试配置');pass('后台更新不会清空正在编辑的表单');
 serviceView().primary.fire('click');await tick();assert.equal(run('Object.values(wbState.profiles)[0].alias'),'测试配置');assert(!saved.some(x=>x.includes('secret')));pass('配置可保存，保留模型列表，不保存原始 Key');
 run('wbD02Focus("service");wbEditProfile("profile-1")');const secret=document.getElementById('d02-profile-editor')._d02Fields.secret;secret.value='PRIVATE-TEST';run('wbD02Focus("token")');assert.equal(secret.value,'');assert.equal(run('wbD02UI.editor'),null);pass('收起卡片清除临时凭据及编辑状态');
 run('wbD02Focus("service");renderD02IfVisible()');assert.equal(run('wbD02UI.focus'),'service');assert.equal(dashboard.dataset.focus,'service');pass('数据刷新保持卡片焦点，不抢回 Token');
 run('wbD02Focus("token")');assert.equal(dashboard.dataset.focus,'token');assert(document.getElementById('d02-service-fold').inert);pass('恢复默认状态，收缩内容不可键盘误入');
 run('wbD02Focus("plugins")');const market=document.getElementById('d02-plugins-fold');market.querySelectorAll('button').find(b=>b.textContent.includes('演示插件')).fire('click');await tick();assert(market.textContent.includes('演示条目'));assert(market.querySelectorAll('button').find(b=>b.textContent==='演示条目').disabled);pass('插件详情原地展开，演示条目不伪造安装');
 const search=document.getElementById('d02-plugins').querySelector('input');search.value='不存在';search.fire('input');assert(market.textContent.includes('没有匹配'));pass('搜索直接筛选列表');
 run("workspace='ws-b';renderD02Page()");assert.equal(run('wbD02UI.editor'),null);assert.equal(run('wbD02UsageData().total'),null);pass('切换工作区清理编辑状态，使用独立用量');
 // Two outer rectangles; service/plugins are aliases of the same lower window.
 for(const h of [0,200,250,280,340,350,400,480,600,800]) {
   const states={};for(const key of ['token','service','plugins']) {
     const g=run(`wbD02Geometry(${h},'${key}')`);states[key]=g;
     assert(g.service===g.tools&&g.plugins===g.tools);assert.equal(g.tools.top,0);assert.equal(g.token.bottom,h);
     assert(Math.abs(g.token.height+g.tools.height+g.gap-h)<1e-8);assert(Math.abs(g.token.top-g.tools.bottom-g.gap)<1e-8);
     assert(g.token.height>=0&&g.tools.height>=0);
   }
   assert.deepEqual(states.service,states.plugins);
   if(h){assert(states.service.token.height<states.token.token.height);assert(states.service.tools.height>states.token.tools.height);}
   for(const from of Object.values(states))for(const to of Object.values(states))for(const t of [0,.1,.25,.5,.75,.9,1]) {
     const mix=(a,b)=>a+(b-a)*t,gap=mix(from.gap,to.gap),rows=['token','tools'].map(key=>mix(from[key].height,to[key].height));
     assert(rows.every(x=>x>=0));assert(Math.abs(rows.reduce((a,b)=>a+b,0)+gap-h)<1e-8);
   }
 }
 pass('10种高度固定上下边界与单间距，两卡展开互让；内部切页几何完全相同');
 assert(!run("'pages' in wbD02UI"));context.qaPreviousProfiles=run('wbState.profiles');
 run(`wbState.profiles=Object.fromEntries(Array.from({length:12},(_,i)=>['qa'+i,{profileId:'qa'+i,alias:'配置'+i,providerType:'deepseek',supportedModels:['model'],enabled:false}]));wbD02Focus('service');renderD02Page()`);
 assert.equal(serviceView().rows.size,12);assert.equal(document.getElementById('d02-service').querySelectorAll('.d02-pager').length,0);
 run('wbState.profiles=qaPreviousProfiles;renderD02Page()');delete context.qaPreviousProfiles;
 pass('当前连续API列表完整保留12项，清理已停用分页状态而不产生隐藏页');
 run(`wbState.installations={i:{installationId:'i',name:'测试插件',version:'1',pluginId:'sample'}};wbD02UI.pluginTab='installed';wbD02UI.search='';wbD02Focus('plugins');renderD02Page()`);
 let installed=document.getElementById('d02-plugins-fold');const installedRow=installed.querySelector('.d02-plugin-item'),installedToggle=installedRow.querySelector('.d02-plugin-name');installedToggle.fire('click');await tick();
 assert(installedRow.classList.contains('is-expanded'));assert(installed.textContent.includes('配置暂不可用'));assert(installed.querySelectorAll('button').find(b=>b.textContent==='配置暂不可用').disabled);
 installedToggle.fire('click');await tick();assert(!installedRow.classList.contains('is-expanded'));assert.equal(installed.querySelector('.d02-plugin-item'),installedRow);pass('已安装插件原位展开和收回，未接入的配置禁用，条目与工具栏保留');
 run('wbEditProfile()');const form=document.getElementById('d02-profile-editor');
 assert.equal(form.querySelector('.d02-segments'),null);assert.equal(form.querySelectorAll('input').length,4);assert.equal(form.querySelectorAll('select').length,1);
 assert(form._d02Fields.alias.hidden);assert(form.querySelector('.d02-editor-name'));assert.equal(form.querySelector('.d02-edit-fields').children.length,3);pass('名称点改、服务选择和三个常用字段原地显示，没有分步菜单');
 const tokenWithoutIME=dashboard.style['--d02-token-height'];document.activeElement=null;imeAvailableOverride=300;run('wbD02ApplyLayout()');assert.equal(dashboard.style['--d02-token-height'],tokenWithoutIME);assert.equal(run('wbD02UI.normalHeight'),608);assert(!dashboard.classList.contains('is-input-lifted'));imeAvailableOverride=null;run('wbD02ApplyLayout()');pass('其他输入框的键盘遮挡不压缩未编辑D02的Token和卡片，也不污染正常高度');
 const normalFields=apiFields(form);normalFields[0].value='保留名称';normalFields[2].value='https://example.invalid';normalFields[2].focus();imeAvailableOverride=300;run('wbD02ApplyLayout()');
 assert(run('wbD02UI.keyboard'));assert(dashboard.classList.contains('is-input-lifted'));assert.equal(dashboard.style['--d02-token-height'],'280px');assert.equal(dashboard.style['--d02-tools-height'],'318px');
 normalFields[3].focus();assert.equal(document.activeElement,normalFields[3]);assert.equal(normalFields[0].value,'保留名称');assert.equal(form.querySelector('.d02-field-nav'),null);assert.equal(dashboard.clientHeight,608);pass('API编辑固定窗口不随遮挡裁切，Token接续填充余高，根高度与整份表单值保持');
 imeAvailableOverride=null;run('wbD02Focus("token")');dashboard.clientHeight=608;run('wbD02ApplyLayout()');
 for(const h of [200,240,280,320,400])for(const key of ['token','service','plugins']){
   const normal=run(`wbD02Geometry(${h},'${key}')`),oldKeyboard=run(`wbD02Geometry(${h},'${key}',true)`);assert.deepEqual(normal,oldKeyboard);
 }pass('键盘参数不再引入第二套摘要高度，几何统一使用输入前尺寸');
 run('wbD02UI.previewUsage=true;wbD02UI.selectedBucket=null;renderD02Page()');
 const bars=document.getElementById('d02-usage').querySelectorAll('.d02-bar');bars[3].fire('click');
 const tip=document.getElementById('d02-usage').querySelector('.d02-chart-tooltip');assert(!tip.hidden);assert(tip.textContent.includes('输入命中')&&tip.textContent.includes('输入未命中'));
 assert.equal(bars.filter(bar=>bar.classList.contains('is-selected')).length,1);assert.equal(bars[3].getAttribute('aria-pressed'),'true');bars[4].fire('focus');assert.equal(run('wbD02UI.selectedBucket'),4);assert(!bars[3].classList.contains('is-selected'));pass('点击／焦点只选中一柱，三类明细完整，颜色类跟随选择');
 bars[4].fire('keydown',{key:'ArrowLeft'});assert.equal(run('wbD02UI.selectedBucket'),3);bars[3].fire('keydown',{key:'Escape'});assert(tip.hidden);pass('柱图支持左右键、退出和无默认黑框的选中反馈');
 assert.equal(run('wbD02UsageParts({inputTokens:1000,cacheReadTokens:700,cacheWriteTokens:25,outputTokens:40}).miss'),300);
 assert.equal(run('wbD02UsageParts({inputTokens:1000,outputTokens:40}).miss'),null);
 assert.equal(run('wbD02UsageParts({inputTokens:100,cacheReadTokens:200}).hit'),null);
 assert.equal(run('wbD02UsageParts({inputTokens:100,cacheMissTokens:40}).hit'),60);pass('缓存命中／未命中基于输入拆分，缓存写入不混充未命中，缺失和异常保留未知');
 assert.equal(run('wbD02UsageSummary([{inputTokens:100,outputTokens:0,cacheReadTokens:0}]).total'),100);
 assert.equal(run('wbD02UsageSummary([{estimatedCost:0,currency:"CNY"}]).cost'),0);
 assert.equal(run('wbD02UsageSummary([{estimatedCost:1,currency:"CNY"},{estimatedCost:2,currency:"USD"}]).cost'),null);pass('缓存零、输出零和金额零保留，不同币种不相加');
 run('wbD02UI.previewUsage=false;wbUsageRange="month";renderD02Page()');assert.equal(run('wbD02UsageData().buckets.length'),30);run('wbUsageRange="day"');assert.equal(run('wbD02UsageData().buckets.length'),24);pass('月按30日、日按24小时细分，金额和示例未混入真实记录');
 dashboard.scrollTop=40;run('wbD02ApplyLayout()');assert.equal(dashboard.scrollTop,0);assert.equal(dashboard.style['--d02-tools-height'],run('wbD02Geometry(608,wbD02UI.focus).tools.height')+'px');
 assert(!html.includes('d02-pull'));assert(!html.includes('function wbD02Toggle('));
 assert(/\.wb-d02 \{[^}]*overflow: clip/.test(html));assert(/#comp-D02\.pool-card-unit \{[^}]*overflow: clip/.test(html));assert(html.includes('--dsh-safe-bottom: env(safe-area-inset-bottom, 0px)'));assert(html.includes('height: var(--dsh-layout-height, 100vh)'));assert(html.includes('padding: var(--pool-content-top) calc(var(--dsh-safe-right) + 15px) var(--pool-content-bottom) calc(var(--dsh-safe-left) + 15px)'));pass('单一布局状态，完整绘制高度、内容安全区和顶栏间距，D02 外部无纵向滚动，仅调用列表可独立滚动');

 // v36: preserve the header across updates and independently control each motion.
 run('wbUsageRange="week";wbD02UI.previewUsage=false;wbD02Focus("service");renderD02Page()');
 let tokenCard=document.getElementById('d02-usage'),title=tokenCard.querySelector('.d02-usage-title'),header=tokenCard.querySelector('.d02-token-header'),number=tokenCard.querySelector('.d02-number');
 const realRecords=run('JSON.stringify(wbState.usage)');title.fire('click');await tick();
 assert.equal(run('wbD02UI.focus'),'service');assert(run('wbD02UI.previewUsage'));assert.equal(title.getAttribute('aria-pressed'),'true');
 assert.equal(tokenCard.querySelector('.d02-token-header'),header);assert.equal(tokenCard.querySelector('.d02-number'),number);
 assert.equal(run('JSON.stringify(wbState.usage)'),realRecords);assert(!tokenCard.textContent.includes('布局示例'));assert(!tokenCard.querySelectorAll('button').some(b=>['看示例','退出示例','示例'].includes(b.textContent)));
 title.fire('click');await tick();assert.equal(run('wbD02UI.previewUsage'),false);pass('标题隐藏入口保留原焦点／锚点，可往返切换，不显示示例按钮或说明');
 const input=tokenCard.querySelector('.d02-stat.input')||tokenCard.querySelector('.input'),output=tokenCard.querySelector('.d02-stat.output')||tokenCard.querySelector('.output');
 assert.deepEqual(input.children.map(x=>x.tagName),['span','strong']);assert.deepEqual(output.children.map(x=>x.tagName),['span','strong']);
 const sizeBefore=number.style['--d02-number-size'];run('wbD02Focus("token")');assert.equal(tokenCard.querySelector('.d02-number'),number);assert.equal(number.style['--d02-number-size'],sizeBefore);pass('输入输出标签数值同行，展开保留总量节点与字体尺寸');
 let previous=Infinity;
 for(const text of ['123','53,760','537,600','5,376,000','53,760,000','537,600,000','5,376,000,000']){
   const size=Number(run(`wbD02NumberSize(${JSON.stringify(text)},130)`));assert(size<=previous);previous=size;
   const units=[...text].reduce((sum,c)=>sum+(/[0-9]/.test(c)?.59:.27),0);assert(units*size<=130.05);
 }pass('数值增大渐缩字号，典型大数不超过左侧预算');
 run('wbD02UI.previewUsage=true;wbD02RefreshUsage(document.getElementById("d02-usage"))');
 const filters=tokenCard.querySelector('.d02-range');filters.clientWidth=246;
 const originalHeader=tokenCard.querySelector('.d02-token-header'),buttons=filters.querySelectorAll('button');
 buttons[2].fire('click',{detail:1});assert.equal(run('wbUsageRange'),'month');assert.equal(filters.style['--d02-range-progress'],2);assert.equal(tokenCard.querySelectorAll('.d02-bar').length,30);
 assert.equal(tokenCard.querySelector('.d02-token-header'),originalHeader);assert.equal(tokenCard.querySelector('.d02-range'),filters);
 buttons[2].fire('keydown',{key:'ArrowLeft'});assert.equal(run('wbUsageRange'),'week');assert.equal(filters.style['--d02-range-progress'],1);pass('日期点击与键盘移动滑块、更新桶数，上方区域不重建');
 filters.fire('pointerdown',{clientX:100,clientY:20});filters.fire('pointermove',{clientX:160,clientY:21});assert(filters.classList.contains('is-dragging'));assert.equal(filters.style['--d02-range-progress'],2);
 filters.fire('pointerup',{clientX:160,clientY:21});assert.equal(run('wbUsageRange'),'month');assert(!filters.classList.contains('is-dragging'));buttons[1].fire('click',{detail:1});assert.equal(run('wbUsageRange'),'month');
 filters.fire('pointerdown',{clientX:100,clientY:20});buttons[1].fire('click',{detail:1});assert.equal(run('wbUsageRange'),'week');
 filters.fire('pointerdown',{clientX:100,clientY:20});filters.fire('pointermove',{clientX:155,clientY:21});filters.fire('pointercancel');assert.equal(run('wbUsageRange'),'week');assert.equal(filters.style['--d02-range-progress'],1);
 filters.fire('pointerdown',{clientX:100,clientY:20});filters.fire('pointermove',{clientX:102,clientY:55});filters.fire('pointerup');assert.equal(run('wbUsageRange'),'week');pass('日期横拖跟手提交、取消回位，抑制拖后点击且纵向移动不串台');
 for(const width of [220,260,300,340,380])for(const count of [7,24,30])for(let i=0;i<count;i++){
   const g=run(`wbD02TooltipGeometry(${width},37,${width-37},${i},${count})`);
   assert(g.left>=4-1e-8);assert(g.left+g.width<=width-4+1e-8);
   if(g.side==='left')assert(g.left+g.width<=g.barLeft-8+1e-8);else assert(g.left>=g.barRight+8-1e-8);
 }pass('5种宽度及全部日期柱条的明细菜单在边界内，左右避让选中柱条');
 tokenCard.querySelectorAll('.d02-bar')[3].fire('click');let popup=tokenCard.querySelector('.d02-chart-tooltip');assert(!popup.hidden);
 run('wbD02Focus("service")');assert(popup.hidden);assert.equal(run('wbD02UI.selectedBucket'),null);run('wbD02Focus("token")');assert(popup.hidden);assert.equal(tokenCard.querySelectorAll('.is-selected').length,0);pass('切到其他卡片立即关闭明细，返回不恢复旧选中菜单');
 run('wbD02Focus("service");wbD02Focus("token")');const staleMotion=tokenCard._d02Growth;assert(staleMotion);assert(!tokenCard.classList.contains('is-chart-ready'));
 run('wbD02Focus("plugins")');assert.equal(tokenCard._d02Growth,null);staleMotion.onEnd({target:dashboard,propertyName:'grid-template-rows'});assert(!tokenCard.classList.contains('is-chart-ready'));
 run('wbD02Focus("token")');assert.notEqual(tokenCard._d02Growth,staleMotion);dashboard.fire('transitionend',{propertyName:'grid-template-rows'});assert(tokenCard.classList.contains('is-chart-ready'));assert.equal(tokenCard._d02Growth,null);pass('柱条等待布局结束再生长，快速折返取消旧动画回调');
 run('wbD02Focus("service");wbD02Focus("token")');const replacedMotion=tokenCard._d02Growth;run('renderD02Page()');replacedMotion.onEnd({target:dashboard,propertyName:'grid-template-rows'});assert(!tokenCard.classList.contains('is-chart-ready'));assert.equal(tokenCard._d02Growth,null);
 tokenCard=document.getElementById('d02-usage');run('wbD02Focus("service");window.matchMedia=()=>({matches:true});wbD02Focus("token")');assert(tokenCard.classList.contains('is-chart-ready'));assert.equal(tokenCard._d02Growth,null);run('window.matchMedia=()=>({matches:false})');pass('重建清理脱离节点的回调；减少动态效果时直接显示，无遗留等待');
 // v37: date changes update values and the bar layer, never replay section reveals.
 run('workspace="ws-a";wbD02UI.previewUsage=true;wbD02UI.usageDetails=false;wbUsageRange="week";wbD02UI.focus="token";renderD02Page();wbD02UI.previewUsage=true;wbD02RefreshUsage(document.getElementById("d02-usage"))');
 tokenCard=document.getElementById('d02-usage');dashboard.fire('transitionend',{propertyName:'grid-template-rows'});
 const view=tokenCard._d02UsageView;
 const stableSelectors=['.d02-token-body','.d02-breakdown','.d02-chart-frame','.d02-chart-plot','.d02-y-axis','.d02-chart','.d02-chart-labels','.d02-range-window','.d02-range','.d02-calls-tab','.d02-call-list','.d02-usage-details'];
 const stableNodes=stableSelectors.map(s=>tokenCard.querySelector(s)),axisNodes=[...view.axis],labelNodes=[...view.labels],gridNodes=view.svg.children.filter(node=>node.tagName==='line'),categoryNodes=tokenCard.querySelectorAll('.d02-category'),counterNodes=tokenCard.querySelectorAll('.d02-counter'),barLayer=view.bars;
 const sameNodes=(actual,expected)=>assert(actual.length===expected.length&&actual.every((node,i)=>node===expected[i]),'node identities must remain stable');
 const assertStable=()=>{
   stableSelectors.forEach((s,i)=>assert(tokenCard.querySelector(s)===stableNodes[i],s+' identity'));
   sameNodes(view.axis,axisNodes);sameNodes(view.labels,labelNodes);sameNodes(view.svg.children.filter(node=>node.tagName==='line'),gridNodes);
   sameNodes(tokenCard.querySelectorAll('.d02-category'),categoryNodes);sameNodes(tokenCard.querySelectorAll('.d02-counter'),counterNodes);assert(view.bars===barLayer);
 };
 const barsBefore=[...view.groups];run('wbD02SetRange(document.getElementById("d02-usage"),"month")');assertStable();
 assert.equal(view.groups.length,30);assert.notEqual(view.groups[0],barsBefore[0]);assert(tokenCard.classList.contains('is-chart-ready'));
 const monthBars=[...view.groups];run('wbD02SetRange(document.getElementById("d02-usage"),"month")');sameNodes(view.groups,monthBars);assertStable();
 pass('日期切换保留小卡片、轴线网格和顶部日期／调用入口，只替换柱条；重复日期不重放');
 for(const [key,value] of Object.entries({hit:'30,240',miss:'11,760',output:'11,760'})){
   const counter=view.counters[key];assert.equal(counter.getAttribute('aria-label'),value);assert(counter._d02Counter);
   assert(counter.querySelectorAll('.d02-digit-reel').every(reel=>reel.parentElement.getAttribute('aria-hidden')==='true'));
   for(const reel of counter.querySelectorAll('.d02-digit-reel'))reel.fire('animationend',{animationName:'d02-number-roll'});
   assert.equal(counter._d02Counter,null);assert.equal(counter.textContent,value);
 }
 pass('三个分类数字滚动后准确收束，无障碍只读取目标值，滚轴字符不被重复朗读');
 const unchangedUsage=run('JSON.stringify(wbState.usage)'),rangeValues={};
 for(const range of ['day','week','month']){
   run(`wbD02SetRange(document.getElementById('d02-usage'),'${range}')`);assertStable();rangeValues[range]=run('wbD02UsageData().total');
   const current=view.counters.hit._d02Counter;if(current)current.finish();
 }
 assert.deepEqual(rangeValues,{day:21376,week:39680,month:53760});assert.equal(run('JSON.stringify(wbState.usage)'),unchangedUsage);
 pass('同一组预览调用按日期筛选得到不同数字，预览仍不写入真实记录');
 run('globalThis.qaCounter=wbEl("strong");wbD02SetCounter(qaCounter,129);wbD02SetCounter(qaCounter,134,true)');
 const qa=context.qaCounter;assert.equal(qa.querySelectorAll('.d02-digit-reel').length,2);assert.equal(qa._d02Counter.cells[0].text,'1');
 assert.deepEqual(Array.from(qa._d02Counter.cells).filter(cell=>cell.reel).map(cell=>cell.direction),[-1,1]);
 assert(qa.querySelectorAll('.d02-digit-sizer').every(s=>s.textContent==='0'));
 const sameJob=qa._d02Counter;run('wbD02SetCounter(qaCounter,134,true)');assert.equal(qa._d02Counter,sameJob);
 for(const reel of qa.querySelectorAll('.d02-digit-reel'))reel.fire('animationend',{animationName:'d02-number-roll'});
 assert.equal(qa.textContent,'134');assert.equal(qa._d02Counter,null);
 run('wbD02SetCounter(qaCounter,999);wbD02SetCounter(qaCounter,1000,true)');assert.equal(qa.querySelectorAll('.d02-digit-reel').length,4);assert(!qa._d02Counter.cells.some(cell=>cell.full));
 assert.deepEqual(Array.from(qa._d02Counter.cells).filter(cell=>cell.reel).map(cell=>cell.direction),[1,-1,1,-1]);assert(qa._d02Counter.cells.some(cell=>cell.separator&&cell.resizing));qa._d02Counter.finish();assert.equal(qa.textContent,'1,000');
 pass('逐位只滚动变化的数字；相同目标不重播；跨整数位数仍逐位交替，首位与逗号同步收展');
 run('wbD02SetCounter(qaCounter,100);wbD02SetCounter(qaCounter,188,true)');
 const staleCounterJob=qa._d02Counter;
 context.getComputedStyle=()=>({transform:'matrix(1, 0, 0, 1, 0, -18)',fontSize:'15px'});
 assert.equal(run('wbD02ReadCounter(qaCounter)'),'191');run('wbD02SetCounter(qaCounter,150,true)');const latestCounterJob=qa._d02Counter;
 assert.notEqual(latestCounterJob,staleCounterJob);assert.equal(latestCounterJob.cells[1].from,9);staleCounterJob.finish();assert.equal(qa._d02Counter,latestCounterJob);
 assert.equal(qa.getAttribute('aria-label'),'150');latestCounterJob.finish();assert.equal(qa.textContent,'150');delete context.getComputedStyle;
 run('wbD02SetRange(document.getElementById("d02-usage"),"day")');const oldDayJob=view.counters.hit._d02Counter;
 run('wbD02SetRange(document.getElementById("d02-usage"),"week")');const latestRangeJob=view.counters.hit._d02Counter;oldDayJob?.finish();assert.equal(view.counters.hit._d02Counter,latestRangeJob);
 run('wbD02CancelUsageCounters()');assert.equal(view.counters.hit.textContent,'22,320');assert.equal(view.counters.output.textContent,'8,680');assertStable();
 pass('快速改值从当前可见滚轴接续，旧完成回调不能覆盖最新数字或日期');
 run('wbD02SetCounter(qaCounter,0,true)');assert.equal(qa.getAttribute('aria-label'),'0');qa._d02Counter?.finish();assert.equal(qa.textContent,'0');
 run('wbD02SetCounter(qaCounter,null,true)');assert.equal(qa.textContent,'—');assert.equal(qa._d02Counter,null);
 run('wbD02SetCounter(qaCounter,100,true)');assert.equal(qa.textContent,'100');assert.equal(qa._d02Counter,null);
 run('wbD02SetCounter(qaCounter,120,true);wbD02SetCounter(qaCounter,120,false)');assert.equal(qa.textContent,'120');assert.equal(qa._d02Counter,null);
 run('window.matchMedia=()=>({matches:true});wbD02SetCounter(qaCounter,130,true)');assert.equal(qa.textContent,'130');assert.equal(qa._d02Counter,null);run('window.matchMedia=()=>({matches:false})');
 pass('零与未知值保留原含义；取消和减少动态效果时直接显示最新数值');
 run(`wbD02UI.previewUsage=false;const now37=Date.now();wbState.usage={
   old:{workspaceId:'ws-a',startedAt:now37-20*86400000,inputTokens:1000,outputTokens:300,cacheReadTokens:600,modelId:'month-model',source:'actual'},
   week:{workspaceId:'ws-a',startedAt:now37-3*86400000,inputTokens:200,outputTokens:80,cacheReadTokens:120,modelId:'week-model',source:'actual'},
   day:{workspaceId:'ws-a',startedAt:now37-2*3600000,inputTokens:30,outputTokens:8,cacheReadTokens:20,modelId:'day-model',source:'actual'}
 };wbD02SetRange(document.getElementById('d02-usage'),'month');`);
 let picked=view.data.buckets.findIndex(x=>x.records.some(r=>r.modelId==='month-model'));view.groups[picked].fire('click');assert(!view.tooltip.hidden);assert(view.tooltip.textContent.includes('1,300'));
 run('wbD02SetRange(document.getElementById("d02-usage"),"day")');assert(view.tooltip.hidden);assert.equal(run('wbD02UI.selectedBucket'),null);assert.equal(view.groups.length,24);
 picked=view.data.buckets.findIndex(x=>x.count);view.groups[picked].fire('click');
 assert.deepEqual(view.tooltip.querySelectorAll('.d02-tooltip-row').map(row=>row.querySelector('strong').textContent),['20','10','8']);assert(view.tooltip.textContent.includes('38'));assertStable();
 pass('换日期清掉旧选中，随后点击柱条读取最新缓存／输出和合计，无旧闭包数据');
 const detailsRoot=view.details,detailButton=view.detailsButton,detailBars=[...view.groups];detailButton.fire('click');await tick();assert(!detailsRoot.inert);assert(view.chartPage.inert);assert.equal(detailButton.getAttribute('aria-selected'),'true');assert(detailsRoot.textContent.includes('day-model'));sameNodes(view.groups,detailBars);
 run('wbD02SetRange(document.getElementById("d02-usage"),"week")');assert.equal(view.data.records.length,2);assert(view.details===detailsRoot);assert(view.detailsButton===detailButton);assertStable();assert.equal(view.counters.hit.getAttribute('aria-label'),'140');assert(detailsRoot.inert);run('wbD02CancelUsageCounters()');
 const barsInDetails=[...view.groups];detailButton.fire('click');await tick();assert(!detailsRoot.inert);assert.equal(view.callRows.size,2);assert.equal(detailButton.getAttribute('aria-selected'),'true');sameNodes(view.groups,barsInDetails);assertStable();
 run('wbD02SetRange(document.getElementById("d02-usage"),"week")');assert(detailsRoot.inert);assert(!view.chartPage.inert);sameNodes(view.groups,barsInDetails);
 pass('日期／调用入口保留容器，日期返回图表，调用读取当期全部记录；往返不重建正文');
 run('wbD02SetRange(document.getElementById("d02-usage"),"month")');assert(view.counters.hit._d02Counter);const collapseJob=view.counters.hit._d02Counter;
 run('wbD02Focus("service")');assert.equal(view.counters.hit._d02Counter,null);assert.equal(view.counters.hit.textContent,'740');collapseJob.finish();assert.equal(view.counters.hit.textContent,'740');
 run('wbD02Focus("token");wbD02SetRange(document.getElementById("d02-usage"),"day")');const detachedCounter=view.counters.hit,detachJob=detachedCounter._d02Counter;assert(detachJob);
 run('renderD02Page()');assert.equal(detachedCounter._d02Counter,null);const newCard=document.getElementById('d02-usage');assert.notEqual(newCard,tokenCard);detachJob.finish();assert.equal(newCard._d02UsageView.counters.hit.textContent,'20');
 pass('收起与重建取消所有临时数值作业，脱离节点的旧回调不影响新卡片');
 run('wbD02SetCounter(qaCounter,99999);wbD02SetCounter(qaCounter,100000,true)');
 assert(!qa._d02Counter.cells.some(cell=>cell.full));assert(qa._d02Counter.cells.filter(cell=>cell.reel).length>1);assert.equal(qa.getAttribute('aria-label'),'10万');
 await new Promise(resolve=>setTimeout(resolve,450));assert.equal(qa._d02Counter,null);assert.equal(qa.textContent,'10万');assert(!qa.classList.contains('is-rolling'));
 pass('跨紧凑单位仍逐位交替，单位不整体滚动，缺少animationend时超时准确收束');
 run('wbD02CancelTokenGrowth();wbD02CancelUsageCounters();wbD02FinishCounter(qaCounter)');
 // v38: one bar outline, persistent page window, and per-call statistics.
 run('wbD02UI.previewUsage=true;wbD02UI.usageDetails=false;wbUsageRange="month";wbD02RefreshUsage(document.getElementById("d02-usage"))');
 const card38=document.getElementById('d02-usage'),view38=card38._d02UsageView;
 for(const range of ['day','week','month']){
   run(`wbD02SetRange(document.getElementById('d02-usage'),'${range}')`);
   const ids=new Set();
   for(const group of view38.groups){
     const clip=group.querySelector('defs').firstElementChild,outer=clip.firstElementChild,stack=group.querySelector('.d02-bar-stack');
     assert(!ids.has(clip.id));ids.add(clip.id);assert.equal(stack.getAttribute('clip-path'),`url(#${clip.id})`);
     let bottom=134,total=0;
     for(const segment of stack.querySelectorAll('rect')){
       const height=Number(segment.getAttribute('height')),y=Number(segment.getAttribute('y'));
       assert.equal(Number(segment.getAttribute('rx')),0);assert(Math.abs(y-(bottom-height))<1e-8);bottom=y;total+=height;
       assert.equal(segment.getAttribute('x'),outer.getAttribute('x'));assert.equal(segment.getAttribute('width'),outer.getAttribute('width'));
     }
     assert(Math.abs(total-Number(outer.getAttribute('height')))<1e-8);assert(Math.abs(bottom-Number(outer.getAttribute('y')))<1e-8);
     if(total)assert(Number(outer.getAttribute('rx'))>0);
   }
 }
 pass('24／7／30柱共享整柱圆角轮廓，内部色段无圆角和缝隙，高度与总量严格一致');
 const stage38=view38.stage,chartPage38=view38.chartPage,details38=view38.details,barGroups38=[...view38.groups],header38=card38.querySelector('.d02-token-header');
 assert(chartPage38.parentElement===stage38&&details38.parentElement===stage38);assert.equal(stage38.children.length,2);
 assert(!card38.querySelector('.d02-usage-footer'));assert(!card38.querySelector('.d02-legend'));
 assert.equal(card38.querySelector('.d02-range').querySelectorAll('button').length,4);
 assert(view38.detailsButton===card38.querySelector('.d02-calls-tab'));assert.equal(view38.detailsButton.querySelector('small').textContent,'7 次请求');
 view38.detailsButton.fire('click');await tick();
 assert(!details38.inert&&chartPage38.inert);assert.equal(chartPage38.getAttribute('aria-hidden'),'true');assert.equal(details38.getAttribute('aria-hidden'),'false');
 assert(!details38.hidden&&!chartPage38.hidden);sameNodes(view38.groups,barGroups38);assert.equal(run('wbUsageRange'),'month');assert.equal(card38.querySelector('.d02-range').style['--d02-range-progress'],3);
 const selectedBefore=run('wbD02UI.selectedBucket');view38.groups[0].fire('click');assert.equal(run('wbD02UI.selectedBucket'),selectedBefore);assert(view38.tooltip.hidden);
 assert.equal(card38.querySelector('.d02-number')._d02CounterText,'53,760');assert.equal(view38.counters.hit.getAttribute('aria-label'),'30,240');assert.equal(view38.categoryLabels.hit.textContent,'输入命中');
 assert.equal(view38.callRows.size,7);assert(!details38.querySelector('.d02-pager'));assert.deepEqual(view38.callList.children.map(row=>row.getAttribute('data-request-id')),['layout-example-6','layout-example-5','layout-example-4','layout-example-3','layout-example-2','layout-example-1','layout-example-0']);
 for(const entry of view38.callRows.values()){assert(entry.detail.inert);assert.equal(entry.summary.getAttribute('aria-expanded'),'false');assert.deepEqual(entry.summary.children.map(node=>node.tagName),['strong','span','time']);assert(!entry.summary.textContent.includes('来源'));assert(!entry.summary.textContent.includes('输入'));}
 pass('日期／调用四段一体，无底部重复图例；当期请求数、最新排序和简洁长条默认展开全部记录');
 const rows39=[...view38.callList.children],first39=view38.callRows.get('layout-example-6'),second39=view38.callRows.get('layout-example-5');
 first39.summary.fire('click');await tick();assert.equal(run('wbD02UI.selectedCall'),'layout-example-6');assert(first39.row.classList.contains('is-expanded'));assert(!first39.detail.inert);assert.equal(view38.counters.hit.getAttribute('aria-label'),'5,256');assert.equal(view38.counters.output.getAttribute('aria-label'),'2,044');assert.equal(view38.categoryLabels.hit.textContent,'本次命中');
 second39.summary.fire('click');await tick();assert.equal(run('wbD02UI.selectedCall'),'layout-example-5');assert(first39.detail.inert&&!second39.detail.inert);assert.equal(view38.callList.querySelectorAll('.is-expanded').length,1);assert.equal(view38.counters.hit.getAttribute('aria-label'),'6,768');assert.equal(card38.querySelector('.d02-number')._d02CounterText,'53,760');
 second39.summary.fire('keydown',{key:'Escape'});assert.equal(run('wbD02UI.selectedCall'),null);assert.equal(view38.counters.hit.getAttribute('aria-label'),'30,240');assert(!view38.callList.classList.contains('has-expanded'));sameNodes(view38.callList.children,rows39);sameNodes(view38.groups,barGroups38);
 pass('单条展开只显示对应分类用量，另选／收回恢复日期合计，行节点和图表保持稳定');
 const control39=card38.querySelector('.d02-range'),tabs39=control39.querySelectorAll('button');
 tabs39[3].fire('keydown',{key:'ArrowLeft'});assert.equal(run('wbD02UI.usageDetails'),false);assert.equal(run('wbUsageRange'),'month');sameNodes(view38.groups,barGroups38);
 control39.clientWidth=246;control39.fire('pointerdown',{clientX:100,clientY:20});control39.fire('pointermove',{clientX:160,clientY:20});control39.fire('pointerup');assert.equal(run('wbD02UI.usageDetails'),true);assert.equal(control39.style['--d02-range-progress'],3);assert.equal(run('wbUsageRange'),'month');
 control39.fire('pointerdown',{clientX:100,clientY:20});control39.fire('pointermove',{clientX:40,clientY:20});control39.fire('pointercancel');assert.equal(run('wbD02UI.usageDetails'),true);assert.equal(control39.style['--d02-range-progress'],3);
 tabs39[3].fire('keydown',{key:'Home'});assert.equal(run('wbD02UI.usageDetails'),false);assert.equal(run('wbUsageRange'),'day');assert.equal(view38.detailsButton.querySelector('small').textContent,'2 次请求');
 tabs39[0].fire('keydown',{key:'End'});assert.equal(run('wbD02UI.usageDetails'),true);assert.equal(view38.callRows.size,2);assert.equal(run('wbUsageRange'),'day');
 pass('四段滑块点击、键盘与横拖一致，取消回当前调用段；切日期回图表并更新当期请求数');
 run(`wbD02UI.previewUsage=false;wbD02UI.selectedCall=null;const now38=Date.now();wbState.profiles.p38={profileId:'p38',alias:'测试服务',enabled:true,supportedModels:['Demo'],providerType:'deepseek'};wbState.usage={
   a:{requestId:'real-call',workspaceId:'ws-a',profileId:'p38',startedAt:now38-1000,inputTokens:30,outputTokens:0,cacheReadTokens:20,cacheWriteTokens:2,estimatedCost:0,currency:'CNY',modelId:'zero-call',status:'completed',source:'actual'},
   b:{requestId:'estimate-call',workspaceId:'ws-a',startedAt:now38-2000,inputTokens:200,outputTokens:30,modelId:'estimate-model',status:'估算',source:'estimated'},
   c:{requestId:'unknown-call',workspaceId:'ws-a',startedAt:now38-3000,inputTokens:100,outputTokens:null,estimatedCost:3,modelId:'unknown-model',source:'actual'},
   other:{requestId:'other-call',workspaceId:'ws-b',startedAt:now38-1000,inputTokens:999,outputTokens:999,source:'actual'},
   old:{requestId:'old-call',workspaceId:'ws-a',startedAt:now38-40*86400000,inputTokens:999,outputTokens:999,source:'actual'}
 };wbD02RefreshUsage(document.getElementById('d02-usage'));`);
 const untouched38=run('JSON.stringify(wbState)'),real39=view38.callRows.get('real-call'),estimate39=view38.callRows.get('estimate-call'),unknown39=view38.callRows.get('unknown-call');
 assert.equal(view38.detailsButton.querySelector('small').textContent,'2 次请求');assert.equal(real39.requests.textContent,'请求 1');assert.equal(estimate39.requests.textContent,'请求 —');assert.equal(view38.callRows.size,3);
 real39.summary.fire('click');await tick();assert.equal(view38.counters.output.getAttribute('aria-label'),'0');assert(real39.detail.textContent.includes('估算花费0 CNY'));assert(real39.detail.textContent.includes('缓存写入2'));assert(real39.detail.textContent.includes('服务测试服务'));assert(!real39.summary.textContent.includes('估算花费'));
 estimate39.summary.fire('click');await tick();assert.equal(view38.counters.hit.getAttribute('aria-label'),'—');assert.equal(view38.counters.output.getAttribute('aria-label'),'30');assert(estimate39.detail.textContent.includes('来源估算'));assert.equal(card38.querySelector('.d02-number')._d02CounterText,'130');
 unknown39.summary.fire('click');await tick();assert.equal(view38.counters.output.getAttribute('aria-label'),'—');assert(!unknown39.detail.textContent.includes('估算花费'));assert.equal(run('JSON.stringify(wbState)'),untouched38);
 pass('请求数按当期工作区实际记录统计，估算不伪造请求；展开保留零／未知及完整币种花费');
 real39.summary.fire('click');await tick();view38.callList.scrollTop=99;
 run('wbState.usage.a.startedAt=Date.now()-4000;wbState.usage.a.inputTokens=40;wbState.usage.a.cacheReadTokens=25;wbD02RefreshUsage(document.getElementById("d02-usage"))');
 assert.equal(view38.callList.children.at(-1),real39.row);assert.equal(run('wbD02UI.selectedCall'),'real-call');assert.equal(view38.counters.hit.getAttribute('aria-label'),'25');assert.equal(view38.callList.scrollTop,99);
 run('delete wbState.usage.a;wbD02RefreshUsage(document.getElementById("d02-usage"))');assert.equal(run('wbD02UI.selectedCall'),null);assert(!view38.callRows.has('real-call'));assert(real39.row.parentElement===null);assert.equal(view38.callList.querySelectorAll('.is-expanded').length,0);assert.equal(view38.detailsButton.querySelector('small').textContent,'1 次请求');
 pass('调用刷新按请求身份保持选中与滚动，排序变化不串条，删除选中条自动收回');
 unknown39.summary.fire('click');await tick();const innerScroll39=[];view38.callList.clientHeight=200;view38.callList.scrollTop=100;view38.callList.getBoundingClientRect=()=>({top:100,height:200});unknown39.row.getBoundingClientRect=()=>({top:400,height:80});view38.callList.scrollTo=options=>innerScroll39.push(options);
 run('wbD02RevealCall(document.getElementById("d02-usage"))');assert.equal(innerScroll39.at(-1).top,280);assert.equal(innerScroll39.at(-1).behavior,'smooth');assert.equal(dashboard.scrollTop,0);
 run('window.matchMedia=()=>({matches:true});wbD02RevealCall(document.getElementById("d02-usage"))');assert.equal(innerScroll39.at(-1).behavior,'auto');run('window.matchMedia=()=>({matches:false})');
 run('wbD02Focus("service")');const innerCount39=innerScroll39.length;run('wbD02RevealCall(document.getElementById("d02-usage"))');assert.equal(innerScroll39.length,innerCount39);assert.equal(run('wbD02UI.selectedCall'),null);assert.equal(run('wbD02UI.usageDetails'),false);assert(chartPage38.inert&&details38.inert);
 pass('展开只对内层列表平滑避让，减少动态效果直达目标，切卡片后旧滚动回调停止');
 run('wbD02Focus("token");wbD02SetRange(document.getElementById("d02-usage"),"day")');
 for(let i=0;i<8;i++){run(`wbD02SetRange(document.getElementById('d02-usage'),'${i%2===0?'calls':'day'}')`);assert.equal(run('wbD02UI.usageDetails'),i%2===0);assert(view38.stage===stage38);assert.equal(details38.inert,i%2===1);assert.equal(chartPage38.inert,i%2===0);}
 dashboard.fire('transitionend',{propertyName:'grid-template-rows'});assert(card38.classList.contains('is-chart-ready'));run('wbD02Focus("service")');assert(card38.classList.contains('is-chart-ready'));assert(chartPage38.inert&&details38.inert);assert(!view38.counters.hit._d02Counter);
 assert(document.getElementById('d02-service').querySelector('.d02-service-overview'));assert(!document.getElementById('d02-service')._d02ServiceView.select.inert);run('wbD02Focus("token")');assert(!card38.classList.contains('is-chart-ready'));assert(card38._d02Growth);
 pass('快速日期／调用往返保持唯一路由，收缩保留柱条渐退并禁用内部焦点，再开等待布局');
 run('wbD02Focus("plugins")');const plugins38=document.getElementById('d02-plugins');assert(!plugins38.querySelector('.d02-plugin-toolbar').inert&&!plugins38.querySelector('.d02-plugin-counts').inert);run('wbD02Focus("token")');assert(plugins38.querySelector('.d02-plugin-toolbar').inert&&!plugins38.querySelector('.d02-plugin-counts').inert);
 run('wbState.usage={};wbD02UI.usageDetails=true;wbD02UI.selectedCall="deleted";wbD02RefreshUsage(document.getElementById("d02-usage"),"details")');assert.equal(run('wbD02UI.selectedCall'),null);assert(details38.textContent.includes('暂无调用记录'));assert.equal(view38.callRows.size,0);assert.equal(view38.detailsButton.querySelector('small').textContent,'0 次请求');
 for(const key of ['hit','miss','output'])assert.equal(view38.counters[key].getAttribute('aria-label'),'—');
 run('wbD02SetRange(document.getElementById("d02-usage"),"day")');assert(!chartPage38.inert&&details38.inert);assert.equal(card38.querySelector('.d02-number').textContent,'—');
 run('wbD02UI.usageDetails=true;wbD02UI.selectedCall="old-workspace";workspace="ws-b";renderD02Page()');assert.equal(run('wbD02UI.usageDetails'),false);assert.equal(run('wbD02UI.selectedCall'),null);assert.equal(run('wbD02UI.previewUsage'),false);
 run('wbD02UI.usageDetails=true;wbD02UI.selectedCall=null;currentPoolSlot=0');
 const callsOff39=run('wbD02UI.usageDetails');run('wbD02SetRange(document.getElementById("d02-usage"),"month");wbD02SelectCall(document.getElementById("d02-usage"),"unknown-call")');assert.equal(run('wbD02UI.usageDetails'),callsOff39);assert.equal(run('wbD02UI.selectedCall'),null);
 context.oldDetached39=card38;run('currentPoolSlot=1');run('wbD02SelectCall(globalThis.oldDetached39,"unknown-call")');assert.equal(run('wbD02UI.selectedCall'),null);
 run('wbD02CancelTokenGrowth();wbD02CancelUsageCounters()');
 pass('空数据和切换工作区清除旧调用／选中，不遗留数字、明细或预览状态');
 run(`wbState.usage={keep39:{requestId:'keep39',workspaceId:'ws-b',startedAt:Date.now()-1000,modelId:'keep39-model',source:'actual',inputTokens:100,outputTokens:20,cacheReadTokens:60}};wbD02UI.usageDetails=false;wbD02RefreshUsage(document.getElementById('d02-usage'));wbD02SetRange(document.getElementById('d02-usage'),'calls');wbD02SelectCall(document.getElementById('d02-usage'),'keep39');`);
 const beforeRebuild39=document.getElementById('d02-usage');beforeRebuild39._d02UsageView.callList.scrollTop=73;run('renderD02Page()');const afterRebuild39=document.getElementById('d02-usage');assert(afterRebuild39!==beforeRebuild39);assert.equal(afterRebuild39._d02UsageView.callList.scrollTop,73);assert.equal(run('wbD02UI.selectedCall'),'keep39');
 run('wbD02SelectCall(globalThis.oldDetached39,"unknown-call")');assert.equal(run('wbD02UI.selectedCall'),'keep39');run('wbD02CancelTokenGrowth();wbD02CancelUsageCounters()');
 pass('完整数据刷新保留当前工作区调用位置与请求身份，脱离节点的点击不能覆盖新页面');
 // Service reconstruction: use production config/balance setters; only service view nodes may refresh.
 run(`workspace='ws-service41';wbServices={};wbState.profiles={};wbState.balances={};renderD02Page();wbD02Focus('service')`);
 const service41=document.getElementById('d02-service'),sv41=service41._d02ServiceView,hero41=service41.querySelector('.d02-service-overview');
 const token41=document.getElementById('d02-usage'),plugin41=document.getElementById('d02-plugins'),model41=sv41.model;
 run('wbD02Focus("token")');assert(sv41.select.inert&&sv41.rail.inert&&sv41.editor.inert);run('wbD02Focus("service")');
 assert.equal(service41.querySelector('.d02-service-overview'),hero41);assert.equal(sv41.model,model41);assert(!sv41.select.inert);assert.equal(service41.querySelector('.d02-summary'),null);
 pass('服务共用常驻模型／状态头部，双向展开保留节点；收起禁用模型选择和内部操作');
 sv41.tracks[0].buttons[0].fire('click');sv41.tracks[1].buttons[1].fire('click');await tick();
 assert.equal(run('wbConfig().reasoningLevel'),'low');assert.equal(run('wbConfig().workMode'),'chat');assert.equal(run('wbConfig().permissionMode'),'workspace-write');
 assert.equal(document.getElementById('d02-usage'),token41);assert.equal(document.getElementById('d02-plugins'),plugin41);assert.equal(document.getElementById('d02-service'),service41);
 assert.equal(sv41.tracks[0].buttons[0].getAttribute('aria-checked'),'true');sv41.tracks[0].buttons[0].fire('keydown',{key:'ArrowRight'});assert.equal(run('wbConfig().reasoningLevel'),'medium');
 assert.deepEqual(Array.from(sv41.tracks,track=>track.key),['reasoningLevel','permissionMode']);assert.deepEqual(Array.from(sv41.tracks[0].buttons,button=>button.textContent),['低','中','高']);pass('推理低中高与权限两组直接保存，键盘一致；无模式切换，其他卡片和内部页不重建');
 assert.equal(sv41.rail.children.length,1);assert(sv41.rail.firstElementChild.classList.contains('d02-empty'));assert.equal(sv41.title.textContent,'API 配置 · 0');
 sv41.primary.fire('click');await tick();assert.equal(run('wbD02UI.editor.mode'),'edit');run('wbD02CloseEditor()');pass('零配置显示空状态，仅底部一处新增API，点击原位打开，不虚构已有服务');
 run(`wbState.profiles={a41:{profileId:'a41',alias:'服务 A',credentialRef:'test-ref-a41',providerType:'deepseek',enabled:true,connectionState:'unverified',baseUrl:'https://api.example.test',supportedModels:['shared','a-model']},b41:{profileId:'b41',alias:'服务 B',credentialRef:'test-ref-b41',providerType:'openai',enabled:true,connectionState:'connected',baseUrl:'https://example.test/v1',supportedModels:['shared','b-model']},off41:{profileId:'off41',alias:'已停用服务',providerType:'test',enabled:false,connectionState:'connected',supportedModels:['off-model']}};wbState.configs[workspace]={...wbConfig(),providerProfileId:'a41',modelId:'shared'};wbD02RefreshService()`);
 assert.equal(sv41.rail.children.length,3);const beforeBrowse41=run('JSON.stringify(wbConfig())');
 sv41.rail.scrollTop=65;sv41.rail.fire('scroll');assert.equal(run('JSON.stringify(wbConfig())'),beforeBrowse41);assert.equal(service41.querySelector('.d02-profile-nav'),null);
 const railMoves41=[];sv41.rail.scrollTo=o=>railMoves41.push(o);const stableRows41=[...sv41.rail.children];run('wbD02RefreshService()');assert.deepEqual([...sv41.rail.children],stableRows41);assert.equal(sv41.rail.scrollTop,65);
 pass('API原生纵向浏览不改绑定，刷新保留三个短条节点和位置，无切页导航');
 let bCard41=sv41.rail.children[1];bCard41.querySelector('.d02-profile-name').fire('click');bCard41.querySelector('.d02-profile-actions').firstElementChild.fire('click');await tick();
 assert.equal(run('wbConfig().providerProfileId'),'b41');assert.equal(run('wbConfig().modelId'),'shared');assert(bCard41.classList.contains('is-current'));assert.equal(bCard41.querySelector('.d02-profile-actions').firstElementChild.textContent,'当前');
 assert.equal(document.getElementById('d02-usage'),token41);assert.equal(sv41.model,model41);pass('使用 API 显式绑定并保留兼容模型，当前色彩和摘要同步，其他卡片不刷新');
 const choice41=Object.entries(sv41.patches).find(([,v])=>v.providerProfileId==='a41'&&v.modelId==='a-model')[0];sv41.select.value=choice41;sv41.select.fire('change');
 assert.equal(run('wbConfig().modelId'),'a-model');assert.equal(run('wbConfig().providerProfileId'),'a41');assert.equal(model41.textContent,'a-model');
 sv41.rail.children[1].querySelector('.d02-profile-actions').firstElementChild.fire('click');await tick();assert.equal(run('wbConfig().modelId'),'shared');
 pass('原模型名位置可选择真实模型；使用不兼容服务选择其首个支持模型，不继承非法模型');
 run(`wbState.configs[workspace]={...wbConfig(),providerProfileId:'off41',modelId:'off-model'};wbD02SyncService(document.getElementById('d02-service')._d02ServiceView)`);
 assert.equal(sv41.select.value,'unavailable');assert(sv41.select.children.find(o=>o.value==='unavailable').disabled);assert(sv41.status.textContent.includes('已停用'));assert.equal(run('wbConfig().providerProfileId'),'off41');assert.equal(sv41.balance.textContent,'余额 —');
 run(`wbReceiveBalance({profileId:'off41',status:'ready',value:0,currency:'CNY',fetchedAt:Date.now()},false);wbD02SyncService(document.getElementById('d02-service')._d02ServiceView)`);
 assert(sv41.balance.textContent.includes('¥0'));assert.equal(run('wbState.balances.off41.status'),'zero');assert(sv41.rows.get("off41").balance.disabled);
 pass('停用／缺失模型诚实保留原配置；未知余额显示—，真实零余额保留，停用不能查询');
 const params41=sv41.params;document.activeElement=null;run('wbEditProfile("a41")');const edit41=sv41.editor,inputs41=apiFields(edit41);
 assert.equal(inputs41.length,5);assert.equal(document.activeElement,null);assert.equal(sv41.model,model41);assert.equal(sv41.params,params41);assert(sv41.rail.inert&&!edit41.inert&&sv41.setup.inert);assert(service41.classList.contains('is-editing'));
 const cancelledSubmit41=run('wbD02UI.editor.submit');inputs41[4].value='NOT-STORED-41';sv41.cancel.fire('click');await tick();
 assert.equal(inputs41[4].value,'');assert.equal(edit41._d02Fields.alias,inputs41[0]);assert(edit41.inert&&!sv41.rail.inert);assert(!service41.classList.contains('is-editing'));assert.equal(document.getElementById('d02-usage'),token41);
 pass('名称与三个字段不自动唤键盘，原参数节点折成摘要；关闭保留退场节点并立即清除 Key 与交互');
 const cancelledConfig41=run('JSON.stringify(wbState.profiles)');inputs41[0].value='取消后的假改动';await cancelledSubmit41();await tick();assert.equal(run('JSON.stringify(wbState.profiles)'),cancelledConfig41);
 pass('已经关闭的表单保存回调不能提交旧草稿');
 dashboard.clientHeight=365;document.activeElement=null;run('wbEditProfile("a41")');assert(!run('wbD02UI.keyboard'));assert(!dashboard.classList.contains('is-service-compact'));assert(sv41.params.inert);
 assert.equal(edit41.querySelector('.d02-field-nav'),null);assert.equal(edit41.querySelectorAll('input').length,4);run('wbD02CloseEditor()');dashboard.clientHeight=608;run('wbD02ApplyLayout()');
 pass('短窗口仍保留完整表单与摘要，固定行距通过唯一表单区滚动浏览，不再投影单字段');
 run(`globalThis.revoked41=[];wbServices.storeCredential=()=>new Promise(resolve=>{globalThis.resolveCredential41=resolve});wbServices.revokeCredential=async input=>{globalThis.revoked41.push(input.credentialRef)};wbEditProfile()`);
 const lateInputs41=apiFields(edit41);lateInputs41[0].value='迟到的保存';lateInputs41[1].value='test';lateInputs41[3].value='late-model';lateInputs41[4].value='TEMP-RAW-41';
 sv41.primary.fire('click');await tick();assert.equal(lateInputs41[4].value,'');run('wbD02CloseEditor();wbEditProfile("b41")');const newJob41=run('wbD02UI.editor');const newInputs41=apiFields(edit41);newInputs41[0].value='保留新草稿';
 run('globalThis.resolveCredential41({credentialRef:"unused-ref-41"})');await tick();await tick();
 assert.equal(run('JSON.stringify(wbState.profiles)'),cancelledConfig41);assert.equal(run('wbD02UI.editor'),newJob41);assert.equal(newInputs41[0].value,'保留新草稿');assert.equal(run('globalThis.revoked41[0]'),'unused-ref-41');
 pass('取消后迟到的凭据返回不提交、不覆盖新表单，并通过已有接口清理未使用引用');
 newInputs41[0].value='服务 B 新名称';newInputs41[3].value='shared,b-model';const usageBeforeSave41=run('JSON.stringify(wbState.usage)');sv41.primary.fire('click');await tick();
 assert.equal(run('wbState.profiles.b41.alias'),'服务 B 新名称');assert.equal(run('wbD02UI.editor'),null);assert.equal(document.getElementById('d02-usage'),token41);assert.equal(document.getElementById('d02-plugins'),plugin41);assert.equal(run('JSON.stringify(wbState.usage)'),usageBeforeSave41);
 pass('API 保存只刷新服务区域，沿用业务身份，不清空用量或重建 Token／插件');
 run(`wbState.profiles.b41.credentialRef='credential-41';wbServices.validateProfile=async()=>({connected:true});wbState.configs[workspace]={...wbConfig(),providerProfileId:'b41',modelId:'shared'};wbD02RefreshService()`);
 bCard41=sv41.rail.children[1];bCard41.querySelector('.d02-profile-name').fire('click');bCard41.querySelectorAll('button').find(b=>b.textContent==='验证').fire('click');await tick();
 assert.equal(run('wbState.profiles.b41.connectionState'),'connected');assert(sv41.status.textContent.includes('已验证'));assert.equal(document.getElementById('d02-usage'),token41);
 sv41.rail.children[1].querySelectorAll('button').find(b=>b.textContent==='停用').fire('click');await tick();assert.equal(run('wbState.profiles.b41.enabled'),false);assert.equal(sv41.select.value,'unavailable');assert.equal(run('wbConfig().providerProfileId'),'b41');
 sv41.rail.children[1].querySelectorAll('button').find(b=>b.textContent==='启用').fire('click');await tick();assert.equal(run('wbState.profiles.b41.enabled'),true);assert.notEqual(sv41.select.value,'unavailable');
 pass('验证、停用和启用局部回报真实状态；停用不静默改绑定，重新启用恢复模型可选');
 const preservedChoices41=sv41.select.firstElementChild;run(`wbServices.queryBalance=async()=>({status:'ready',value:12.5,currency:'CNY',fetchedAt:Date.now()});wbD02SyncService(document.getElementById('d02-service')._d02ServiceView)`);
 sv41.rows.get("b41").balance.fire('click');await tick();assert(sv41.balance.textContent.includes('¥12.5'));assert.equal(sv41.select.firstElementChild,preservedChoices41);assert.equal(document.getElementById('d02-usage'),token41);assert(!sv41.rows.get("b41").balance.disabled);
 pass('余额通过已有接口回报，只更新常驻摘要；相同模型选项不重建，未触发其他卡片动画');
 run(`wbServices.queryBalance=()=>new Promise(resolve=>{globalThis.resolveBalance41=resolve})`);sv41.rows.get("b41").balance.fire('click');await tick();assert(sv41.rows.get("b41").balance.disabled);
 run(`wbState.configs['ws-other41']={modelId:'shared',providerProfileId:'b41'};wbDeleteProfile('b41')`);sv41.primary.fire('click');await tick();
 assert.equal(run('wbState.profiles.b41'),undefined);assert.equal(run('wbConfig().providerProfileId'),null);assert.equal(run('wbState.configs["ws-other41"].providerProfileId'),null);assert.equal(run('JSON.stringify(wbState.usage)'),usageBeforeSave41);assert.equal(document.getElementById('d02-usage'),token41);
 pass('确认删除沿用撤销流程，清除各工作区引用，历史记录和其他卡片保持');
 run('globalThis.resolveBalance41({status:"ready",value:999,currency:"CNY"})');await tick();assert.equal(run('wbState.balances.b41'),undefined);assert.equal(run('wbState.profiles.b41'),undefined);
 pass('删除配置后迟到的余额结果不会恢复旧配置或旧余额');
 const oldParameter41=sv41.tracks[1].buttons[0],oldApi41=sv41.rail.firstElementChild.querySelector('.d02-profile-actions').firstElementChild;
 run(`workspace='ws-next41';renderD02Page();wbD02Focus('service')`);const nextConfig41=run('JSON.stringify(wbConfig())');oldParameter41.fire('click');oldApi41.fire('click');sv41.rail.scrollLeft=10000;sv41.rail.fire('scroll');await tick();
 assert.equal(run('JSON.stringify(wbConfig())'),nextConfig41);assert.equal(serviceView().rail.scrollLeft||0,0);assert.equal(run('wbD02UI.editor'),null);
 pass('跨工作区后旧参数／API回调失效，不串工作区配置或浏览位置');
 // v42: native motion contracts and mathematical geometry, not browser rendering.
 const motionProps42=['--d02-date-x','--d02-total-y','--d02-input-y','--d02-output-y','--d02-header-clearance'];
 const pose42=frame=>({x:Number(frame[motionProps42[0]]),total:Number(frame[motionProps42[1]]),input:Number(frame[motionProps42[2]]),output:Number(frame[motionProps42[3]]),clearance:Number(frame[motionProps42[4]])});
 const sample42=(frames,t)=>{
   const right=frames.findIndex(frame=>frame.offset>t),a=frames[right<0?frames.length-1:Math.max(0,right-1)],b=frames[right<0?frames.length-1:right],q=a===b?0:(t-a.offset)/(b.offset-a.offset);
   return Object.fromEntries(motionProps42.map(key=>[key,Number(a[key])+(Number(b[key])-Number(a[key]))*q]));
 };
 const assertPath42=(frames,width,short=false)=>{
   const inset=short?12:14,rangeTop=short?20:23,rangeBottom=rangeTop+(short?34:38);
   for(let i=0;i<frames.length;i++){
     const p=pose42(frames[i]);for(const key of ['total','input','output','clearance'])assert(p[key]>=0&&p[key]<=1);
     if(i&&p.x>pose42(frames[i-1]).x+.0001){assert(pose42(frames[i-1]).x<=-1&&p.x>=1);assert.equal(frames[i].offset,frames[i-1].offset);}
     const left=Math.max(0,p.x*(width+inset)),right=Math.min(width+inset,p.x*(width+inset)+width);
     const rects=[{left:0,right:.48*width-8,top:(short?23:27)+(short?36:41)*p.total,height:30.45}];
     for(const key of ['input','output']){const y=p[key],scale=1.1-.1*y,x=.48*width+8*(1-y)+.02*width*y;rects.push({left:x,right:x+Math.min(92,.52*width)*scale,top:(short?20:24)+(key==='output'?(short?17:19):0)+(short?37:42)*y-.8*(1-y),height:16*scale});}
     if(right-left>.75)for(const rect of rects)assert(!(Math.min(right,rect.right)-Math.max(left,rect.left)>.75&&Math.min(rangeBottom,rect.top+rect.height)-Math.max(rangeTop,rect.top)>.75),`motion rectangle collision width=${width},short=${short},i=${i},pose=${JSON.stringify(p)}`);
   }
 };
 for(const width of [220,260,300,340,380]){
   const entry=run(`wbD02HeaderFrames({x:1,total:0,input:0,output:0,clearance:0},true,${width})`),exit=run(`wbD02HeaderFrames({x:0,total:1,input:1,output:1,clearance:1},false,${width})`);
   for(const short of [false,true]){assertPath42(entry,width,short);assertPath42(exit,width,short);}
   assert(pose42(sample42(entry,.15)).x<.95);assert(pose42(sample42(entry,.35)).total>0);
   for(const key of ['total','input','output'])assert(Number(sample42(entry,.85)[`--d02-${key}-y`])<Number(entry.at(-1)[`--d02-${key}-y`]));
   assert.equal(pose42(exit.at(-1)).x,-1);assert.deepEqual(pose42(exit.at(-1)),{x:-1,total:0,input:0,output:0,clearance:0});
   for(const openingAt of [.15,.30,.55,.85]){
     const start=pose42(sample42(entry,openingAt)),closing=run(`wbD02HeaderFrames(${JSON.stringify(start)},false,${width})`);assert.deepEqual(pose42(closing[0]),start);
     for(const closingAt of [.12,.42,.72,.93]){
       const interrupted=pose42(sample42(closing,closingAt)),reopening=run(`wbD02HeaderFrames(${JSON.stringify(interrupted)},true,${width})`);
       for(const short of [false,true])assertPath42(reopening,width,short);
       assert(Math.abs(pose42(reopening[0]).total-interrupted.total)<1e-8);assert.equal(pose42(reopening.at(-1)).x,0);
     }
   }
 }
 pass('日期入场立即可见，数字连续响应；5种宽度及快速折返路径按数学矩形检查，出场向左且仅在裁切外复位');
 assert(!html.includes('--d02-header-progress'));assert(!/\.d02-breakdown \{[^}]*opacity: 0/.test(html));assert(!/\.d02-usage-stage \{[^}]*opacity: 0/.test(html));
 for(const h of [240,320,400,608,800]){
   dashboard.clientHeight=h;run('wbD02Focus("token")');const canvasHeight=dashboard.style['--d02-canvas-height'];run('wbD02Focus("service")');assert.equal(dashboard.style['--d02-canvas-height'],canvasHeight);run('wbD02Focus("plugins")');assert.equal(dashboard.style['--d02-canvas-height'],canvasHeight);
   for(const key of ['service','plugins']){const closed=run(`wbD02Geometry(${h},'${key}').token.height`),inner=closed-2-(h<360?12:16)-(h<360?54:60)-6;assert(inner<=14);}
 }
 dashboard.clientHeight=608;run('wbD02Focus("service");renderD02Page()');let token42=document.getElementById('d02-usage'),header42=token42.querySelector('.d02-token-header');
 const animations42=[];
 header42.animate=(frames,options)=>{
   let resolve,reject;const finished=new Promise((yes,no)=>{resolve=yes;reject=no;});const animation={frames,options,finished,currentTime:0,playState:'running',cancelled:false,cancel(){this.cancelled=true;this.playState='idle';reject(new Error('cancelled'));},complete(){this.currentTime=this.options.duration;this.playState='finished';resolve();}};animations42.push(animation);return animation;
 };
 header42.getAnimations=()=>animations42.filter(animation=>['running','pending'].includes(animation.playState));
 context.getComputedStyle=element=>({getPropertyValue:key=>{const animation=element===header42?header42.getAnimations()[0]:null;return animation?String(sample42(animation.frames,animation.currentTime/animation.options.duration)[key]):element.style[key]||'';}});
 run('wbD02Focus("token")');const entryJob42=animations42.at(-1);assert.equal(entryJob42.options.duration,400);entryJob42.currentTime=142;
 const interruptedPose42=run('wbD02HeaderPose(document.querySelector(".d02-token-header"))');const oldGrowth42=token42._d02Growth;run('wbD02Focus("service")');assert(entryJob42.cancelled);const exitJob42=animations42.at(-1);assert.deepEqual(pose42(exitJob42.frames[0]),{...interruptedPose42});
 exitJob42.currentTime=239;const exitPose42=run('wbD02HeaderPose(document.querySelector(".d02-token-header"))');run('wbD02Focus("token")');assert(exitJob42.cancelled);const reopenJob42=animations42.at(-1);assert.deepEqual(pose42(reopenJob42.frames[0]),{...exitPose42});
 oldGrowth42.onEnd({target:dashboard,propertyName:'grid-template-rows'});assert(!token42.classList.contains('is-chart-ready'));dashboard.fire('transitionend',{propertyName:'grid-template-rows'});assert(!token42.classList.contains('is-chart-ready'));
 reopenJob42.complete();await tick();assert(token42.classList.contains('is-chart-ready'));assert.equal(header42._d02HeaderMotion,null);assert(reopenJob42.cancelled);
 pass('快速开合采样当前原生动画，不跳到旧端点；旧完成回调失效，柱条等网格和日期栏共同停稳');
 run('wbD02UI.previewUsage=true;wbD02RefreshUsage(document.getElementById("d02-usage"));wbD02SetRange(document.getElementById("d02-usage"),"calls")');
 const canvas42=token42._d02UsageView.canvas,stage42=token42._d02UsageView.stage;run('wbD02Focus("service")');assert(token42.classList.contains('shows-details'));assert(token42._d02UsageView.details.inert);assert.equal(run('wbD02UI.usageDetails'),false);
 animations42.at(-1).complete();await tick();assert(!token42.classList.contains('shows-details'));assert.equal(token42._d02UsageView.canvas,canvas42);assert.equal(token42._d02UsageView.stage,stage42);
 pass('正文固定展开尺寸，收缩靠底边覆盖；调用页访问立即撤销，视觉页只在收完后复位');
 // v43: a rapidly reversed CSS grid has a shorter live duration. The key
 // follows that duration while chart growth still waits for both jobs.
 let finishGrid43;const grid43={transitionProperty:'grid-template-rows',effect:{getComputedTiming:()=>({duration:160})},playState:'running',finished:new Promise(resolve=>{finishGrid43=resolve;})};
 dashboard.getAnimations=()=>[grid43];run('wbD02Focus("token")');const shortKey43=animations42.at(-1);assert.equal(shortKey43.options.duration,160);assert.equal(dashboard.style['--d02-layout-duration'],'400ms');
 dashboard.fire('transitionend',{propertyName:'grid-template-rows'});shortKey43.complete();await tick();assert(!token42.classList.contains('is-chart-ready'));grid43.playState='finished';finishGrid43();await tick();assert(token42.classList.contains('is-chart-ready'));delete dashboard.getAnimations;
 run('wbD02Focus("service")');animations42.at(-1).complete();await tick();
 pass('快速反向采用实际网格剩余时长，日期栏不拖尾；柱条等待两个原生作业共同完成');
 run('wbD02Focus("token")');const retiredHeaderJob42=animations42.at(-1);run('renderD02Page()');assert(retiredHeaderJob42.cancelled);retiredHeaderJob42.complete();await tick();assert.notEqual(document.querySelector('.d02-token-header'),header42);assert.equal(header42._d02HeaderMotion,null);delete context.getComputedStyle;
 run('window.matchMedia=()=>({matches:true});wbD02Focus("service");wbD02Focus("token")');assert.equal(document.querySelector('.d02-token-header').style['--d02-date-x'],'0');assert(document.getElementById('d02-usage').classList.contains('is-chart-ready'));run('window.matchMedia=()=>({matches:false})');
 pass('重建撤销旧头部作业，减少动态效果直接落位；没有遗留原生动画或等待');
 // Plugins: persistent controls, real existing runtime confirmation and workspace isolation.
 dashboard.clientHeight=680;run(`workspace='ws-42';wbD02UI.normalHeight=0;wbD02UI.search='';wbD02UI.pluginTab='market';wbServices={catalog:Array.from({length:8},(_,i)=>({pluginId:'p42-'+i,name:'插件 '+i,publisher:'提供者',version:'1.0',purpose:'用途 '+i,capabilities:['读取文件']}))};wbState.installations={};wbState.bindings={};renderD02Page();wbD02Focus('plugins')`);
 const pluginCard42=document.getElementById('d02-plugins'),pv42=pluginCard42._d02PluginView,pluginToken42=document.getElementById('d02-usage'),pluginService42=document.getElementById('d02-service'),pluginStats42=pluginCard42.querySelector('.d02-plugin-counts');
 assert.equal(pv42.rows.size,8);assert.equal(pv42.counts[0].textContent,'8');assert(!pluginStats42.inert);const rows42=Array.from(pv42.rows.values());rows42[1].toggle.fire('click');await tick();assert(rows42[1].node.classList.contains('is-expanded'));assert(rows42.filter(row=>row.node.classList.contains('is-expanded')).length===1);assert(pv42.list.classList.contains('has-expanded'));
 assert.equal(pv42.list.style['--d02-plugin-neighbours'],undefined);assert.equal(pv42.rows.get('market:p42-0'),rows42[0]);assert(rows42[0].detail.inert&&!rows42[1].detail.inert);
 rows42[2].toggle.fire('click');await tick();assert(!rows42[1].node.classList.contains('is-expanded')&&rows42[2].node.classList.contains('is-expanded'));assert.equal(pv42.rows.get('market:p42-2'),rows42[2]);
 assert(!pluginCard42.textContent.includes('返回列表'));assert.equal(pluginCard42.querySelector('.d02-plugin-toolbar'),pv42.toolbar);assert.equal(pluginCard42.querySelector('.d02-plugin-counts'),pluginStats42);
 pass('插件统计常驻，连续长条原位展开与等高邻居复用节点，不用返回列表，真实目录保持');
 pv42.list.scrollTop=220;pv42.list.fire('scroll');assert.equal(pv42.scrollPositions.market,220);assert.equal(pv42.rows.size,8);const stalePluginRow42=rows42[0];
 pv42.search.value='插件 7';pv42.search.fire('input');assert.equal(pv42.rows.size,1);assert(!run("'pages' in wbD02UI"));assert.equal(pv42.list.scrollTop,0);stalePluginRow42.toggle.fire('click');await tick();assert.equal(run('wbD02UI.selectedPlugin'),null);
 assert.equal(pluginCard42.querySelector('.d02-search'),pv42.search);assert.equal(pv42.toolbar.querySelector('.d02-plugin-tabs'),pv42.tabs);assert.equal(pluginCard42.querySelector('.d02-plugin-counts'),pluginStats42);assert(pluginCard42.classList.contains('is-searching'));
 pv42.search.value='';pv42.search.fire('input');pv42.search.focus();dashboard.clientHeight=220;run('wbD02ApplyLayout()');assert(run('wbD02UI.keyboard'));assert(!pv42.toolbar.inert&&!pv42.list.inert&&!pluginStats42.inert);pv42.search.blur();dashboard.clientHeight=608;run('wbD02ApplyLayout()');assert(!pv42.list.inert);
 pass('连续列表与搜索只更新结果节点，无分页；旧条目失效，键盘不移除结果和统计');
 run('wbServices.installPlugin=()=>new Promise(resolve=>{globalThis.resolveInstall42=resolve});wbD02RefreshPlugins()');const installRow42=pv42.rows.get('market:p42-0');installRow42.quick.fire('click');await tick();assert(installRow42.quick.disabled&&installRow42.quick.textContent==='安装中');installRow42.quick.fire('click');await tick();
 run(`globalThis.resolveInstall42({status:'installed',installationId:'i42',version:'1.0',binding:{configured:false,enabled:false}})`);await tick();assert.equal(run('wbD02UI.pluginTab'),'market');assert.equal(installRow42.quick.textContent,'已安装');assert.equal(pv42.counts[1].textContent,'1');assert.equal(document.getElementById('d02-usage'),pluginToken42);assert.equal(document.getElementById('d02-service'),pluginService42);
 pass('安装等待运行时确认与防重复，成功留在市场，统计和条目局部更新，不重建其他卡片');
 pv42.buttons[1].fire('click');await tick();let installed42=pv42.rows.get('installed:i42');installed42.toggle.fire('click');await tick();assert(installed42.node.classList.contains('is-expanded'));assert.equal(pv42.tabs.style['--d02-plugin-tab'],1);
 run('wbServices.configurePlugin=async()=>({confirmed:true,configRef:"cfg42"});wbServices.setPluginEnabled=async request=>({confirmed:true,enabled:request.enabled});wbServices.uninstallPlugin=async()=>({confirmed:false});wbD02RefreshPlugins()');installed42.configure.fire('click');await tick();assert(run('wbState.bindings[wbBindingKey("ws-42","i42")].configured'));assert.equal(pv42.rows.get('installed:i42'),installed42);
 installed42.quick.fire('click');await tick();assert(run('wbState.bindings[wbBindingKey("ws-42","i42")].enabled'));assert.equal(pv42.counts[2].textContent,'1');assert.equal(installed42.quick.textContent,'停用');assert.equal(document.getElementById('d02-usage'),pluginToken42);
 installed42.uninstall.fire('click');await tick();assert(!installed42.confirm.hidden&&installed42.info.hidden);installed42.confirmUninstall.fire('click');await tick();assert(run('Boolean(wbState.installations.i42)'));assert(!installed42.confirm.hidden);
 installed42.confirm.querySelectorAll('button').find(button=>button.textContent==='取消').fire('click');await tick();assert(installed42.confirm.hidden&&!installed42.info.hidden&&installed42.node.classList.contains('is-expanded'));
 run('wbServices.uninstallPlugin=async()=>({confirmed:true});wbD02RefreshPlugins()');installed42.uninstall.fire('click');await tick();installed42.confirmUninstall.fire('click');await tick();assert.equal(run('wbState.installations.i42'),undefined);assert.equal(pv42.counts[1].textContent,'0');assert.equal(pv42.counts[2].textContent,'0');assert.equal(run('wbD02UI.pluginAction'),null);
 pass('配置／启用直接操作原位长条，卸载同条确认；未确认保留数据，确认才删除并更新统计');
 pv42.buttons[0].fire('click');await tick();run('wbServices.installPlugin=()=>new Promise(resolve=>{globalThis.resolveLateInstall42=resolve});wbD02RefreshPlugins()');pv42.rows.get('market:p42-1').quick.fire('click');await tick();const oldSearch42=pv42.search;run(`workspace='ws-42-next';renderD02Page();wbD02Focus('plugins')`);const nextPv42=document.getElementById('d02-plugins')._d02PluginView;nextPv42.buttons[1].fire('click');await tick();oldSearch42.value='旧搜索';oldSearch42.fire('input');assert.notEqual(run('wbD02UI.search'),'旧搜索');
 run(`globalThis.resolveLateInstall42({status:'installed',installationId:'late42',binding:{configured:true,enabled:true,configRef:'origin42'}})`);await tick();assert(run('wbState.bindings[wbBindingKey("ws-42","late42")].enabled'));assert.equal(run('wbState.bindings[wbBindingKey("ws-42-next","late42")]'),undefined);assert.equal(run('wbD02UI.pluginTab'),'installed');assert.equal(nextPv42.counts[2].textContent,'0');assert.equal(nextPv42.rows.get('installed:late42').quick.textContent,'启用');
 pass('跨工作区后旧搜索／条目失效，迟到安装只提交原工作区绑定，不抢新筛选或启用状态');
 // v43: test readable budgets against actual CSS, not a shrinking constant.
 const css43=selector=>{const escaped=selector.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),match=new RegExp('(?:^|\\n|,|})\\s*'+escaped+'\\s*\\{','m').exec(html);assert(match,selector);const start=html.indexOf(selector,match.index);return html.slice(start,html.indexOf('}',start));};
 const basis43=selector=>{const match=css43(selector).match(/flex: 0 0 ([\d.]+)px|flex-basis: ([\d.]+)px/);assert(match);return Number(match[1]||match[2]);};
 const normalBudget43=basis43('.d02-head')+basis43('.d02-service-overview')+2,shortBudget43=basis43('.wb-d02.is-short .d02-head')+basis43('.wb-d02.is-short .d02-service-overview')+2;
 assert(normalBudget43<=80&&shortBudget43<=68);assert.equal(normalBudget43,74);assert.equal(shortBudget43,68);assert(css43('.d02-service-meta').includes('font-size: 11px'));assert(css43('.wb-d02.is-short .d02-card:not(.is-active) .d02-model').includes('font-size: 14px'));
 for(const height of [400,480,608,800])for(const focus of ['token','service','plugins']){const g=run(`wbD02Geometry(${height},'${focus}')`);assert.equal(g.compact,80);assert.equal(g[focus].height,height-g.gap-80);}
 for(const height of [240,280,300,340,400])for(const focus of ['token','service','plugins']){assert.deepEqual(run(`wbD02Geometry(${height},'${focus}',true)`),run(`wbD02Geometry(${height},'${focus}')`));}
 pass('常规摘要预算保留可读模型和状态，键盘不引入新的摘要高度分配');
 assert(!html.includes('d02-chevron')&&!html.includes('.d02-model-picker::after'));assert.equal(document.querySelectorAll('.d02-head').length,1);assert.equal(document.querySelector('.d02-head').getAttribute('role'),'tablist');assert.equal(document.querySelectorAll('.d02-tool-tab').length,2);
 for(const from of ['token','service','plugins'])for(const to of ['token','service','plugins'])if(from!==to){run(`wbD02Focus('${from}');wbD02Focus('${to}')`);assert.equal(dashboard.style['--d02-layout-duration'],'400ms');assert.equal(dashboard.style['--d02-layout-easing'],'cubic-bezier(0.24,0.76,0.24,1)');assert.equal(document.getElementById('d02-'+(to==='token'?'usage':to)).classList.contains('is-active'),true);}
 assert.equal(document.getElementById('d02-tool-tab-service').getAttribute('aria-controls'),'d02-service');
 pass('移除标题与模型三角装饰，语义展开入口保留；外层避让共用同一时钟，内部切页使用常驻名称入口');
 const merged43=document.getElementById('d02-plugins').querySelector('.d02-plugin-counts');assert.equal(merged43.getAttribute('role'),'group');assert.equal(merged43.getAttribute('aria-label'),'拓展统计');assert.equal(merged43.children.length,3);assert(merged43.children.every(node=>node.tagName==='span'&&node.children.length===2));assert.deepEqual(merged43.children.map(node=>node.children[0].textContent),['目录','已安装','已启用']);assert.deepEqual(merged43.children.map(node=>node.children[1].textContent),['8','1','0']);
 pass('三项真实统计合为一个组件，标签与数值同行且工作区计数仍独立更新');
 run('wbD02UI.search="";wbD02Focus("plugins")');const live43=document.getElementById('d02-plugins')._d02PluginView;dashboard.clientHeight=608;run('wbD02ApplyLayout()');const tokenHeight45=dashboard.style['--d02-token-height'],canvasHeight45=dashboard.style['--d02-canvas-height'];live43.search.focus();dashboard.clientHeight=340;run('wbD02ApplyLayout()');assert(run('wbD02UI.keyboard'));assert(!dashboard.classList.contains('is-search-compact'));assert(!live43.list.inert&&live43.rows.size===1);assert.equal(dashboard.style['--d02-token-height'],tokenHeight45);assert.equal(dashboard.style['--d02-canvas-height'],canvasHeight45);assert.equal(dashboard.style['--d02-tools-lift'],'0px');assert.equal(dashboard.style['--d02-tools-window-height'],'318px');assert.equal(live43.card.querySelector('.d02-plugin-counts'),merged43);
 dashboard.clientHeight=220;run('wbD02ApplyLayout()');assert(!dashboard.classList.contains('is-search-compact')&&!live43.list.inert&&!live43.toolbar.inert);live43.search.blur();dashboard.clientHeight=608;run('wbD02ApplyLayout()');assert(!run('wbD02UI.keyboard')&&!live43.list.inert);assert.equal(dashboard.style['--d02-tools-lift'],'0px');assert.equal(live43.card.querySelector('.d02-search'),live43.search);assert.equal(live43.card.querySelector('.d02-plugin-counts'),merged43);assert.equal(dashboard.scrollTop,0);
 pass('输入时冻结Token尺寸和画布，融合卡片上移覆盖；搜索节点和完整结果保留，退出原位恢复');
 // v44: one shared lower card, current page from the existing focus owner.
 dashboard.clientHeight=608;document.activeElement=null;
 run(`workspace='tabs44';wbD02UI.search='';wbD02UI.pluginTab='market';wbServices={catalog:Array.from({length:8},(_,i)=>({pluginId:'tab44-'+i,name:'融合插件 '+i,version:'1',capabilities:[]}))};renderD02Page()`);
 let tools44=document.getElementById('d02-tools'),tv44=tools44._d02ToolsView,service44=document.getElementById('d02-service'),plugins44=document.getElementById('d02-plugins'),token44=document.getElementById('d02-usage'),pv44=plugins44._d02PluginView,sv44=service44._d02ServiceView;
 assert.deepEqual(dashboard.children.map(node=>node.id),['d02-tools','d02-usage']);assert.equal(document.querySelectorAll('.d02-card').length,2);assert.equal(tools44.querySelectorAll('.d02-tool-page').length,2);assert.equal(run('wbD02ToolPage()'),'service');
 assert(service44.classList.contains('is-current')&&!service44.inert&&plugins44.inert);assert.equal(tv44.buttons.service.getAttribute('aria-selected'),'true');assert.equal(tv44.buttons.service.getAttribute('aria-expanded'),'false');assert.equal(tv44.buttons.service.tabIndex,0);assert.equal(tv44.buttons.plugins.tabIndex,-1);
 pass('两个真实外卡片，双名称与tab语义常驻；默认下方服务摘要，隐藏页失活');
 tv44.buttons.plugins.fire('click');await tick();const outer44={token:dashboard.style['--d02-token-height'],tools:dashboard.style['--d02-tools-height']};assert.equal(run('wbD02UI.focus'),'plugins');assert(plugins44.classList.contains('is-current')&&!plugins44.inert&&service44.inert);
 pv44.search.value='融合插件 6';pv44.search.fire('input');const row44=pv44.rows.get('market:tab44-6');row44.toggle.fire('click');await tick();assert(row44.node.classList.contains('is-expanded'));const savedView44=run('JSON.stringify(wbState)');
 tv44.buttons.service.fire('click');await tick();assert.equal(run('wbD02UI.focus'),'service');assert.equal(dashboard.style['--d02-token-height'],outer44.token);assert.equal(dashboard.style['--d02-tools-height'],outer44.tools);assert.equal(token44.dataset.tokenOpen,'false');
 tv44.buttons.plugins.fire('click');await tick();assert.equal(run('wbD02UI.focus'),'plugins');assert.equal(pv44.search.value,'融合插件 6');assert.equal(pv44.rows.get('market:tab44-6'),row44);assert(row44.node.classList.contains('is-expanded'));assert.equal(plugins44._d02PluginView,pv44);assert.equal(service44._d02ServiceView,sv44);assert.equal(document.getElementById('d02-usage'),token44);assert.equal(run('JSON.stringify(wbState)'),savedView44);
 pass('内部左右切页外框几何不动；搜索、展开插件、API轨道与Token原节点和数据保留');
 tv44.buttons.plugins.fire('click');await tick();assert.equal(run('wbD02UI.focus'),'token');assert.equal(run('wbD02ToolPage()'),'plugins');assert.equal(run('wbD02UI.lastToolPage'),'plugins');assert(plugins44.classList.contains('is-current')&&!plugins44.classList.contains('is-active'));assert(pv44.toolbar.inert&&service44.inert);assert.equal(dashboard.style['--d02-tools-height'],'80px');
 run('renderD02IfVisible()');tools44=document.getElementById('d02-tools');tv44=tools44._d02ToolsView;service44=document.getElementById('d02-service');plugins44=document.getElementById('d02-plugins');pv44=plugins44._d02PluginView;assert.equal(run('wbD02ToolPage()'),'plugins');assert(plugins44.classList.contains('is-current'));tv44.buttons.plugins.fire('click');await tick();assert.equal(run('wbD02UI.focus'),'plugins');
 pass('当前名称再次点击沿用收回避让，记住插件摘要；后台重建和再次展开不丢页选择');
 tv44.buttons.service.fire('keydown',{key:'Home'});await tick();assert.equal(run('wbD02UI.focus'),'service');assert.equal(document.activeElement,tv44.buttons.service);assert.equal(service44.getAttribute('aria-hidden'),'false');assert.equal(plugins44.getAttribute('aria-hidden'),'true');
 const hiddenSearch44=pv44.search,beforeHidden44=run('wbD02UI.search');hiddenSearch44.value='隐藏页旧输入';hiddenSearch44.fire('input');plugins44.fire('click');await tick();assert.equal(run('wbD02UI.focus'),'service');assert.equal(run('wbD02UI.search'),beforeHidden44);
 tv44.buttons.service.fire('keydown',{key:'ArrowRight'});await tick();assert.equal(run('wbD02UI.focus'),'plugins');assert.equal(document.activeElement,tv44.buttons.plugins);assert.equal(tv44.buttons.plugins.tabIndex,0);assert.equal(tv44.buttons.service.tabIndex,-1);
 pass('双名称左右键与Home导航统一；隐藏页输入和点击不能偷焦点或改搜索');
 tv44.buttons.service.fire('click');run('wbEditProfile()');const form44=document.getElementById('d02-profile-editor'),secret44=form44._d02Fields.secret;secret44.value='TEMP-NOT-SAVED44';const profiles44=run('JSON.stringify(wbState.profiles)'),retiredSubmit44=run('wbD02UI.editor.submit');tv44.buttons.plugins.fire('click');await tick();assert.equal(secret44.value,'');assert.equal(run('wbD02UI.editor'),null);assert(form44.inert&&service44.inert);await retiredSubmit44();await tick();assert.equal(run('JSON.stringify(wbState.profiles)'),profiles44);
 pass('服务切到插件立即撤销编辑并清临时Key，退场表单的迟到点击不能保存旧草稿');
 const identity44=[tools44,service44,plugins44,document.getElementById('d02-usage')];for(let i=0;i<20;i++){tv44.buttons[i%2?'plugins':'service'].fire('click');await tick();assert.deepEqual([document.getElementById('d02-tools'),document.getElementById('d02-service'),document.getElementById('d02-plugins'),document.getElementById('d02-usage')],identity44);assert.equal(dashboard.children.length,2);assert.equal(service44.classList.contains('is-current')+plugins44.classList.contains('is-current'),1);}
 assert(css43('.d02-tool-page').includes('opacity: 0'));assert(css43('#d02-service.d02-tool-page').includes('translateX(-22px)'));assert(css43('#d02-plugins.d02-tool-page').includes('translateX(22px)'));assert(css43('#d02-tools .d02-tool-page.is-current').includes('opacity: 1'));assert(css43('.d02-tools-viewport').includes('linear-gradient(to right'));assert(html.includes('.wb-d02,.d02-tool-page,.d02-tool-thumb'));
 pass('20次往返只复用同一窗口和两页，横向渐消样式与减少动态效果齐备，无重复组件');
 const retiredTabs44=tv44.buttons;run(`workspace='tabs44-next';renderD02Page()`);retiredTabs44.plugins.fire('click');hiddenSearch44.value='旧工作区输入';hiddenSearch44.fire('input');assert.equal(run('wbD02UI.focus'),'token');assert.equal(run('wbD02ToolPage()'),'service');assert.equal(run('wbD02UI.lastToolPage'),'service');assert.notEqual(run('wbD02UI.search'),'旧工作区输入');assert.equal(document.getElementById('d02-tools')._d02ToolsView.buttons.service.getAttribute('aria-selected'),'true');
 pass('换工作区恢复该区默认服务摘要，旧名称与输入节点失效，不劫持新页面');
 // v45: use the production examples after keeping legacy fixtures above stable.
 run(chunk('    const WB_D02_PLUGIN_EXAMPLES =','    let wbD02RefreshFrame').replace('const WB_D02_PLUGIN_EXAMPLES','WB_D02_PLUGIN_EXAMPLES'));
 document.activeElement=null;dashboard.clientHeight=608;dashboard.clientWidth=300;
 run(`workspace='preview45';wbD02UI.search='';wbD02UI.pluginTab='market';wbServices={catalog:[]};wbState.installations={};wbState.bindings={};renderD02Page();wbD02Focus('plugins')`);
 let pv45=document.getElementById('d02-plugins')._d02PluginView;
 const sampleIds45=Array.from(run('WB_D02_PLUGIN_EXAMPLES.map(item=>item.pluginId)'));
 assert.equal(sampleIds45.length,12);assert.equal(new Set(sampleIds45).size,12);assert.equal(pv45.rows.size,12);
 assert.equal(pv45.toolbar.children[0].querySelector('input'),pv45.search);assert.equal(pv45.toolbar.children[1],pv45.tabs);
 assert(css43('.d02-plugin-counts').includes('repeat(3,minmax(0,1fr))'));assert(css43('.d02-plugin-list').includes('overflow-y: auto'));assert(css43('.d02-plugin-scroll::after').includes('box-shadow'));
 assert.equal(pv45.card.querySelector('.d02-pager'),null);assert.equal(pv45.counts[0].textContent,'12');
 pass('实际12个预览例加载，搜索在左／筛选在右，等分统计和连续列表遮挡边齐备');
 const sampleRow45=pv45.rows.get('market:'+sampleIds45[0]),button45=sampleRow45.quick,label45=sampleRow45.quickLabel;
 assert.equal(button45.getAttribute('role'),'button');assert.equal(label45.textContent,'安装');assert(!button45.disabled&&pv45.batchInstall.disabled);
 pv45.batchToggle.fire('click');await tick();assert.equal(button45.getAttribute('role'),'checkbox');assert.equal(button45.getAttribute('aria-checked'),'false');assert(pv45.list.classList.contains('is-batch'));
 button45.fire('click');await tick();assert.equal(button45.getAttribute('aria-checked'),'true');assert(!pv45.batchInstall.disabled);assert.equal(pv45.batchInstall.getAttribute('aria-label'),'安装已选拓展 1 项');
 pv45.batchToggle.fire('click');await tick();assert.equal(button45.getAttribute('role'),'button');assert.equal(button45.getAttribute('aria-checked'),null);assert.equal(sampleRow45.quickLabel,label45);assert.equal(pv45.rows.get('market:'+sampleIds45[0]).quick,button45);assert(pv45.batchInstall.disabled);
 assert(css43('.d02-plugin-quick::after').includes('width: 0'));assert(css43('.d02-plugin-list.is-batch .d02-plugin-quick::before').includes('height: 28px'));assert(css43('.d02-plugin-list.is-batch .d02-install-label').includes('opacity: 0'));
 pass('批量进入／选中／退出复用按钮与文字节点，选中点亮总安装，圆环和反向文字样式保留');
 const realState45=run('JSON.stringify(wbState)'),saveCount45=saved.length;
 button45.fire('click');await tick();assert(button45.disabled);assert.equal(pv45.counts[1].textContent,'0');await finishInstalls();assert.equal(pv45.counts[1].textContent,'1');assert.equal(button45.textContent,'已安装');assert(button45.disabled);assert.equal(run('JSON.stringify(wbState)'),realState45);assert.equal(saved.length,saveCount45);
 pv45.buttons[1].fire('click');await tick();const installedPreview45=pv45.rows.get('installed:preview-'+sampleIds45[0]);assert(installedPreview45&&installedPreview45.run.hidden);
 installedPreview45.quick.fire('click');await tick();assert.equal(pv45.counts[2].textContent,'0');installedPreview45.configure.fire('click');await tick();installedPreview45.quick.fire('click');await tick();assert.equal(pv45.counts[2].textContent,'1');
 installedPreview45.uninstall.fire('click');await tick();assert(!installedPreview45.confirm.hidden);installedPreview45.confirmUninstall.fire('click');await tick();assert.equal(pv45.counts[1].textContent,'0');assert.equal(pv45.counts[2].textContent,'0');assert.equal(run('JSON.stringify(wbState)'),realState45);assert.equal(saved.length,saveCount45);
 pass('单例模拟安装／配置／启用／卸载可预览，完全不写真实数据、不发运行请求');
 pv45.buttons[0].fire('click');await tick();pv45.batchToggle.fire('click');await tick();for(const id of sampleIds45.slice(0,3))pv45.rows.get('market:'+id).quick.fire('click');await tick();
 pv45.search.value='代码差异';pv45.search.fire('input');assert.equal(pv45.rows.size,1);assert.equal(run('wbD02UI.pluginSelection.length'),3);assert.equal(pv45.batchInstall.getAttribute('aria-label'),'安装已选拓展 3 项');
 pv45.batchInstall.fire('click');await tick();assert.equal(pv45.counts[1].textContent,'0');await finishInstalls();assert.equal(pv45.counts[1].textContent,'3');assert(pv45.batchInstall.disabled);assert.equal(run('wbD02UI.pluginSelection.length'),0);assert.equal(run('JSON.stringify(wbState)'),realState45);assert.equal(saved.length,saveCount45);
 pv45.buttons[1].fire('click');await tick();assert(!run('wbD02UI.pluginBatch'));pv45.search.value='';pv45.search.fire('input');assert.equal(pv45.rows.size,3);
 run('renderD02Page()');pv45=document.getElementById('d02-plugins')._d02PluginView;assert.equal(pv45.counts[1].textContent,'3');
 pass('搜索保留隐藏条目的勾选，批量只装选中例，切标签退出批量；同工作区重建保留预览状态');
 const retiredBatch45=pv45.batchToggle,retiredPreview45=pv45.rows.values().next().value;
 run(`workspace='preview45-next';renderD02Page();wbD02Focus('plugins')`);pv45=document.getElementById('d02-plugins')._d02PluginView;
 retiredBatch45.fire('click');await tick();retiredPreview45.configure.fire('click');await tick();assert(!run('wbD02UI.pluginBatch'));assert.equal(run('Object.keys(wbD02UI.previewPlugins).length'),0);assert.equal(pv45.counts[1].textContent,'0');
 pass('工作区切换清预览并撤销旧批量／配置节点，新工作区不会继承假安装');
 pv45.buttons[0].fire('click');await tick();
 // A real bulk request is asynchronous and must retain failures for retry.
 run(`wbServices={catalog:[{pluginId:'real45',name:'真实候选',version:'1',capabilities:[]}],installPlugin:()=>new Promise(resolve=>{globalThis.resolveBulk45=resolve;globalThis.bulkCalls45=(globalThis.bulkCalls45||0)+1})};wbD02RefreshPlugins()`);
 pv45.batchToggle.fire('click');await tick();pv45.rows.get('market:real45').quick.fire('click');await tick();pv45.rows.get('market:'+sampleIds45[0]).quick.fire('click');await tick();
 pv45.batchInstall.fire('click');await tick();pv45.batchInstall.fire('click');await tick();assert.equal(run('bulkCalls45'),1);assert(pv45.batchToggle.disabled&&pv45.batchInstall.disabled);assert.equal(run('Object.keys(wbD02UI.previewPlugins).length'),0);
 run('resolveBulk45({status:"pending"})');await tick();await finishInstalls();assert.equal(run('wbD02UI.pluginSelection.join()'),'real45');assert.equal(run('Object.keys(wbD02UI.previewPlugins).length'),1);assert(!pv45.batchInstall.disabled);assert.equal(run('Object.keys(wbState.installations).length'),0);
 pv45.batchInstall.fire('click');await tick();assert.equal(run('bulkCalls45'),2);run('resolveBulk45({status:"installed",installationId:"real-installed45",binding:{configured:true,enabled:true,configRef:"cfg45"}})');await tick();assert.equal(run('wbD02UI.pluginSelection.length'),0);assert.equal(pv45.counts[1].textContent,'2');assert.equal(pv45.counts[2].textContent,'1');
 pass('批量等待不重复请求，失败保留选中可重试，示例与真实确认分别提交');
 run(`wbServices.catalog=[{pluginId:'late-bulk45',name:'迟到候选',version:'1',capabilities:[]}];wbD02RefreshPlugins()`);
 pv45.rows.get('market:late-bulk45').quick.fire('click');await tick();pv45.rows.get('market:'+sampleIds45[1]).quick.fire('click');await tick();pv45.batchInstall.fire('click');await tick();
 run(`workspace='bulk45-other';renderD02Page();wbD02Focus('plugins')`);const other45=document.getElementById('d02-plugins')._d02PluginView;other45.batchToggle.fire('click');await tick();other45.rows.get('market:'+sampleIds45[2]).quick.fire('click');await tick();
 run('resolveBulk45({status:"installed",installationId:"late-bulk-installed45",binding:{configured:true,enabled:true,configRef:"old45"}})');await tick();
 assert.equal(run('wbD02UI.pluginSelection.join()'),sampleIds45[2]);assert.equal(run('Object.keys(wbD02UI.previewPlugins).length'),0);assert(run('wbState.bindings[wbBindingKey("preview45-next","late-bulk-installed45")].enabled'));assert.equal(run('wbState.bindings[wbBindingKey("bulk45-other","late-bulk-installed45")]'),undefined);assert.equal(pv45.batchJob,null);
 pass('批量迟到确认只归原工作区，后续例停止安装，不清新页勾选或假装跨区启用');
 // Verify honest service state and compact API structure without mutating old config.
 document.activeElement=null;dashboard.clientHeight=608;
 run(`workspace='service45';wbServices={};wbState.profiles={};wbState.configs[workspace]={modelId:'Old-Fake',reasoningLevel:'off',workMode:'agent',permissionMode:'workspace-write'};renderD02Page();wbD02Focus('service')`);
 let sv45=document.getElementById('d02-service')._d02ServiceView;
 assert.equal(sv45.model.textContent,'配置 API');assert(sv45.select.disabled);assert(!sv45.card.textContent.includes('Old-Fake'));assert(!sv45.card.textContent.includes('未配置 API'));
 assert.deepEqual(Array.from(sv45.tracks,track=>track.key),['reasoningLevel','permissionMode']);assert.deepEqual(Array.from(sv45.tracks[0].options,option=>option[0]),['low','medium','high']);assert.equal(run('wbConfig().workMode'),'agent');assert.equal(run('wbConfig().reasoningLevel'),'off');
 assert.equal(sv45.card.querySelectorAll('button').filter(button=>button.getAttribute('aria-label')==='新增 API 配置').length,1);assert(!sv45.card.querySelector('.d02-profile-add'));
 pass('无绑定不展示默认模型，推理只留低中高且不擅自迁移旧配置；新增入口唯一');
 run(`wbState.profiles.p45={profileId:'p45',alias:'服务45',providerType:'deepseek',baseUrl:'https://example.invalid',supportedModels:['model45'],enabled:true,credentialRef:null,connectionState:'unverified'};wbState.configs[workspace].providerProfileId='p45';wbState.configs[workspace].modelId='model45';wbD02RefreshService()`);
 assert.equal(sv45.model.textContent,'补全 API Key');assert(sv45.select.disabled&&sv45.balance.disabled);
 run(`wbState.profiles.p45.credentialRef='ref45';wbD02RefreshService()`);assert.equal(sv45.model.textContent,'model45');assert(!sv45.select.disabled);assert.equal(Object.keys(run('document.getElementById("d02-service")._d02ServiceView.patches')).length,1);
 run(`wbState.profiles.p45.enabled=false;wbD02RefreshService()`);assert.equal(sv45.model.textContent,'服务已停用');assert(sv45.select.disabled);
 pass('缺Key／绑定可用／停用分别呈现，不产生无Key模型选项或假默认模型');
 run(`wbState.profiles.p45.enabled=true;wbEditProfile('p45')`);const api45=document.getElementById('d02-profile-editor'),fields45=apiFields(api45);
 assert.equal(fields45.length,5);assert(fields45[3].parentElement.classList.contains('wide'));assert(fields45[4].parentElement.classList.contains('wide'));assert.notEqual(fields45[3].parentElement,fields45[4].parentElement);
 assert.equal(api45.querySelector('.wb-actions'),null);assert.equal(sv45.footer.children[0],sv45.action);assert.equal(sv45.primary.parentElement,sv45.action);assert.equal(sv45.cancel.parentElement,sv45.action);assert.equal(sv45.footer.dataset.mode,'edit');
 assert(css43('.d02-service-footer').includes('justify-content: center'));
 pass('三个常用字段各占独立行，保存取消归固定底栏；名称隐藏点改，类型可选');
 const token45=document.getElementById('d02-usage'),header45=token45.querySelector('.d02-token-header'),rootMetric45=['--d02-token-height','--d02-tools-height','--d02-canvas-height'],stableMetrics45=rootMetric45.map(key=>dashboard.style[key]),tools45=document.getElementById('d02-tools');
 fields45[0].value='键盘往返保留';fields45[3].focus();assert.equal(dashboard.style['--d02-tools-lift'],'0px');
 const assertFill45=()=>{assert.equal(parseFloat(dashboard.style['--d02-tools-height']),parseFloat(dashboard.style['--d02-tools-window-height']));assert.equal(parseFloat(dashboard.style['--d02-token-height'])+parseFloat(dashboard.style['--d02-tools-height'])+parseFloat(dashboard.style['--d02-gap']),608);assert.equal(dashboard.style['--d02-canvas-height'],stableMetrics45[2]);};
 for(const h of [500,340,220,340,500,608]){dashboard.clientHeight=h;run('wbD02ApplyLayout()');assertFill45();assert.equal(dashboard.classList.contains('is-short'),true);assert.equal(token45.querySelector('.d02-token-header'),header45);assert.equal(api45._d02Fields.alias.value,'键盘往返保留');}
 assert.equal(dashboard.style['--d02-tools-lift'],'0px');assert.equal(document.activeElement,fields45[3]);for(let n=0;n<3;n++)run('wbD02ApplyLayout()');assert.equal(dashboard.style['--d02-tools-lift'],'0px');
 pass('键盘逐段裁切配置窗，Token余高跟随且密度/底边保持，Back回到编辑填充态');
 dashboard.fire('pointerdown',{target:fields45[3]});assert.equal(dashboard.style['--d02-tools-lift'],'0px');dashboard.clientHeight=340;run('wbD02ApplyLayout()');fields45[3].focus();assertFill45();
 fields45[3].blur();run('wbD02ApplyLayout()');assert.equal(dashboard.style['--d02-tools-lift'],'0px');dashboard.clientHeight=608;run('wbD02ApplyLayout()');assert.equal(dashboard.style['--d02-tools-lift'],'0px');assert.equal(dashboard._d02InputFrame,null);
 for(let n=0;n<10;n++){fields45[[2,3,4][n%3]].focus();dashboard.clientHeight=340;run('wbD02ApplyLayout()');dashboard.clientHeight=608;run('wbD02ApplyLayout()');fields45[[2,3,4][n%3]].blur();run('wbD02ApplyLayout()');assert.equal(dashboard.style['--d02-tools-lift'],'0px');assert.equal(document.getElementById('d02-tools'),tools45);assert.equal(document.getElementById('d02-profile-editor'),api45);assert.deepEqual(rootMetric45.map(key=>dashboard.style[key]),stableMetrics45);}
 pass('再次点输入可重开，切字段与失焦延迟收键盘不闪落；10轮往返无重建或值丢失');
 const fold45=api45.querySelector('.d02-edit-fields');fold45.scrollTop=20;fold45.getBoundingClientRect=()=>({top:100,bottom:240,height:140});fields45[4].parentElement.getBoundingClientRect=()=>({top:255,bottom:305,height:50});let localScroll45=null;fold45.scrollTo=options=>{localScroll45=options;fold45.scrollTop=options.top;};
 run('wbD02RevealField(document.getElementById("d02-profile-editor")._d02Fields.secret)');assert.deepEqual({...localScroll45},{top:89,behavior:'smooth'});assert.equal(dashboard.scrollTop,0);
 api45.inert=true;localScroll45=null;run('wbD02RevealField(document.getElementById("d02-profile-editor")._d02Fields.secret)');assert.equal(localScroll45,null);api45.inert=false;
 pass('被遮字段只滚动表单窗口，不推动外页或Token；失活表单禁止迟到滚动');
 fields45[3].focus();dashboard.clientHeight=340;run('wbD02ApplyLayout()');dashboard.clientWidth=500;run('wbD02ApplyLayout()');assert.equal(dashboard._d02InputFrame.width,500);assert.equal(dashboard._d02InputFrame.height,340);
 run(`workspace='input45-next';renderD02Page()`);assert.equal(dashboard._d02InputFrame,null);assert.equal(run('wbD02UI.focus'),'token');assert.equal(dashboard.style['--d02-tools-lift'],'0px');
 assert(!html.includes('.is-service-compact')&&!html.includes('.is-search-compact')&&!html.includes('d02-field-nav'));assert(parseFloat(css43('#d02-tools').match(/transform ([.\d]+)s/)[1])<=.18);assert(css43('.wb-d02').includes('touch-action: auto'));
 pass('横向尺寸变化重取几何，工作区切换清输入快照；旧压缩与单字段投影已彻底移除');
 // v46: same service owner, native list, one primary action and identity-safe queries.
 document.activeElement=null;dashboard.clientHeight=608;dashboard.clientWidth=300;
 run(`workspace='service46';wbState.profiles={};wbState.balances={};wbState.configs[workspace]={modelId:'',reasoningLevel:'medium',permissionMode:'read-only',workMode:'chat'};wbServices={};renderD02Page();wbD02Focus('service')`);
 let sv46=serviceView();const primary46=sv46.primary,footer46=sv46.footer;
 assert.equal(sv46.rail.children.length,1);assert(sv46.rail.firstElementChild.classList.contains('d02-api-empty'));assert.equal(sv46.card.querySelector('.d02-profile-nav'),null);assert(!css43('.d02-profile-list').includes('scroll-snap'));assert(css43('.d02-profile-list').includes('touch-action: pan-y'));
 primary46.fire('click');await tick();let fields46=sv46.editor._d02Fields;
 assert.equal(fields46.alias.value,'DeepSeek 01');assert.equal(fields46.base.value,'https://api.deepseek.com');assert.equal(fields46.models.value,'deepseek-flash');assert(fields46.alias.hidden);assert.equal(sv46.footer.dataset.mode,'edit');assert(sv46.setup.inert&&sv46.rail.inert);
 const config46=run('JSON.stringify(wbConfig())');sv46.tracks[0].buttons[0].fire('click');sv46.select.fire('change');assert.equal(run('JSON.stringify(wbConfig())'),config46);
 pass('空状态自然短条，单一主按钮进入三字段编辑；自动名称和预设可用，编辑时旧参数不能误操作');
 fields46.provider.value='openai';fields46.provider.fire('change');assert.equal(fields46.base.value,'');assert.equal(fields46.models.value,'');assert.equal(fields46.alias.value,'OpenAI 兼容 01');
 fields46.base.value='https://custom.example.test/v1';fields46.models.value='custom-model';sv46.editor.querySelector('.d02-editor-name').fire('click');await tick();assert(!fields46.alias.hidden);fields46.alias.value='我的服务';fields46.alias.fire('blur');assert(fields46.alias.hidden);assert.equal(sv46.editor.querySelector('.d02-editor-name').textContent,'我的服务');
 fields46.provider.value='deepseek';fields46.provider.fire('change');assert.equal(fields46.base.value,'https://custom.example.test/v1');assert.equal(fields46.models.value,'custom-model');assert.equal(fields46.alias.value,'我的服务');
 sv46.cancel.fire('click');await tick();assert.equal(sv46.primary,primary46);assert.equal(sv46.footer,footer46);assert.equal(footer46.dataset.mode,'browse');assert(sv46.cancel.inert);
 pass('服务切换只替换未改预设，手填名称／地址／模型不丢失；名称原位点改，取消还原同一底栏');
 run(`globalThis.storeCount46=0;globalThis.revoked46=[];wbServices.storeCredential=()=>{storeCount46++;return new Promise(resolve=>{globalThis.storeResolve46=resolve})};wbServices.revokeCredential=async value=>{revoked46.push(value.credentialRef)};wbEditProfile()`);
 fields46=sv46.editor._d02Fields;fields46.secret.value='TEST-ONLY-46';primary46.fire('click');primary46.fire('click');await tick();assert.equal(run('storeCount46'),1);assert(primary46.disabled);assert.equal(fields46.secret.value,'');assert(!sv46.cancel.disabled);
 run(`storeResolve46({credentialRef:'test-ref46'})`);await tick();assert.equal(run('wbD02UI.editor'),null);assert.equal(footer46.dataset.mode,'browse');assert(!primary46.disabled&&sv46.cancel.inert);assert.equal(sv46.rows.size,1);assert.equal(run('Object.values(wbState.profiles)[0].alias'),'DeepSeek 01');assert(!saved.some(x=>x.includes('TEST-ONLY-46')));
 const addedId46=run('Object.keys(wbState.profiles)[0]');primary46.fire('click');await tick();assert.equal(sv46.editor._d02Fields.alias.value,'DeepSeek 02');sv46.cancel.fire('click');await tick();
 pass('新增与保存复用一个按钮，等待中重复点击只提交一次；完成原位追加，编号自动避重且不保存明文Key');
 run(`for(let n=1;n<=5;n++){const id='list46-'+n;wbState.profiles[id]={profileId:id,alias:'配置 '+n,providerType:'deepseek',baseUrl:'https://api.example.test',supportedModels:['model46'],enabled:true,credentialRef:'ref-'+n,connectionState:'unverified'}};wbD02RefreshService()`);
 const rows46=[...sv46.rail.children];sv46.rail.scrollTop=87;const p146=sv46.rows.get('list46-1'),p246=sv46.rows.get('list46-2');assert(p146.actions.inert&&p246.actions.inert);
 const beforeHidden46=run('JSON.stringify(wbConfig())');p146.use.fire('click');p146.edit.fire('click');await tick();assert.equal(run('wbD02UI.editor'),null);assert.equal(run('JSON.stringify(wbConfig())'),beforeHidden46);
 p146.toggle.fire('click');await tick();assert(!p146.actions.inert&&p246.actions.inert);p246.toggle.fire('click');await tick();assert(p146.actions.inert&&!p246.actions.inert);assert.equal(sv46.rail.querySelectorAll('.is-expanded').length,1);
 run('wbD02RefreshService()');assert.deepEqual([...sv46.rail.children],rows46);assert.equal(sv46.rail.scrollTop,87);assert.equal(sv46.rows.size,6);assert(sv46.rows.get('list46-2')===p246);
 pass('六个API为固定自然短条，展开一个邻居让位；隐藏动作不可执行，刷新复用节点和纵向位置');
 run(`wbState.balances['list46-1']={profileId:'list46-1',status:'ready',value:18,currency:'CNY',fetchedAt:Date.now()};wbServices.queryBalance=()=>{globalThis.balanceCount46=(globalThis.balanceCount46||0)+1;return new Promise(resolve=>{globalThis.balanceResolve46=resolve})};wbD02RefreshService()`);
 const oldBalance46=run(`JSON.stringify(wbState.balances['list46-1'])`);p146.balance.fire('click');p146.balance.fire('click');await tick();assert.equal(run('balanceCount46'),1);assert(p146.balance.disabled&&p146.balance.textContent.includes('¥18'));assert.equal(run(`JSON.stringify(wbState.balances['list46-1'])`),oldBalance46);
 run('renderD02Page();wbD02Focus("service")');sv46=serviceView();sv46.rows.get('list46-1').balance.fire('click');await tick();assert.equal(run('balanceCount46'),1);assert(sv46.rows.get('list46-1').balance.disabled);
 run('balanceResolve46({status:"ready",value:22,currency:"CNY",fetchedAt:Date.now()})');await tick();assert(sv46.rows.get('list46-1').balance.textContent.includes('¥22'));assert(!sv46.rows.get('list46-1').balance.disabled);
 pass('直接点余额保留旧值等待，同配置的重复点击与整页重建均不重复查询，结果更新常驻短条');
 run(`wbServices.queryBalance=async()=>{const error=new Error('no access');error.code='forbidden';throw error};wbD02RefreshService()`);
 const priorFailure46=run(`JSON.stringify(wbState.balances['list46-1'])`);sv46.rows.get('list46-1').balance.fire('click');await tick();assert.equal(run(`JSON.stringify(wbState.balances['list46-1'])`),priorFailure46);assert(sv46.rows.get('list46-1').balance.textContent.includes('¥22'));assert(sv46.rows.get('list46-1').balance.title.includes('权限不足'));assert(!sv46.rows.get('list46-1').balance.disabled);
 run(`wbServices.queryBalance=async()=>({status:'ready',value:'bad',currency:'CNY'});wbD02RefreshService()`);sv46.rows.get('list46-1').balance.fire('click');await tick();assert.equal(run(`JSON.stringify(wbState.balances['list46-1'])`),priorFailure46);
 pass('查询失败／非法结果保留上次余额和币种，不变成—或假零值，错误通过提示显示');
 run(`wbServices.queryBalance=()=>new Promise(resolve=>{globalThis.balanceResolve46=resolve});wbD02RefreshService()`);sv46.rows.get('list46-1').balance.fire('click');await tick();run(`wbState.profiles['list46-1'].credentialRef='changed-ref46';balanceResolve46({status:'ready',value:999,currency:'CNY'})`);await tick();assert.equal(run(`JSON.stringify(wbState.balances['list46-1'])`),priorFailure46);
 sv46.rows.get('list46-1').balance.fire('click');await tick();run(`workspace='service46-other';renderD02Page();wbD02Focus('plugins');balanceResolve46({status:'ready',value:24,currency:'CNY'})`);await tick();assert.equal(run('wbD02UI.focus'),'plugins');assert.equal(run(`wbState.balances['list46-1'].value`),24);assert.equal(serviceView().workspaceId,'service46-other');
 pass('Key换绑使旧余额回调失效，换工作区的确认只归原全局配置，不抢新页焦点');
 run(`wbD02Focus('service');wbEditProfile('list46-1')`);const existingName46=serviceView().editor._d02Fields.alias.value;serviceView().editor._d02Fields.provider.value='openai';serviceView().editor._d02Fields.provider.fire('change');assert.equal(serviceView().editor._d02Fields.alias.value,existingName46);serviceView().editor._d02Fields.provider.value='deepseek';serviceView().editor._d02Fields.provider.fire('change');const renameBalance46=run(`JSON.stringify(wbState.balances['list46-1'])`);serviceView().editor._d02Fields.alias.value='只改名称';serviceView().primary.fire('click');await tick();assert.equal(run(`JSON.stringify(wbState.balances['list46-1'])`),renameBalance46);
 run(`wbEditProfile('list46-1')`);serviceView().editor._d02Fields.base.value='https://changed.example.test';serviceView().primary.fire('click');await tick();assert.equal(run(`wbState.balances['list46-1']`),undefined);run(`wbD02Focus('plugins')`);
 pass('改名称或模型保留同一账户余额，更换Key／服务地址／类型才失效，不把旧余额冒充新账户');
 const pv46=document.getElementById('d02-plugins')._d02PluginView;
 assert.equal(pv46.batch.parentElement,pv46.controls);assert.equal(pv46.scroll.parentElement,pv46.root);assert(!pv46.scroll.contains(pv46.batch));assert.deepEqual(pv46.scroll.children,[pv46.list]);assert.equal(pv46.card.children[pv46.card.children.indexOf(pv46.controls)+1],pv46.root.parentElement);
 assert(css43('#d02-plugins .d02-fold-inner').includes('gap: 0'));assert(css43('.d02-plugin-scroll::after').includes('height: 1px'));assert(css43('.d02-batch-toggle').includes('box-sizing: border-box'));assert.equal(basis43('.d02-plugin-batch'),36);assert(css43('.d02-batch-toggle').includes('height: 34px'));
 pv46.list.scrollTop=32;pv46.list.fire('scroll');assert(pv46.scroll.classList.contains('has-scrolled'));pv46.list.scrollTop=0;pv46.list.fire('scroll');assert(!pv46.scroll.classList.contains('has-scrolled'));
 pv46.buttons[1].fire('click');await tick();assert(pv46.batchActions.hidden&&!pv46.batch.hidden);pv46.buttons[0].fire('click');await tick();assert(!pv46.batchActions.hidden);assert(pv46.batch.parentElement===pv46.controls);
 pass('批量区在列表裁切窗外且紧邻，圆环预算完整；滚动才加强柔影，切标签不重挂工具区');
 // Real row utilization and minimum height are checked by ui_geometry_browser.
 assert(css43('#d02-profile-editor').includes('border: 0'));assert(!html.includes('#d02-service.is-editing .d02-fold-inner { overflow'));assert(css43('.d02-service-footer').includes('min-height: 44px'));
 pass('字段窗口与固定底栏保持，没有第二表单滚动层；实际高度由真实浏览器用例检查');

 // v47: the split is only a CSS projection of the existing editor job.
 document.activeElement=null;dashboard.clientHeight=608;
 run(`workspace='actions47';wbState.profiles={};wbState.balances={};wbState.configs[workspace]={modelId:'',reasoningLevel:'medium',permissionMode:'read-only'};wbServices={};renderD02Page();wbD02Focus('service')`);
 const sv47=serviceView(),action47=sv47.action,halves47=action47.querySelectorAll('.d02-action-half'),labels47=action47.querySelectorAll('.d02-primary-label'),token47=document.getElementById('d02-usage');
 assert.equal(action47.querySelectorAll('button').length,2);assert.equal(halves47.length,2);assert.deepEqual(halves47.map(node=>node.querySelector('.d02-primary-browse').textContent),['新增','API']);assert(halves47.every(node=>node.getAttribute('aria-hidden')==='true'));assert(sv47.cancel.inert&&sv47.cancel.tabIndex===-1&&sv47.cancel.getAttribute('aria-hidden')==='true');
 sv47.cancel.fire('click');await tick();assert.equal(run('wbD02UI.editor'),null);assert.equal(sv47.footer.dataset.mode,'browse');
 for(let n=0;n<16;n++){sv47.primary.fire('click');await tick();assert.equal(sv47.footer.dataset.mode,'edit');assert(!sv47.cancel.inert&&sv47.cancel.tabIndex===0);sv47.editor._d02Fields.secret.value='EPHEMERAL-47';sv47.cancel.fire('click');await tick();assert.equal(sv47.footer.dataset.mode,'browse');assert(sv47.cancel.inert);assert.equal(sv47.editor._d02Fields.secret.value,'');assert.equal(sv47.action,action47);assert.deepEqual(action47.querySelectorAll('.d02-primary-label'),labels47);assert.equal(document.getElementById('d02-usage'),token47);}
 assert(css43('.d02-action-half').includes('transition: transform ')&&!css43('.d02-action-half').includes('width .'));assert(css43('.d02-service-action').includes('height: 36px'));
 pass('新增／API从中缝分离的常驻节点16轮复用，回退立即禁止取消与清Key，无额外按钮、宽度逐帧动画或业务状态');
 run(`globalThis.calls47=0;globalThis.revokes47=[];wbServices.storeCredential=()=>{calls47++;return new Promise(resolve=>globalThis.credential47=resolve)};wbServices.revokeCredential=async value=>revokes47.push(value.credentialRef)`);
 sv47.primary.fire('click');await tick();sv47.editor._d02Fields.secret.value='TEMPORARY-47';sv47.primary.fire('click');sv47.primary.fire('click');await tick();assert.equal(run('calls47'),1);assert.equal(sv47.footer.dataset.busy,'true');assert(!sv47.cancel.disabled&&!sv47.cancel.inert);
 sv47.cancel.fire('click');await tick();sv47.primary.fire('click');await tick();const newer47=sv47.editor._d02Fields;newer47.alias.value='新草稿47';run(`credential47({credentialRef:'unused-47'})`);await tick();assert.equal(sv47.editor._d02Fields,newer47);assert.equal(newer47.alias.value,'新草稿47');assert.equal(run('Object.keys(wbState.profiles).length'),0);assert.deepEqual(Array.from(run('revokes47')),['unused-47']);assert.equal(sv47.footer.dataset.mode,'edit');sv47.cancel.fire('click');await tick();
 pass('保存等待仍可从右半取消并立刻反向新增，迟到凭据不覆盖新草稿，回退后按钮可再次使用');
 run(`wbState.profiles.delete47={profileId:'delete47',alias:'删除测试',providerType:'test',enabled:true,credentialRef:'delete-ref47',supportedModels:['model47'],baseUrl:'https://example.test'};wbServices.revokeCredential=()=>new Promise(resolve=>globalThis.revoke47=resolve);wbD02RefreshService();wbDeleteProfile('delete47')`);
 assert.equal(sv47.footer.dataset.mode,'delete');assert.equal(sv47.primary.getAttribute('aria-label'),'确认删除');sv47.primary.fire('click');await tick();assert(sv47.cancel.disabled&&sv47.primary.disabled);sv47.cancel.fire('click');await tick();assert.equal(sv47.footer.dataset.mode,'delete');run('revoke47({})');await tick();assert.equal(run('wbState.profiles.delete47'),undefined);assert.equal(sv47.footer.dataset.mode,'browse');assert(sv47.cancel.inert);
 pass('确认删除复用同一拆分组件，撤销凭据等待中两半禁重复，完成后合回新增状态');

 run(`wbServices={};wbD02Focus('plugins')`);const pv47=document.getElementById('d02-plugins')._d02PluginView,stats47=pv47.card.querySelector('.d02-plugin-counts'),statValues47=pv47.counts.slice(),toolbar47=pv47.toolbar;
 assert.equal(stats47.parentElement,pv47.batch);assert.deepEqual(pv47.batch.children,[stats47,pv47.batchActions]);assert.deepEqual(pv47.controls.children,[toolbar47,pv47.feedback,pv47.batch]);assert.equal(pv47.scroll.parentElement,pv47.root);assert(!pv47.root.contains(stats47));assert(!pv47.scroll.contains(pv47.batchActions));
 const headBudget47=34+8+36,headBudget46=30+34+8+36;assert.equal(headBudget46-headBudget47,30);assert.equal(basis43('.d02-plugin-batch'),36);assert(css43('.d02-plugin-batch .d02-plugin-counts').includes('flex: 1 1 0'));assert(css43('.d02-plugin-counts').includes('repeat(3,minmax(0,1fr))'));
 const rowNodes47=[...pv47.rows.values()].map(row=>row.node);pv47.list.scrollTop=54;run(`wbD02Focus('token')`);assert(!stats47.inert&&pv47.batchActions.inert&&pv47.toolbar.inert);run(`wbD02Focus('plugins')`);assert(!pv47.batchActions.inert&&!pv47.toolbar.inert);assert.equal(pv47.list.scrollTop,54);assert.deepEqual([...pv47.rows.values()].map(row=>row.node),rowNodes47);
 pv47.buttons[1].fire('click');await tick();assert(!pv47.batch.hidden&&pv47.batchActions.hidden&&pv47.batchActions.inert);assert.equal(stats47.parentElement,pv47.batch);pv47.buttons[0].fire('click');await tick();assert(!pv47.batchActions.hidden&&!pv47.batchActions.inert);assert.equal(pv47.toolbar,toolbar47);assert.deepEqual(pv47.counts,statValues47);
 pass('统计三等分移至批量行左侧，收起可读、切已安装只隐藏右侧操作；几何预算多出30px且搜索与统计节点不搬家');
 const stableRows47=[...pv47.rows.values()].map(row=>row.node),descriptor47=Object.getOwnPropertyDescriptor(Element.prototype,'textContent');let textWrites47=0;
 for(const node of [...pv47.counts,...[...pv47.rows.values()].flatMap(row=>[row.name,row.caption,row.quickLabel,row.purpose,row.compatibility])])Object.defineProperty(node,'textContent',{get(){return descriptor47.get.call(this)},set(v){textWrites47++;descriptor47.set.call(this,v)},configurable:true});
 const originalItems47=run('wbD02PluginItems');let snapshots47=0;context.originalItems47=originalItems47;context.countSnapshot47=()=>snapshots47++;run(`wbD02PluginItems=function(tab){countSnapshot47();return originalItems47(tab)}`);
 for(let n=0;n<12;n++)run('wbD02RefreshPlugins()');assert.equal(textWrites47,0);assert.equal(snapshots47,24);assert.deepEqual([...pv47.rows.values()].map(row=>row.node),stableRows47);
 const beforeInstalled47=Number(pv47.counts[1].textContent),one47=[...pv47.rows.values()].find(row=>row.item.previewOnly&&!row.quick.disabled);assert(one47);one47.quick.fire('click');await tick();await finishInstalls();assert.equal(Number(pv47.counts[1].textContent),beforeInstalled47+1);assert.equal(one47.quickLabel.textContent,'已安装');assert(textWrites47>0);run('wbD02PluginItems=originalItems47');
 pass('12次无变化插件刷新不重写数字／标题／按钮文字，每次只取两份目录快照；真实变化仍即时更新');
 run(`wbD02Focus('service')`);const dot47=sv47.statusDot,status47=sv47.statusText;let statusWrites47=0;Object.defineProperty(status47,'textContent',{get(){return descriptor47.get.call(this)},set(v){statusWrites47++;descriptor47.set.call(this,v)},configurable:true});
 for(let n=0;n<12;n++)run('wbD02RefreshService()');assert.equal(sv47.statusDot,dot47);assert.equal(sv47.statusText,status47);assert.deepEqual(sv47.status.children,[dot47,status47]);assert.equal(statusWrites47,0);
 pass('12次服务刷新复用状态灯与文字节点，不重复生成头部；异步业务身份及其余动画owner保持');

 // v50: mixed extension search and existing lifecycle, without a rendering claim.
 document.activeElement=null;dashboard.clientHeight=608;
 run(`workspace='extensions50';wbD02UI.search='';wbD02UI.pluginTab='market';globalThis.skillRuntimeCalls50=0;wbServices={catalog:[{pluginId:'legacy50',name:'资料插件',publisher:'目录提供者',purpose:'检索文档',capabilities:['独有读取权限']},{pluginId:'skill50',kind:'SKILLS',name:'写作助手',publisher:'技能提供者',purpose:'编写说明',capabilities:['校对文稿']}],installPlugin:async()=>{globalThis.skillRuntimeCalls50++;return {status:'installed',installationId:'wrong-skill-runtime'}}};wbState.installations={};wbState.bindings={};renderD02Page();wbD02Focus('plugins')`);
 const tools50=document.getElementById('d02-tools'),tv50=tools50._d02ToolsView,pv50=document.getElementById('d02-plugins')._d02PluginView,service50=document.getElementById('d02-service'),token50=document.getElementById('d02-usage');
 assert.equal(tv50.buttons.service.textContent,'模型配置');assert.equal(tv50.buttons.plugins.textContent,'拓展市场');assert.equal(tools50.querySelector('[role="tablist"]').getAttribute('aria-label'),'模型配置与拓展市场');
 assert(!html.includes('当前服务')&&!html.includes('插件市场'));assert.equal(pv50.search.placeholder,'搜索插件 / Skills');assert.equal(pv50.search.getAttribute('aria-label'),'搜索插件与 Skills');assert.equal(pv50.counts[0].textContent,'14');
 assert.equal(run('WB_D02_PLUGIN_EXAMPLES.filter(item=>item.kind==="skill").length'),4);assert.equal(run('WB_D02_PLUGIN_EXAMPLES.filter(item=>item.kind==="plugin").length'),8);
 pass('模型配置／拓展市场文案一致，统一搜索入口含八个插件与四个Skills示例，旧标识保留');
 const search50=value=>{pv50.search.value=value;pv50.search.fire('input');return [...pv50.rows.values()];};
 for(const query of ['skill','SKILLS','  技能  ']){const rows=search50(query);assert.equal(rows.length,5);assert(rows.every(row=>run(`wbD02ExtensionKind({kind:${JSON.stringify(row.item.kind)}})`)==='skill'));}
 assert.equal(search50('代码审查')[0].item.pluginId,'preview-layout-skill-review');assert.equal(search50('校对文稿')[0].item.pluginId,'skill50');assert.equal(search50('技能提供者')[0].item.pluginId,'skill50');assert.equal(search50('独有读取权限')[0].item.pluginId,'legacy50');
 for(const query of ['plugin','插件']){const rows=search50(query);assert.equal(rows.length,9);assert(rows.every(row=>row.item.kind!=='skill'&&row.item.kind!=='SKILLS'));}
 search50('没有这个拓展');assert.equal(pv50.rows.size,0);assert(pv50.list.textContent.includes('没有匹配的拓展'));search50('');assert.equal(pv50.rows.size,14);
 pass('输入事件可按插件／Skills类型、名称、说明来源和能力检索，大小写／空格兼容，清空恢复全部结果');
 const business50=run('JSON.stringify(wbState)'),saves50=saved.length;
 const externalSkill50=pv50.rows.get('market:skill50');assert(externalSkill50.quick.disabled);externalSkill50.quick.fire('click');await tick();assert.equal(run('skillRuntimeCalls50'),0);
 const skillPreview50=pv50.rows.get('market:preview-layout-skill-review');assert(skillPreview50.caption.textContent.startsWith('Skill ·'));skillPreview50.quick.fire('click');await tick();await finishInstalls();
 assert.equal(run('skillRuntimeCalls50'),0);assert.equal(run('JSON.stringify(wbState)'),business50);assert.equal(saved.length,saves50);
 pv50.buttons[1].fire('click');await tick();const installedSkill50=search50('skills')[0];assert(installedSkill50);assert.equal(installedSkill50.item.kind,'skill');assert(installedSkill50.caption.textContent.startsWith('Skill · 示例'));assert(installedSkill50.run.hidden);
 installedSkill50.configure.fire('click');installedSkill50.quick.fire('click');await tick();assert.equal(pv50.counts[2].textContent,'1');assert.equal(run('skillRuntimeCalls50'),0);assert.equal(run('JSON.stringify(wbState)'),business50);assert.equal(saved.length,saves50);
 pass('Skills示例保持类型且仅暂存展示，外部Skill不会误走插件安装接口，不写真实安装或业务状态');
 pv50.buttons[0].fire('click');await tick();search50('skill');pv50.list.scrollTop=64;pv50.list.fire('scroll');const rows50=[...pv50.rows.values()].map(row=>row.node),draft50=service50._d02ServiceView;
 for(let n=0;n<24;n++){tv50.buttons[n%2?'plugins':'service'].fire('click');await tick();assert.equal(document.getElementById('d02-tools'),tools50);assert.equal(document.getElementById('d02-service'),service50);assert.equal(document.getElementById('d02-usage'),token50);assert.equal(pv50.search.value,'skill');assert.equal(pv50.list.scrollTop,64);assert.deepEqual([...pv50.rows.values()].map(row=>row.node),rows50);const current=n%2?'plugins':'service';assert.equal(run('wbD02ToolPage()'),current);assert.equal(tv50.buttons[current].getAttribute('aria-selected'),'true');assert(document.getElementById('d02-'+(n%2?'service':'plugins')).inert);}
 tv50.buttons.service.fire('click');await tick();const hiddenQuery50=run('wbD02UI.search');pv50.search.value='失活输入';pv50.search.fire('input');assert.equal(run('wbD02UI.search'),hiddenQuery50);assert.equal(service50._d02ServiceView,draft50);assert.equal(run('JSON.stringify(wbState)'),business50);
 pass('24次快速双向切换复用两页及列表位置，立即禁用旧页，隐藏搜索回调不改变业务或检索状态');

 // A full local redraw carries the current tab offsets to its replacement view.
 const offsets54={...pv50.scrollPositions};const list54=pv50.list.scrollTop;run('renderD02Page()');const rebuilt54=document.getElementById('d02-plugins')._d02PluginView;assert.equal(rebuilt54.list.scrollTop,list54);assert.equal(rebuilt54.scrollPositions.market,offsets54.market);
 pass('同工作区后台刷新也保留市场浏览位置，不把常驻交互重置到列表开头');
 // v54: asynchronous preview sequence, cancellation and stable scroll owners.
 document.activeElement=null;dashboard.clientHeight=608;
 run(`workspace='motion54';wbServices={catalog:[]};wbState.installations={};wbState.bindings={};wbD02UI.search='';wbD02UI.pluginTab='market';renderD02Page();wbD02Focus('plugins')`);
 const v54=document.getElementById('d02-plugins')._d02PluginView,ids54=Array.from(run('WB_D02_PLUGIN_EXAMPLES.map(i=>i.pluginId)')),r54=v54.rows.get('market:'+ids54[0]),quick54=r54.quick;
 v54.list.scrollTop=180;v54.list.fire('scroll');
 const install54=run(`wbD02InstallVisual(document.getElementById('d02-plugins')._d02PluginView,WB_D02_PLUGIN_EXAMPLES[0])`);
 await new Promise(resolve=>setTimeout(resolve,240));
 const progress54=Number(quick54.style['--d02-install-progress']);assert(progress54>0&&progress54<1);assert(quick54.disabled&&quick54.getAttribute('aria-busy')==='true');assert.equal(v54.counts[1].textContent,'0');assert.equal(v54.list.scrollTop,180);assert.equal(r54.quick,quick54);
 quick54.fire('click');await tick();assert.equal(run('wbD02UI.installJobs.size'),1);assert(await install54);assert.equal(v54.counts[1].textContent,'1');assert.equal(quick54.getAttribute('aria-busy'),'false');assert.equal(r54.quickLabel.textContent,'已安装');
 pass('单条示例等待可见进度再确认，重点击不重复安装，原按钮／文字／浏览位置保持');
 for(let n=0;n<8;n++){v54.buttons[1].fire('click');await tick();assert.equal(v54.list.scrollTop,0);v54.buttons[0].fire('click');await tick();assert.equal(v54.list.scrollTop,180);}assert.equal(v54.scrollPositions.market,180);
 pass('市场／已安装八轮往返即时恢复独立位置，不由前一标签的滚动事件覆写');
 v54.searchSubmit.fire('click');await tick();assert.equal(document.activeElement,v54.search);assert(v54.card.classList.contains('is-searching'));assert(v54.searchSubmit.querySelector('svg'));
 v54.search.value='Skills';v54.search.fire('input');assert([...v54.rows.values()].every(row=>row.item.kind==='skill'));v54.search.value='';v54.search.fire('input');v54.search.blur();await tick();
 pass('放大镜入口实际聚焦检索，中文／Skills 筛选仍由原搜索 owner 更新');
 v54.batchToggle.fire('click');await tick();v54.rows.get('market:'+ids54[2]).quick.fire('click');v54.rows.get('market:'+ids54[1]).quick.fire('click');await tick();
 const bulk54=run("wbD02InstallSelected(document.getElementById('d02-plugins')._d02PluginView)");await new Promise(resolve=>setTimeout(resolve,230));
 assert.equal(run('wbD02UI.installJobs.values().next().value.pluginId'),ids54[1]);assert(Number(v54.rows.get('market:'+ids54[1]).quick.style['--d02-install-progress'])>0);assert.equal(v54.rows.get('market:'+ids54[2]).quick.getAttribute('aria-busy'),'false');assert.equal(v54.counts[1].textContent,'1');
 await bulk54;assert.deepEqual(Array.from(run('Object.values(wbD02UI.previewPlugins).map(i=>i.pluginId)')),ids54.slice(0,3));assert.equal(run('wbD02UI.pluginSelection.length'),0);assert.equal(v54.batchJob,null);assert.equal(Number(v54.rows.get('market:'+ids54[1]).quick.style['--d02-install-progress']),1);assert(v54.rows.get('market:'+ids54[2]).quick.classList.contains('is-installed'));
 pass('逆序勾选仍按列表上至下依次处理，一个圆环增长时下一项等待，完成后保留满环');
 const cancelled54=run("wbD02InstallVisual(document.getElementById('d02-plugins')._d02PluginView,WB_D02_PLUGIN_EXAMPLES[3])");await new Promise(resolve=>setTimeout(resolve,150));run("wbD02Focus('service')");assert.equal(await cancelled54,false);assert.equal(v54.counts[1].textContent,'3');assert.equal(run('wbD02UI.installJobs.size'),0);
 pass('切去模型页取消未确认的演示作业，不留下假安装或按钮锁');
 run("wbD02Focus('plugins')");v54.batchToggle.fire('click');await tick();v54.batchToggle.fire('click');await tick();v54.rows.get('market:'+ids54[4]).quick.fire('click');v54.rows.get('market:'+ids54[5]).quick.fire('click');await tick();
 const abandoned54=run("wbD02InstallSelected(document.getElementById('d02-plugins')._d02PluginView)");await new Promise(resolve=>setTimeout(resolve,120));run('currentPoolSlot=0');await abandoned54;assert.equal(v54.counts[1].textContent,'3');assert.equal(run('wbD02UI.installJobs.size'),0);assert.equal(v54.batchJob,null);run('currentPoolSlot=1');
 pass('离开 D02 池停止剩余批量示例，不在隐藏池逐项偷偷安装');
 run("wbD02UI.previewUsage=true;wbD02Focus('token');wbD02RefreshUsage(document.getElementById('d02-usage'))");const token54=document.getElementById('d02-usage')._d02UsageView;
 assert.equal(token54.axis.length,6);const grid54=token54.svg.children.filter(node=>node.tagName==='line');assert.equal(grid54.length,6);assert(token54.axis.every((node,i)=>Math.abs(parseFloat(node.style.top)-Number(grid54[i].getAttribute('y1'))/144*100)<1e-8));
 assert.equal(run("wbD02Money(12.5,'USD')"),'$12.5');assert.equal(run("wbD02Money(0,'CNY')"),'¥0');assert.equal(run("wbD02Money(6,'EUR')"),'€6');assert.equal(run("wbD02Money(3,'points')"),'3 points');
 pass('六条轴线与标值共用刻度，余额保留真实币种符号，非货币单位不强行添加币种');

 run('wbD02CancelTokenGrowth();wbD02CancelUsageCounters();wbD02CancelHeaderMotion()');
 const makeUpdateCard=()=>{const card=new Element('section'),body=new Element('div'),fold=new Element('div');card.classList.add('d02-tool-page');fold.classList.add('d02-fold');card.append(fold,body);documentRoot.append(card);context.updateTestBody=body;run('wbRenderService(updateTestBody)');return {card,body};};
 let updateCalls=0;context.window.DSHNative={openAppUpdate(){updateCalls++;},openUiUpdate(){updateCalls++;}};
 const nativeUpdate=makeUpdateCard();
 assert.equal(nativeUpdate.body.querySelector('.d02-native-update'),null);assert(!nativeUpdate.body.querySelector('.d02-api-heading').classList.contains('d02-api-heading-native'));assert.equal(updateCalls,0);
 pass('APK模型配置恢复原API标题结构，原生更新入口不会占用列表标题或触发选包');
 assert(!html.includes('.d02-api-heading-native')&&!html.includes('.d02-native-update'));pass('移除撑高API标题的更新按钮样式，保持原22px标题行');
 delete context.window.DSHNative;const browserUpdate=makeUpdateCard();assert.equal(browserUpdate.body.querySelector('.d02-native-update'),null);assert(!browserUpdate.body.querySelector('.d02-api-heading').classList.contains('d02-api-heading-native'));
 nativeUpdate.card.remove();browserUpdate.card.remove();delete context.updateTestBody;
 pass('没有原生桥时不插入更新按钮或改变API标题行布局');
 completed=true;
 fs.writeFileSync(path.join(root,'docs/d02-checks.json'),JSON.stringify({version:manifest.version,checks,passed:true,browser:false,android:false},null,2)+'\n');
 console.log(`${checks} contract checks passed; no browser layout or Android claims.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
