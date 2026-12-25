// Shipped composer owners and events with a minimal DOM, not a layout engine.
// Deferred service adapters exercise stop/late-answer races without a real Key.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const html=fs.readFileSync(path.join(root,manifest.frontend),'utf8');
let document;
class Element {
  constructor(tag){this.tagName=tag.toLowerCase();this.children=[];this.attrs={};this.dataset={};this.events={};this.className='';this._text='';this.style={setProperty(k,v){this[k]=v}};this.value='';this.selectionStart=this.selectionEnd=0;this.clientHeight=192;this.scrollTop=0;this.hidden=false;this.disabled=false;this.inert=false;
    this.classList={contains:x=>this.className.split(' ').includes(x),toggle:(x,on)=>{on??=!this.classList.contains(x);this.className=this.className.split(' ').filter(t=>t&&t!==x).concat(on?[x]:[]).join(' ');},add:(...xs)=>xs.forEach(x=>this.classList.toggle(x,true)),remove:(...xs)=>xs.forEach(x=>this.classList.toggle(x,false))};}
  set textContent(v){this._text=String(v);this.replaceChildren();}get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
  append(...xs){for(const x of xs){x.parentElement=this;this.children.push(x);}}
  replaceChildren(...xs){this.children.forEach(x=>x.parentElement=null);this.children=[];this.append(...xs);}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='id')this.id=String(v);if(k==='class')this.className=String(v);if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,x)=>x.toUpperCase())]=String(v);if(['disabled','inert','hidden'].includes(k))this[k]=true;}
  getAttribute(k){return this.attrs[k]??null;}removeAttribute(k){delete this.attrs[k];}
  matches(sel){return sel.split(',').some(s=>{s=s.trim();if(s[0]==='#')return this.id===s.slice(1);if(s[0]==='.')return this.classList.contains(s.slice(1));const m=s.match(/^\[([^\]=]+)(?:="([^"]*)")?\]$/);return m?this.attrs[m[1]]!=null&&(m[2]==null||this.attrs[m[1]]===m[2]):this.tagName===s;});}
  querySelectorAll(s){const out=[];for(const x of this.children){if(x.matches(s))out.push(x);out.push(...x.querySelectorAll(s));}return out;}querySelector(s){return this.querySelectorAll(s)[0]||null;}
  closest(s){return this.matches(s)?this:this.parentElement?.closest(s)||null;}contains(x){return x===this||this.children.some(child=>child.contains(x));}
  addEventListener(name,fn){(this.events[name]||=[]).push(fn);}
  fire(name,fields={}){const event={target:this,key:'',isComposing:false,preventDefault(){this.prevented=true},stopPropagation(){},...fields};for(const fn of this.events[name]||[])fn(event);return event;}
  focus(){document.activeElement=this;this.fire('focus');}blur(){document.activeElement=null;this.fire('blur');}
  setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b;}
}
const body=new Element('body'),stack=[body];
const markup=html.slice(html.indexOf('<div id="comp-F01-dock"'),html.indexOf('<div class="pool-card-unit has-code" id="comp-D02"'));
for(const token of markup.matchAll(/<\/?[\w-]+\b[^>]*>|[^<]+/g)){
 const value=token[0];if(value.startsWith('</')){if(stack.length>1)stack.pop();continue;}
 if(value.startsWith('<')){const tag=/^<([\w-]+)/.exec(value)[1],el=new Element(tag);for(const attr of value.matchAll(/([\w-]+)(?:="([^"]*)")?/g)){if(attr.index===1)continue;el.setAttribute(attr[1],attr[2]??'');}stack.at(-1).append(el);if(!value.endsWith('/>')&&!['input','br','img'].includes(tag))stack.push(el);}
 else stack.at(-1)._text+=value.trim();
}
document={activeElement:null,createElement:t=>new Element(t),getElementById:id=>body.querySelector('#'+id),addEventListener(){}};
let microtasks=[],frames=[],replies=[],notices=[],saved=[];
const context=vm.createContext({document,Element,console,queueMicrotask:fn=>microtasks.push(fn),setTimeout,clearTimeout,AbortController,requestAnimationFrame:fn=>{frames.push(fn);return frames.length},cancelAnimationFrame(){},replies,notices,saved,
 window:{addEventListener(){}},recordSave:()=>saved.push(JSON.stringify(run('wbState')))});
const run=s=>vm.runInContext(s,context),chunk=(a,b)=>{const start=html.indexOf(a);assert(start>=0,a);const end=html.indexOf(b,start);assert(end>start,b);return html.slice(start,end);};
run(chunk('    function uiFadeOutMs(', '    function triggerTopBarInertiaEntry()'));
run(`const chatRealInput=document.getElementById('chatRealInput'),compF01Dock=document.getElementById('comp-F01-dock'),compF01=document.getElementById('comp-F01'),compE01=new Element('div');
 let activeSpaceId='main',currentKey='s1',imeFocusDismissed=false,spaceOverviewState='idle',spaceViewRestoreFrame=0;
 const topDeckMotion={orbit:null},compAA01={getBoundingClientRect:()=>document.getElementById('comp-AA01')?.getBoundingClientRect?.()||{bottom:0}};
 const SPACE_IDS={MAIN:'main',TEAM:'team',OFFICE:'office'},SPACE_META={main:{placeholder:'描述你想要构建的内容，/ 调用指令，@ 文件或对话'},team:{placeholder:'发送到团队聊天室…'}};
 const SPACE_OVERVIEW_STATES={IDLE:'idle'},spaceViewState=new Map(),c03ScrollViewport=new Element('div');
 const getActiveConversationKey=()=>currentKey,getActiveSession=()=>SESSION_DATA.find(s=>s.id===currentKey)||SESSION_DATA[0];
 const A04_EMPTY_SESSION=Object.freeze({sessionId:'SESSION-EMPTY'});const A04_FOLDERS=[{id:'w1',name:'设计夹'},{id:'w2',name:'开发夹'}],SESSION_DATA=[{id:'s1',folderId:'w1',title:'输入布局'},{id:'s2',folderId:'w1',title:'键盘适配'},{id:'s3',folderId:'w2',title:'输入布局'}];
 const A04_PROJECTS=[{id:'p1',name:'设计库',categories:[{id:'c1',presentation:{label:'参考资料'},items:['f1','f2']}] }],a04DemoFiles={f1:{title:'输入说明.txt',type:'TXT',demo:false},f2:{title:'颜色规范',type:'DOC',demo:true}};
 let wbState={messages:{},drafts:{},profiles:{p:{profileId:'p',providerType:'deepseek',enabled:true,credentialRef:'mock-ref'}},usage:{}},wbServices={},wbDraftTimer=0;
 const wbResponseJobs=new Map(),wbPlain=x=>JSON.parse(JSON.stringify(x)),wbContext=()=>({workspaceId:getActiveSession().folderId,conversationKey:currentKey,spaceId:activeSpaceId});
 const wbConfig=()=>({providerProfileId:'p',modelId:'test-model',workMode:'chat'});let nextId=0;const wbId=p=>p+'-'+(++nextId);
 const wbNotify=x=>notices.push(x),wbSave=()=>{recordSave();return true},appendC03Message=()=>{},wbSaveTeamMessage=()=>{throw Error('unexpected team send')};
 const wbReceiveUsage=x=>{wbState.usage[x.requestId]={...wbState.usage[x.requestId],...x}},receiveWorkbenchMessage=x=>replies.push(x);
 const triggerHaptic=()=>{},invalidateSpaceGeometry=()=>{},scheduleSessionGeometryRefresh=()=>{},syncE01VisualViewportFrame=()=>{},resetIMEReadingGesture=()=>{},isDSHEditable=()=>false,updateIMEReportUI=()=>{};
 const ensureSpaceConversationData=()=>{},renderC03Transcript=()=>{},syncC03ScrollThumb=()=>{},finishTaskSourceNavigation=()=>{};
 const wbRefreshDirectory=()=>{},wbWorkspace=()=>getActiveSession().folderId,f01WorkspaceState={currentPath:''},setF01WorkspaceCreateMode=()=>{};
 const chooseLocalAttachments=()=>{},chooseProjectAttachment=()=>{};
`);
run(chunk('    function botOrbitNavigationBottom()', '    function projectBotOrbitContent('));
run(chunk('    function wbRememberDraft()', '    const wbAttachmentBytes ='));
run(chunk('    function wbEl(', '    function wbButton('));
run(chunk('    function saveActiveSpaceViewState()', '    function applyActiveSpaceToFullView('));
run(chunk("    const btnSend = document.getElementById('btnSend');", '    /* ---------------------------------------------------------\n       F01 Workspace micro-manager'));
run(chunk('    function sendWorkbenchMessage()', '    function renderAgentConfig()'));
run(chunk('    function stopWorkbenchResponse(', '    const wbConfirmedTeamIds'));
run(`function renderAttachmentDraft(){renderF01SendState()} function dismissTest(){dismissF01()} `);
run(chunk('    function onSendClick(e)', '    btnSend.addEventListener'));
run(chunk("      chatRealInput.addEventListener('input',", "      window.addEventListener('pagehide'"));
const input=document.getElementById('chatRealInput'),send=document.getElementById('btnSend'),suggest=document.getElementById('f01Suggest'),list=document.getElementById('f01SuggestList');
const flush=()=>{for(let i=0;(frames.length||microtasks.length)&&i<20;i++){const tasks=microtasks;microtasks=[];tasks.forEach(fn=>fn());const work=frames;frames=[];work.forEach(fn=>fn());}};
const fireInput=(...args)=>{const result=input.fire(...args);flush();return result;};
const type=text=>{input.value=text;input.setSelectionRange(text.length,text.length);fireInput('input');flush();};
let checks=0,completed=false;const pass=name=>{checks++;console.log('PASS',name)};
process.on('beforeExit',()=>{if(!completed){console.error('FAIL: C02 run did not finish');process.exitCode=1;}});
(async()=>{
 run('renderF01ComposerHint();renderF01SendState()');assert(send.disabled);input.focus();flush();type(' ');assert(send.disabled);type('目标');assert(send.classList.contains('is-ready'));assert(!send.disabled);type('');assert(send.disabled);pass('空白灰色禁发，实际文字启用，仅颜色状态');
 type('/');assert.equal(list.children.length,7);assert.equal(run('F01_COMMANDS.map(x=>x.name).join(",")'),'compact,goal,plan,permission,feedback,export,model');assert(suggest.classList.contains('is-open'));assert(!suggest.inert);pass('七个核对过的官方 Web 指令进入同一候选窗口');
 type('/mo');assert.equal(run('f01SuggestionState.items[0].label'),'model');assert(list.textContent.includes('/model'));type('/md');assert.equal(list.children.length,1);type('/切换');assert(list.textContent.includes('/permission'));pass('字符前缀优先、子序列与中文说明过滤');
 type('/zzzz');assert.equal(run('f01SuggestionState.items.length'),0);assert(list.textContent.includes('没有匹配项'));type('/');fireInput('keydown',{key:'ArrowDown'});assert.equal(run('f01SuggestionState.selected'),1);fireInput('keydown',{key:'Enter'});assert.equal(input.value,'/goal ');assert(suggest.inert);pass('无结果、方向键与回车填入；填入后窗口收回');
 type('请参考@');assert.equal(run('f01SuggestionState.items.length'),7);type('mail@domain');assert(suggest.inert);
 type('@');assert.equal(run('f01SuggestionState.items.length'),7);assert.equal(run('new Set(f01SuggestionState.items.map(x=>x.type)).size'),3);type('@输入');assert.equal(run('f01SuggestionState.items.length'),3);pass('@ 从实际文件索引、工作夹与其会话检索，中文紧接可触发，邮箱不误触，同名身份独立');
 run('selectF01Suggestion("project:p1:f1")');assert.equal(input.value,'@"输入说明.txt" ');assert.equal(run('f01Mentions[0].fileId'),'f1');assert.equal(run('spaceViewState.get("s1").mentions[0].key'),'project:p1:f1');pass('选项写入带稳定身份的草稿引用，不读取或复制文件字节');
 type('@输入布局');run('selectF01Suggestion("session:s1")');const firstToken=input.value;
 input.value+='@输入布局';input.setSelectionRange(input.value.length,input.value.length);fireInput('input');run('selectF01Suggestion("session:s3")');
 assert.equal(run('f01Mentions.length'),2);input.setSelectionRange(0,firstToken.length);fireInput('beforeinput',{inputType:'deleteContentBackward'});input.value=input.value.slice(firstToken.length);input.setSelectionRange(0,0);fireInput('input');
 assert.equal(run('f01Mentions.length'),1);assert.equal(run('f01Mentions[0].sessionId'),'s3');assert.equal(run('f01Mentions[0].start'),0);pass('两条同名引用按输入编辑范围分别归属，删除第一条保留第二条身份');
 type('@输入说明');run('delete a04DemoFiles.f1;selectF01Suggestion("project:p1:f1")');assert.equal(input.value,'@输入说明');assert(!list.textContent.includes('输入说明.txt'));pass('检索后被删除的文件不能从旧候选插入');
 type('/mo');fireInput('compositionstart');assert(suggest.inert);const composing=fireInput('keydown',{key:'Enter',isComposing:true});assert(!composing.prevented);fireInput('compositionend');assert(!suggest.inert);fireInput('keydown',{key:'Escape'});assert(suggest.inert);pass('IME 合成期间不抢回车，结束后恢复联想，Escape 收回');
 type('/');input.blur();flush();assert(suggest.inert);input.focus();flush();assert(!suggest.inert);run('dismissF01()');assert(suggest.inert);pass('失焦／外部收纳关闭联想，重新聚焦恢复当前字符匹配');
 input.focus();flush();type('');document.getElementById('btnSchedule').fire('click');assert(document.getElementById('f01HintLead').classList.contains('is-fading'));assert.equal(document.getElementById('f01HintTail').textContent,'，/ 调用指令，@ 文件或对话');await new Promise(r=>setTimeout(r,170));assert.equal(document.getElementById('f01HintLead').textContent,'描述执行目标与时间');assert.equal(run('spaceViewState.get("s1").composerIntent'),'schedule');pass('闹钟在附件左侧，前半句渐消替换，后半句原文固定');
 document.getElementById('btnAttach').fire('click');assert.equal(run('f01ActivePoolIndex'),0);assert(document.getElementById('f01FunctionPanel').classList.contains('is-opening'));assert(!document.getElementById('f01PoolWorkspace').inert);flush();document.getElementById('btnAgentConfig').fire('click');assert.equal(run('f01ActivePoolIndex'),1);assert(document.getElementById('f01PoolWorkspace').inert);assert.equal(document.getElementById('f01PoolWorkspace').style['--f01-page-x'],'-26px');assert(!document.getElementById('f01PoolModelConfig').inert);assert.equal(document.getElementById('btnAgentConfig').getAttribute('aria-pressed'),'true');assert(document.getElementById('f01ResourceActions').inert);pass('资料直接目录/配置切换仅一页活跃；原页退出方向、焦点禁用及统一菜单owner保持');
 for(let i=0;i<30;i++)run('setF01FunctionMode('+i%3+')');assert.equal(run('f01FunctionPools.filter(x=>!x.inert).length'),1);run('setF01FunctionMode(null)');assert.equal(run('f01FunctionPools.filter(x=>!x.inert).length'),0);pass('连续反向切菜单无第二份活跃页，收纳后全部禁入');
 run('currentKey="s2";restoreActiveSpaceViewState()');assert.equal(run('f01ComposerIntent'),'chat');assert(send.disabled);run('currentKey="s1";restoreActiveSpaceViewState()');assert.equal(run('f01ComposerIntent'),'schedule');assert.equal(document.getElementById('f01HintLead').textContent,'描述执行目标与时间');pass('切会话恢复各自草稿、用途、引用和发送状态');
 type('每天检查构建');run('sendWorkbenchMessage()');assert.equal(run('wbState.messages.s1.at(-1).status'),'schedule-draft');assert.equal(run('wbResponseJobs.size'),0);assert(notices.at(-1).includes('草稿'));pass('定时入口保存带用途的消息草稿，不伪造后台任务');
 run('f01ComposerIntent="chat"');input.focus();flush();type('/model');run('sendWorkbenchMessage()');assert.equal(run('wbState.messages.s1.at(-1).commandPreview'),true);assert.equal(run('wbResponseJobs.size'),0);pass('快捷指令展示暂不实际执行，也不误发到计费模型');
 run('let pending=[];wbServices={execute:(request,options)=>new Promise((resolve,reject)=>pending.push({request,options,resolve,reject})),cancelExecution:async request=>({cancelled:true})}');
 input.focus();flush();type('第一次请求');run('onSendClick()');assert(send.classList.contains('is-responding'));assert.equal(send.getAttribute('aria-label'),'停止响应');assert(!send.disabled);assert.equal(run('wbResponseJobs.size'),1);pass('实际请求开始后按钮变停止并进入呼吸状态');
 run('currentKey="s2";restoreActiveSpaceViewState()');assert(!send.classList.contains('is-responding'));input.focus();flush();type('另一个会话');run('onSendClick()');assert.equal(run('wbResponseJobs.size'),2);run('currentKey="s1";restoreActiveSpaceViewState()');assert(send.classList.contains('is-responding'));pass('并发会话各自显示运行状态，换回原会话可停止原请求');
 run('onSendClick()');assert.equal(run('pending[0].options.signal.aborted'),true);assert.equal(run('wbState.messages.s1.at(-1).status'),'cancelled');assert(!send.classList.contains('is-responding'));assert.equal(run('wbResponseJobs.size'),1);await Promise.resolve();pass('点击停止取消原 signal 和作业，其他会话请求不受影响');
 input.focus();flush();type('第二次请求');run('onSendClick()');assert(send.classList.contains('is-responding'));run('pending[0].resolve({text:"迟到答案",usage:{requestId:pending[0].request.requestId}})');await Promise.resolve();await Promise.resolve();assert.equal(replies.length,0);assert(send.classList.contains('is-responding'));assert.equal(run('wbResponseJobs.size'),2);pass('忽略 AbortSignal 的旧适配器迟到返回，仍不能追加答案或清掉新作业');
 run('pending[2].resolve({text:"新答案",usage:{...wbResponseJobs.get("s1").usageIdentity,status:"completed",inputTokens:4,outputTokens:2}})');await Promise.resolve();await Promise.resolve();assert.equal(replies.length,1);assert.equal(replies[0].text,'新答案');assert(!send.classList.contains('is-responding'));assert(send.disabled);pass('完成请求追加原会话答案并自动停止呼吸，空草稿回灰');
 run('currentKey="s2";restoreActiveSpaceViewState();pending[1].reject(Error("网络失败"))');await Promise.resolve();await Promise.resolve();assert.equal(run('wbResponseJobs.size'),0);assert(!send.classList.contains('is-responding'));assert.equal(run('wbState.messages.s2.at(-1).status'),'failed');pass('失败结算恢复按钮，不遗留呼吸和请求锁');
 assert(html.includes('scale(1.045)'));assert(!html.includes("name: 'plan:policy'"));
 const quick=markup.slice(markup.indexOf('<div id="f01QuickMenu"'),markup.indexOf('<button type="button" class="composer-tool"'));assert(!/<span>/.test(quick));assert(quick.indexOf('id="btnSchedule"')<quick.indexOf('id="btnAttach"'));assert(html.includes('box-shadow: none;'));pass('轻微缩放与纯符号顺序保留；不据源码声称真实渲染');
 assert.equal(suggest.closest('#comp-F01'),document.getElementById('comp-F01'));
 let combinations=0;
 for(const available of [90,155,180,240,300,360,500])for(const attachmentHeight of [0,31])for(const textHeight of [22,44,88,880])for(const suggestionCount of [0,1,7,70])for(const open of [false,true]){
  combinations++;
  const g=run(`f01ComposerGeometry(${JSON.stringify({available,attachmentHeight,textHeight,suggestionCount,open})})`);
  assert(g.height<=available&&g.height>0);assert(g.textHeight>=22&&g.textHeight<=88);assert(g.rows>=0&&g.rows<=4);
  if(!open)assert.equal(g.menuHeight,0);
  if(open&&suggestionCount>=4&&available>=67+attachmentHeight+88+162)assert.equal(g.rows,4);
 }
 pass(`${combinations}种高度／文字／附件／候选预算组合不超顶界，文字至多四行、候选至多四条；候选归同一外框`);
 const card=new Element('div'),header=new Element('div'),dock=document.getElementById('comp-F01-dock'),probe=document.getElementById('f01InputMeasure');card.id='comp-C02';header.id='comp-AA01';body.append(card,header);
 card.offsetHeight=600;card.getBoundingClientRect=()=>({top:0,height:600});header.getBoundingClientRect=()=>({bottom:120});dock.getBoundingClientRect=()=>({bottom:480});probe.clientWidth=300;probe.scrollHeight=44;
 type('');input.blur();run('renderF01ComposerHint()');flush();const emptyHeight=dock.style['--f01-composer-height'];input.focus();flush();run('renderF01FocusState();syncF01ComposerLayout()');assert.equal(dock.style['--f01-composer-height'],emptyHeight);assert.equal(emptyHeight,'111px');
 probe.scrollHeight=88;type('第一行\n第二行\n第三行\n/');const unchanged=input.value,caret=input.selectionStart;assert.equal(dock.style['--f01-composer-height'],'317px');assert.equal(dock.style['--f01-chat-height'],'88px');
 dock.getBoundingClientRect=()=>({bottom:384});run('syncF01ComposerLayout()');assert(Number.parseFloat(dock.style['--f01-composer-height'])<=240);assert.equal(input.value,unchanged);assert.equal(input.selectionStart,caret);assert.equal(document.activeElement,input);
 pass('空文本聚焦不增高；长草稿加检索及缩窗只改变几何，原文字／光标／焦点保留');
 dock.getBoundingClientRect=()=>({bottom:480});run('syncF01ComposerLayout()');const normalHeight=dock.style['--f01-composer-height'];card.getBoundingClientRect=()=>({top:0,height:450});header.getBoundingClientRect=()=>({bottom:90});dock.getBoundingClientRect=()=>({bottom:360});run('syncF01ComposerLayout()');assert.equal(dock.style['--f01-composer-height'],normalHeight);
 run('closeF01Suggestions()');flush();assert.equal(dock.style['--f01-suggest-canvas-height'],'162px');assert.equal(dock.style['--f01-composer-height'],'155px');assert(suggest.inert);assert.equal(input.value,unchanged);
 pass('C02缩放先换回局部高度，收纳保留被顶边裁切的旧画布并立即失活，原草稿不改');
 probe.scrollHeight=22;type('/');list.clientHeight=64;for(let i=0;i<6;i++)fireInput('keydown',{key:'ArrowDown'});assert.equal(run('f01SuggestionState.selected'),6);assert.equal(list.scrollTop,160);
 pass('紧凑行的方向键选择按实际行边界滚动，超出可见窗的第七项正确露出');
 run('const perfOriginalSync=syncF01ComposerLayout;let perfLayoutCalls=0;syncF01ComposerLayout=()=>{perfLayoutCalls++;perfOriginalSync();};requestF01ComposerLayout();requestF01ComposerLayout();requestF01ComposerLayout();');
 assert.equal(run('perfLayoutCalls'),0);flush();assert.equal(run('perfLayoutCalls'),1);
 run('requestF01ComposerLayout();syncF01ComposerLayout();requestF01ComposerLayout();');flush();assert.equal(run('perfLayoutCalls'),3);
 run('syncF01ComposerLayout=perfOriginalSync');pass('同一输入任务合并测量，IME同步测量取消旧票据，迟到微任务不会清掉新作业');
 fs.writeFileSync(path.join(root,'docs','c02-checks.json'),JSON.stringify({version:manifest.version,checks,passed:true,coverage:'shipped_owners_mock_dom_and_deferred_adapters',real_browser_layout:false,android_device:false},null,2)+'\n');completed=true;console.log(`C02 ${checks} checks passed`);
})().catch(error=>{console.error(error);process.exitCode=1;});
