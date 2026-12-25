// Execute the shipped A04 owners and registered events against a small DOM.
// HTTP creation uses the actual bridge in a temporary directory. No layout/Android claims.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const os=require('node:os'),net=require('node:net'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const html=fs.readFileSync(path.join(root,manifest.frontend),'utf8');
let document; const animations=[]; let holdAnimations=false;
class Element {
  constructor(tag){this.tagName=tag.toLowerCase();this.children=[];this.dataset={};this.attrs={};this.events={};this.className='';this._text='';this.scrollTop=0;this.clientHeight=800;this.value='';this.hidden=false;this.inert=false;this.disabled=false;this.style={setProperty(k,v){this[k]=v},getPropertyValue(k){return this[k]||''}};
    this.classList={contains:x=>this.className.split(' ').includes(x),toggle:(x,on)=>{on??=!this.classList.contains(x);this.className=this.className.split(' ').filter(t=>t&&t!==x).concat(on?[x]:[]).join(' ');},add:(...xs)=>xs.forEach(x=>this.classList.toggle(x,true)),remove:(...xs)=>xs.forEach(x=>this.classList.toggle(x,false))};}
  set textContent(v){this._text=String(v);this.replaceChildren();}get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
  append(...nodes){for(const node of nodes){node.remove();node.parentElement=this;this.children.push(node);}}
  insertBefore(node,before){if(node===before)return;node.remove();const i=before?this.children.indexOf(before):this.children.length;assert(i>=0);node.parentElement=this;this.children.splice(i,0,node);}
  replaceChildren(...nodes){for(const node of this.children)node.parentElement=null;this.children=[];this.append(...nodes);}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(node=>node!==this);this.parentElement=null;}
  get firstElementChild(){return this.children[0]||null;}get nextElementSibling(){return this.parentElement?.children[this.parentElement.children.indexOf(this)+1]||null;}
  setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}
  contains(node){return this===node||this.children.some(child=>child.contains(node));}
  matches(selectors){return selectors.split(',').some(selector=>{selector=selector.trim();if(selector.startsWith('#'))return this.id===selector.slice(1);if(selector.startsWith('.'))return this.classList.contains(selector.slice(1));if(selector.startsWith('[')){const [,key,value]=selector.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/)||[];const actual=key?.startsWith('data-')?this.dataset[key.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]:this.attrs[key];return value===undefined?actual!=null:actual===value;}return this.tagName===selector;});}
  closest(selector){return this.matches(selector)?this:this.parentElement?.closest(selector)||null;}
  querySelectorAll(selector){return this.children.flatMap(node=>[...(node.matches(selector)?[node]:[]),...node.querySelectorAll(selector)]);}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  get offsetHeight(){return this.classList.contains('a04-session-item')?38:this.classList.contains('a04-folder')?this.classList.contains('is-expanded')?240:44:20;}
  getBoundingClientRect(){const i=this.parentElement?.children.indexOf(this)||0;return {top:i*44,height:this.offsetHeight,width:320,left:0,right:320,bottom:i*44+this.offsetHeight};}
  animate(keyframes,options){let done,reject;const finished=new Promise((a,b)=>{done=a;reject=b});const motion={keyframes,options,finished,cancel(){reject(Error('cancelled'));},finish:done,node:this};animations.push(motion);if(!holdAnimations)done();return motion;}
  select(){this.selectionStart=0;this.selectionEnd=this.value.length;}
  addEventListener(name,fn){(this.events[name]||=[]).push(fn);}
  focus(){if(!this.inert)document.activeElement=this;}blur(){if(document.activeElement===this)document.activeElement=null;}
  fire(name,fields={}){let stopped=false;const event={target:this,preventDefault(){},stopPropagation(){stopped=true},...fields};for(let node=this;node;node=node.parentElement){for(const fn of node.events[name]||[])fn(event);if(stopped||name==='scroll')break;}}
}
const body=new Element('body');
document={createElement:tag=>new Element(tag),getElementById:id=>body.querySelector('#'+id),querySelector:s=>body.querySelector(s),querySelectorAll:s=>body.querySelectorAll(s),activeElement:null};
const el=(id,tag,parent)=>{const node=new Element(tag);node.id=id;parent.append(node);return node;};
const card=el('comp-A04','div',body),heading=el('heading','div',card),newSession=el('a04NewSession','button',heading);
el('a04SessionCount','small',heading);const panel=el('a04FolderPanel','div',card);el('a04LibraryPanel','div',card);
const toolbar=el('a04FolderToolbar','div',panel);toolbar.className='a04-folder-toolbar';
const newFolder=el('a04NewWorkspace','button',toolbar),searchToggle=el('a04SearchToggle','button',toolbar),search=el('a04SessionSearch','input',toolbar),searchClose=el('a04SearchClose','button',toolbar);
const scroll=el('a04FolderScroll','div',panel),list=el('a04FolderList','div',scroll);
const stored=new Map(),notices=[],opened=[],frames=[];let serial=0,prompts=0,promptValue='手动工作文件夹';
const context=vm.createContext({document,console,Intl,Date,URL,Promise,Map,Set,ResizeObserver:class{observe(){}},requestAnimationFrame:f=>frames.push(f),setTimeout,clearTimeout,
  localStorage:{getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,String(v)),removeItem:k=>stored.delete(k)},
  window:{matchMedia:()=>({matches:false}),prompt:()=>{prompts++;return promptValue},confirm:()=>true},notify:msg=>notices.push(msg),newId:p=>`${p}-${++serial}`,recordOpen:id=>opened.push(id)});
const run=code=>vm.runInContext(code,context);
document.documentElement=body;
run(html.match(/<script id="dsh-motion-policy">([\s\S]*?)<\/script>/)[1]);
const chunk=(start,end)=>{const a=html.indexOf(start),b=html.indexOf(end,a);assert(a>=0&&b>a,`Missing source range ${start}`);return html.slice(a,b)};
run(`let locked=false,activeSessionId='SESSION-01',focusedSessionId='SESSION-01',currentPoolSlot=-1,currentStep=3,activeSpaceId='main',spaceOverviewState='idle';
const POOL_SLOTS={LEFT:-1,CENTER:0},SPACE_IDS={MAIN:'main'},SPACE_OVERVIEW_STATES={OPEN:'open',IDLE:'idle'};
const SESSION_DATA=Array.from({length:13},(_,i)=>({sessionId:'SESSION-'+String(i+1).padStart(2,'0'),folderId:i<11?'workspace':'folder-2',title:i===1?'光的笔记':i===11?'Light notebook':'会话 '+i,runState:'finished'}));
const isSpaceNavigationLocked=()=>locked,commitActiveSession=id=>{activeSessionId=id;recordOpen(id)},renderSpaceConversation=()=>renderA04Sessions(),shiftPoolTrack=slot=>currentPoolSlot=slot;
function resetSpaceOverview(){}function requestF01Focus(){}
const wbNotify=notify,wbId=newId;let wbServices={},wbStorageBlocked=false,wbState={messages:{},drafts:{}},wbBridgeImporting=false;
const spaceViewState=new Map(),c03MessagesBySession=new Map(),wbResponseJobs=new Map();let stopped=[];function wbReceiveUsage(){}function renderF01SendState(){}function triggerHaptic(){}function wbSave(){}function applySessionTitleToTopbar(){}
`+chunk("    const a04FolderList =",'    const a04ProjectCarousel =')+
chunk('    const A04_VISIBLE_SESSION_LIMIT','    function setA04View(')+
chunk('    function a04SetText(','    function normalizeSessionTitle(')+
chunk('    let wbBridgeToken =','    async function wbPost(')+
chunk("    const wbNewFolderButton =",'    async function wbExecuteMessage('));
run(chunk("    document.getElementById('a04NewSession').addEventListener('click'",'    /* 滚轮模型选择逻辑 */'));
const flush=()=>{let count=0;while(frames.length){frames.shift()();assert(++count<1000)}};
const folder=id=>run(`a04SessionUI.rows.get(${JSON.stringify(id)})`);
const size=()=>run('SESSION_DATA.length'),folders=()=>run('A04_FOLDERS.length');
const pass=name=>{checks.push(name);console.log('PASS',name)},checks=[];
let server,complete=false;
process.on('beforeExit',()=>{if(!complete){console.error('FAIL: A04 checks did not finish');process.exitCode=1;}});
async function freePort(){const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));return port;}
(async()=>{
  context.initialLastSession=run("SESSION_DATA.find(s=>s.sessionId==='SESSION-13')");
  await run("a04Delete(A04_FOLDERS.find(f=>f.id==='folder-2'),SESSION_DATA.find(s=>s.sessionId==='SESSION-13'))");
  const replacement=run("appendA04Session(A04_FOLDERS.find(f=>f.id==='folder-2'))");assert.notEqual(replacement,'SESSION-13');assert(Number(replacement.replace('SESSION-',''))>13);
  run(`SESSION_DATA.splice(SESSION_DATA.findIndex(s=>s.sessionId===${JSON.stringify(replacement)}),1);SESSION_DATA.push(initialLastSession);activeSessionId='SESSION-01';collapseA04Folders();wbSaveFolders();renderA04Sessions()`);flush();
  pass('首次先删最高编号会话再新建，也不会重用已删身份／旧消息键');
  const first=folder('workspace'),second=folder('folder-2');
  assert.equal(first.list.children.length,11);assert(first.card.inert);assert.equal(first.list.style['--a04-list-height'],'calc(10 * (var(--a04-row-height,38px) + 3px) + 7px)');assert(first.list.classList.contains('has-ten-rows'));
  assert.equal(second.list.children.length,2);assert.equal(second.list.style['--a04-list-height'],'calc(2 * (var(--a04-row-height,38px) + 3px) + 7px)');assert(!second.list.classList.contains('has-ten-rows'));
  assert(!html.includes('data-folder-add'));assert(!html.includes('data-folder-more'));assert(!html.includes('a04-folder-arrow'));
  pass('全部会话进入列表，十条窗口预算，短列表自然高度，无更多折叠／箭头／重复加号');
  first.toggle.fire('click');assert.equal(first.toggle.getAttribute('aria-expanded'),'true');assert(!first.card.inert);first.list.scrollTop=123;
  run("SESSION_DATA[0].runState='running';renderA04Sessions()");assert.equal(folder('workspace'),first);assert.equal(first.list.scrollTop,123);assert.equal(first.rows.get('SESSION-01').light.className,'a04-status-light is-running');
  pass('头部点击展开，状态刷新复用节点并保留内部浏览位置');
  for(let i=0;i<20;i++)first.toggle.fire('click');assert(!first.card.inert);assert.equal(folder('workspace'),first);assert.equal(first.list.scrollTop,123);
  first.tail.focus();first.tail.fire('click');assert(first.card.inert);assert.equal(first.card.getAttribute('aria-hidden'),'true');assert.equal(document.activeElement,first.toggle);
  pass('20次连续反向保持唯一展开状态；尾部收回立即撤销点击／焦点');
  first.toggle.fire('click');second.toggle.fire('click');first.list.fire('click');assert(first.card.inert);assert(!second.card.inert);list.fire('click');assert(second.card.inert);
  first.toggle.fire('click');card.classList.add('a04-library-mode');card.fire('click');assert(!first.card.inert);card.classList.remove('a04-library-mode');card.fire('click');assert(first.card.inert);
  pass('文件夹内部空白只收对应项，外部空白收全部，项目库点击不串入收纳');
  first.toggle.fire('click');first.menuButton.fire('click');assert(!first.rail.inert);assert(!first.card.inert);
  assert(first.rows.get('SESSION-01').action.inert);const oldPinned=run('A04_FOLDERS[0].pinned');first.operations.pin.fire('click');
  assert.equal(run('A04_FOLDERS[0].pinned'),oldPinned);assert.equal(run('a04SessionUI.operation.mode'),'pin');
  assert([...first.rows.values()].every(row=>!row.action.inert&&row.action.dataset.mode==='pin'));assert([...second.rows.values()].every(row=>row.action.inert));
  assert(first.head.contains(first.rail));assert.equal(first.rail.children.length,3);assert.equal(first.rows.get('SESSION-01').node.querySelectorAll('.a04-operation').length,1);
  first.operations.pin.fire('click');assert(run('A04_FOLDERS[0].pinned'));assert.equal(folder('workspace'),first);assert(!first.card.inert);
  first.menuButton.fire('click');assert(first.rail.inert);assert([...first.rows.values()].every(row=>row.action.inert));
  pass('头内三个图标、行内单按钮；首次仅选当前夹模式，第二次置顶文件夹，标识可退出');
  first.menuButton.fire('click');first.operations.rename.fire('click');const countBeforeMode=size(),nameBeforeMode=run('A04_FOLDERS[0].name');
  assert.equal(run('A04_FOLDERS[0].name'),nameBeforeMode);assert.equal(size(),countBeforeMode);assert.equal(first.rows.get('SESSION-01').action.dataset.mode,'rename');
  first.rows.get('SESSION-01').action.fire('click');const rowInput=first.rows.get('SESSION-01').input;assert.equal(document.activeElement,rowInput);assert(!rowInput.inert);
  rowInput.value='中文改名';rowInput.fire('keydown',{key:'Enter',isComposing:true});assert.notEqual(run('SESSION_DATA[0].title'),'中文改名');
  rowInput.fire('keydown',{key:'Enter'});await Promise.resolve();assert.equal(run('SESSION_DATA[0].title'),'中文改名');assert.equal(first.rows.get('SESSION-01').title.textContent,'中文改名');
  first.operations.rename.fire('click');assert.equal(document.activeElement,first.input);first.input.value='未提交';first.input.fire('keydown',{key:'Escape'});assert.equal(run('A04_FOLDERS[0].name'),nameBeforeMode);assert(first.input.inert);assert.equal(document.activeElement,first.menuButton);
  pass('改名在原位置输入，组合Enter不提交，正常Enter保存；Escape取消草稿且释放焦点');
  first.menuButton.fire('click');first.operations.delete.fire('click');assert.equal(size(),countBeforeMode);second.menuButton.fire('click');assert(first.rail.inert);assert(!second.rail.inert);assert([...first.rows.values()].every(row=>row.action.inert));
  second.operations.pin.fire('click');second.rows.get('SESSION-13').action.fire('click');assert.equal(second.list.firstElementChild.dataset.sessionId,'SESSION-13');assert(run("SESSION_DATA.find(s=>s.sessionId==='SESSION-13').pinned"));
  second.rows.get('SESSION-13').action.fire('click');assert.equal(second.list.firstElementChild.dataset.sessionId,'SESSION-12');
  assert(animations.some(a=>a.keyframes.some(f=>f.transform?.startsWith('translateY('))));second.menuButton.fire('click');
  assert.equal(list.querySelectorAll('.a04-folder-count').length,0);assert.equal(list.querySelectorAll('.a04-session-meta').length,0);
  pass('切别夹撤销前夹模式，会话置顶稳定换位／取消回序并请求位移动画；无数字标号');
  first.menuButton.fire('click');first.operations.delete.fire('click');list.fire('click');
  assert.equal(run('a04SessionUI.operation'),null);assert(first.rail.inert&&first.card.inert);assert([...first.rows.values()].every(row=>row.action.inert));
  first.menuButton.fire('click');first.operations.rename.fire('click');first.operations.rename.fire('click');first.input.value='空白取消草稿';card.fire('click');
  assert.equal(run('a04SessionUI.operation'),null);assert(first.input.inert);assert.equal(document.activeElement,first.menuButton);assert.notEqual(run("A04_FOLDERS.find(f=>f.id==='workspace').name"),'空白取消草稿');
  run('const a04ShelfContexts=[];function cancelA04ShelfInteractions(){}function closeA04OverviewImmediately(){}function setA04Organizing(){}function syncA04ShelfRails(){}');
  run(chunk('    function setA04View(view) {',"    document.querySelector('.a04-section-tabs')"));
  first.menuButton.fire('click');first.operations.pin.fire('click');run("setA04View('library')");assert.equal(run('a04SessionUI.operation'),null);assert(first.rail.inert);run("setA04View('folders')");flush();
  pass('空白／收回会撤销操作与未提交名称并释放焦点；转项目库不保留旧夹操作');
  searchToggle.fire('click');assert(toolbar.classList.contains('is-searching'));assert.equal(document.activeElement,search);assert(newFolder.inert);assert(!search.inert);
  search.value='光';search.fire('input');assert.equal(first.list.children.length,1);assert.equal(first.list.children[0].dataset.sessionId,'SESSION-02');assert(second.node.hidden);assert.equal(size(),13);
  first.toggle.fire('click');run('renderA04Sessions()');assert(first.card.inert);
  pass('搜索从按钮展开并聚焦，中文标题筛选自动展开；结果可再次收回且不改数据');
  search.value='LIGHT';search.fire('input');assert(first.node.hidden);assert(!second.node.hidden);assert.equal(second.list.children[0].dataset.sessionId,'SESSION-12');
  search.value='无此结果';search.fire('input');assert(!run('a04SessionUI.empty.hidden'));assert.equal(list.querySelectorAll('.a04-folder').filter(n=>!n.hidden).length,0);
  searchClose.fire('click');assert(!toolbar.classList.contains('is-searching'));assert(search.inert);assert(!newFolder.inert);assert.equal(first.list.children.length,11);assert.equal(document.activeElement,searchToggle);
  pass('英文大小写搜索、无匹配状态与关闭恢复完整会话均正确');
  searchToggle.fire('click');search.value='光';search.fire('input');search.fire('keydown',{key:'Enter',isComposing:true});assert.equal(document.activeElement,search);
  search.fire('keydown',{key:'Enter'});assert.equal(document.activeElement,null);assert.equal(run('a04SessionUI.query'),'光');search.fire('keydown',{key:'Escape'});assert.equal(run('a04SessionUI.query'),'');
  pass('输入法组合键不误提交，回车保留搜索结果，Escape关闭');
  list.scrollTop=20;list.fire('scroll');assert(scroll.classList.contains('has-scrolled'));list.scrollTop=0;list.fire('scroll');assert(!scroll.classList.contains('has-scrolled'));
  scroll.clientHeight=420;run('syncA04SessionViewport()');assert.equal(scroll.style['--a04-session-room'],'342px');assert.equal(scroll.style['--a04-row-height'],'30px');assert(10*parseFloat(scroll.style['--a04-row-height'])+37<=342);
  scroll.clientHeight=80;run('syncA04SessionViewport()');assert.equal(scroll.style['--a04-session-room'],'48px');assert.equal(scroll.style['--a04-row-height'],'28px');scroll.clientHeight=800;run('syncA04SessionViewport()');assert.equal(scroll.style['--a04-session-room'],'417px');assert.equal(scroll.style['--a04-row-height'],'38px');
  pass('列表滚动增强固定上缘柔影；容器变小时钳制内窗，最大十条预算保持');
  run('collapseA04Folders()');first.toggle.fire('click');second.toggle.fire('click');let before=size();newSession.fire('click');assert.equal(size(),before+1);assert.equal(run('SESSION_DATA[0].folderId'),'folder-2');assert.equal(run('activeSessionId'),run('SESSION_DATA[0].sessionId'));
  second.toggle.fire('click');before=size();run('createA04Session()');assert.equal(size(),before+1);assert.equal(run('SESSION_DATA[0].folderId'),'workspace');
  pass('新建优先最近展开项，最近项收回后落入其他展开项，随后进入该会话');
  before=size();run("createA04Session('不存在');locked=true;createA04Session();locked=false");assert.equal(size(),before);
  run('collapseA04Folders()');const folderCount=folders();await run('createA04Session()');assert.equal(folders(),folderCount);assert.equal(size(),before);assert(notices.at(-1).includes('Termux'));
  pass('无效目标／导航锁不乱建；离线不伪造真实文件夹或孤立会话');

  const port=await freePort(),origin=`http://127.0.0.1:${port}`,temp=fs.mkdtempSync(path.join(os.tmpdir(),'dsh-a04-http-'));
  server=spawn(process.env.DSH_TEST_PYTHON||'python3',[path.join(root,manifest.service),'--port',String(port),'--state-dir',temp,'--manifest',path.join(root,'manifest.json')]);
  let log='';await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('bridge startup timeout '+log)),6000);server.stdout.on('data',bytes=>{log+=bytes;if(log.includes('本机服务已启动')){clearTimeout(timer);resolve()}});server.stderr.on('data',bytes=>log+=bytes);server.on('exit',code=>{clearTimeout(timer);reject(Error('bridge exited '+code))})});
  const bootstrap=await(await fetch(origin+'/api/bootstrap')).json();let requests=[],hold=null,lose=false;
  let renameHold=null,renameCalls=0;const services={renameWorkspace:async input=>{renameCalls++;const response=await fetch(origin+'/api/workspaces/rename',{method:'POST',headers:{'Content-Type':'application/json','X-DSH-Token':bootstrap.token},body:JSON.stringify(input)});const item=await response.json();assert(response.ok,JSON.stringify(item));if(renameHold)await renameHold;return item;},createWorkspace:async input=>{requests.push({...input});const response=await fetch(origin+'/api/workspaces',{method:'POST',headers:{'Content-Type':'application/json','X-DSH-Token':bootstrap.token},body:JSON.stringify(input)});const item=await response.json();assert(response.ok,JSON.stringify(item));if(hold)await hold;if(lose){lose=false;throw Error('模拟确认丢失')}return item;}};
  context.services=services;run('wbServices=services;collapseA04Folders()');
  let release;hold=new Promise(resolve=>release=resolve);before=size();const previousFolders=folders(),previousPrompts=prompts;
  const job=run('createA04Session()');for(let i=0;i<30;i++)assert.equal(run('createA04Session()'),job);assert(newSession.disabled&&newFolder.disabled);
  assert.equal(run('wbWorkspaceRequest.createSession'),true);release();hold=null;const made=await job;flush();
  assert.equal(requests.length,1);assert.equal(folders(),previousFolders+1);assert.equal(size(),before+1);assert.equal(prompts,previousPrompts);assert.equal(run('SESSION_DATA[0].folderId'),made.id);
  assert.equal(run('SESSION_DATA[0].sessionId'),opened.at(-1));assert(!newSession.disabled&&!newFolder.disabled);assert(!stored.has('dsh.workspace-create-pending.v1'));
  assert(!stored.has('dsh.a04.workspaces.v1'));assert(run(`A04_FOLDERS.some(f=>f.id===${JSON.stringify(made.id)})`));assert(run(`SESSION_DATA.some(s=>s.folderId===${JSON.stringify(made.id)})`));
  pass('真实HTTP自动建目录与会话，无名称弹窗；30次重复调用共用一请求，归属只留当前页面');
  run('collapseA04Folders()');lose=true;before=size();const directoryCount=(await(await fetch(origin+'/api/bootstrap')).json()).workspaces.length;
  await run('createA04Session()');assert.equal(size(),before);const pending=run('({...wbWorkspaceRequest})');assert(pending.createSession);assert(!newSession.disabled);
  const retried=await run('createA04Session()');flush();assert.equal(size(),before+1);assert.equal(requests.at(-1).requestId,pending.requestId);assert.equal(requests.at(-2).requestId,pending.requestId);
  assert.equal((await(await fetch(origin+'/api/bootstrap')).json()).workspaces.length,directoryCount+1);assert.equal(run('SESSION_DATA[0].folderId'),retried.id);
  pass('真实服务确认丢失后按原请求重试，目录和会话均只创建一份');
  assert(!stored.has('dsh.workspace-create-pending.v1'));pass('待完成请求身份只留本页，不写入浏览器历史');
  before=size();newFolder.fire('click');await run('wbWorkspaceCreateJob');flush();assert.equal(size(),before);assert(run("A04_FOLDERS.some(f=>f.name==='手动工作文件夹'&&f.expanded)"));
  promptValue=null;const priorFolders=folders();newFolder.fire('click');assert.equal(folders(),priorFolders);assert.equal(run('wbWorkspaceCreateJob'),null);
  pass('手动新建只创建文件夹，取消名称弹窗不产生目录或会话');
  run("collapseA04Folders();wbServices={createWorkspace(){throw Error('同步连接失败')}}");before=size();await run('createA04Session()');
  assert.equal(size(),before);assert.equal(run('wbWorkspaceCreateJob'),null);assert(!newFolder.disabled&&!newSession.disabled);
  const synchronousPending=run('({...wbWorkspaceRequest})');run('wbServices=services');await run('createA04Session()');flush();
  assert.equal(requests.at(-1).requestId,synchronousPending.requestId);assert.equal(size(),before+1);
  pass('同步连接错误也能释放创建锁和按钮，随后仍按原请求重试');
  run("A04_FOLDERS.push({id:'name-collision-a',name:'新工作文件夹 2',expanded:false});A04_FOLDERS.push({id:'name-collision-b',name:'新工作文件夹 3',expanded:false})");
  const automatic=run('wbA04AutomaticFolderName()');assert(!run(`A04_FOLDERS.some(f=>f.name===${JSON.stringify(automatic)})`));
  run("A04_FOLDERS.splice(A04_FOLDERS.length-2,2)");
  pass('自动文件夹名称避让已有名称，不覆盖旧文件夹');
  const beforeLoad=run('JSON.stringify({folders:A04_FOLDERS,sessions:SESSION_DATA})');
  stored.set('dsh.a04.workspaces.v1',JSON.stringify({folders:[{id:'ws-old-record',name:'旧操作'}],sessions:[]}));
  run('wbLoadFolders();renderA04Sessions()');flush();assert.equal(run('JSON.stringify({folders:A04_FOLDERS,sessions:SESSION_DATA})'),beforeLoad);
  assert.equal(run("A04_FOLDERS.find(f=>f.id==='workspace').pinned"),true);assert.equal(run("SESSION_DATA.find(s=>s.sessionId==='SESSION-01').title"),'中文改名');
  pass('不读取旧浏览器索引，当前页改名与置顶仍保持');
  const realId=made.id,realView=folder(realId);
  realView.menuButton.fire('click');realView.operations.rename.fire('click');realView.operations.rename.fire('click');
  realView.input.value='真实目录改名';let releaseRename;renameHold=new Promise(r=>releaseRename=r);
  const renaming=run('a04CommitRename()');for(let i=0;i<10;i++)run('a04CommitRename()');
  folder('folder-2').menuButton.fire('click');folder('folder-2').operations.pin.fire('click');
  releaseRename();renameHold=null;await renaming;assert.equal(renameCalls,1);
  assert.equal(run(`A04_FOLDERS.find(f=>f.id===${JSON.stringify(realId)}).name`),'真实目录改名');
  assert.equal((await(await fetch(origin+'/api/bootstrap')).json()).workspaces.find(w=>w.workspaceId===realId).displayName,'真实目录改名');
  assert.equal(run('a04SessionUI.operation.folderId'),'folder-2');assert.equal(run('a04SessionUI.operation.mode'),'pin');
  pass('真实HTTP改文件夹名称，一次请求；等待期间换夹后迟到结果只更新原身份且不复活编辑');
  const realSessionId=run(`SESSION_DATA.find(s=>s.folderId===${JSON.stringify(realId)}).sessionId`);
  run(`a04CloseOperation();a04SessionUI.operation={folderId:${JSON.stringify(realId)},mode:'pin',edit:null};renderA04Sessions()`);
  realView.rows.get(realSessionId).action.fire('click');assert(run(`SESSION_DATA.find(s=>s.sessionId===${JSON.stringify(realSessionId)}).pinned`));
  run('wbLoadFolders();renderA04Sessions()');assert(run(`SESSION_DATA.find(s=>s.sessionId===${JSON.stringify(realSessionId)}).pinned`));
  pass('会话置顶排序保留在本页，重绘不丢状态且不写磁盘');
  const deleteId='SESSION-02',otherId='SESSION-03';
  run(`wbState.messages[${JSON.stringify(deleteId)}]=[{text:'目标消息'}];wbState.drafts[${JSON.stringify(deleteId)}]={draft:'目标草稿'};wbState.messages[${JSON.stringify(otherId)}]=[{text:'保留消息'}];spaceViewState.set(${JSON.stringify(deleteId)},{draft:'旧草稿'});c03MessagesBySession.set(${JSON.stringify(deleteId)},[{text:'旧消息'}]);activeSessionId=${JSON.stringify(deleteId)}`);
  const kept=run(`JSON.stringify(wbState.messages[${JSON.stringify(otherId)}])`);run(`wbResponseJobs.set(${JSON.stringify(deleteId)},{message:{workspaceId:'workspace'},usageIdentity:{},controller:{abort(){stopped.push(${JSON.stringify(deleteId)})}}});wbResponseJobs.set(${JSON.stringify(otherId)},{untouched:true})`);before=size();holdAnimations=true;
  const deletion=run(`a04Delete(A04_FOLDERS.find(f=>f.id==='workspace'),SESSION_DATA.find(s=>s.sessionId===${JSON.stringify(deleteId)}))`);
  assert.equal(size(),before);assert(folder('workspace').rows.get(deleteId).node.inert);assert(run("a04SessionUI.mutations.has('workspace')"));
  assert(animations.at(-1).keyframes.some(f=>f.height==='0px'));await run(`a04Delete(A04_FOLDERS.find(f=>f.id==='workspace'),SESSION_DATA.find(s=>s.sessionId===${JSON.stringify(deleteId)}))`);assert.equal(size(),before);
  folder('folder-2').menuButton.fire('click');folder('folder-2').operations.rename.fire('click');
  animations.at(-1).finish();await deletion;holdAnimations=false;
  assert.equal(size(),before-1);assert(!run(`SESSION_DATA.some(s=>s.sessionId===${JSON.stringify(deleteId)})`));assert.notEqual(run('activeSessionId'),deleteId);
  assert(!run(`wbState.messages[${JSON.stringify(deleteId)}]`));assert(!run(`wbState.drafts[${JSON.stringify(deleteId)}]`));assert(!run(`spaceViewState.has(${JSON.stringify(deleteId)})`));
  assert.equal(run(`JSON.stringify(wbState.messages[${JSON.stringify(otherId)}])`),kept);assert(run(`stopped.includes(${JSON.stringify(deleteId)})`));assert(!run(`wbResponseJobs.has(${JSON.stringify(deleteId)})`));assert(run(`wbResponseJobs.get(${JSON.stringify(otherId)}).untouched`));run(`wbResponseJobs.delete(${JSON.stringify(otherId)})`);
  assert.equal(run('a04SessionUI.operation.folderId'),'folder-2');assert.equal(run('a04SessionUI.mutations.size'),0);
  pass('删除等待收回占位，重复点击不重复删除；取消原响应／清目标消息草稿，活动切换且别夹数据和模式保持');
  const preserveFile=path.join(temp,'workspaces',realId,'preserved.txt');fs.writeFileSync(preserveFile,'目录字节保留');
  const realTargetCount=run(`SESSION_DATA.filter(s=>s.folderId===${JSON.stringify(realId)}).length`);before=size();
  run(`collapseA04Folders();setA04FolderExpanded(A04_FOLDERS.find(f=>f.id===${JSON.stringify(realId)}),true)`);holdAnimations=true;
  const folderDeletion=run(`a04Delete(A04_FOLDERS.find(f=>f.id===${JSON.stringify(realId)}))`),retirement=animations.at(-1);
  assert.equal(run(`appendA04Session(A04_FOLDERS.find(f=>f.id===${JSON.stringify(realId)}))`),undefined);assert.equal(size(),before);
  const concurrentFolder=await run('createA04Session()');assert(concurrentFolder&&concurrentFolder.id!==realId);assert.equal(run('SESSION_DATA[0].folderId'),concurrentFolder.id);
  retirement.finish();await folderDeletion;holdAnimations=false;
  assert.equal(size(),before+1-realTargetCount);assert(!run(`A04_FOLDERS.some(f=>f.id===${JSON.stringify(realId)})`));assert.equal(fs.readFileSync(preserveFile,'utf8'),'目录字节保留');
  assert(run(`wbRemovedFolderIds.has(${JSON.stringify(realId)})`));
  run('wbLoadFolders();renderA04Sessions()');assert(!run(`A04_FOLDERS.some(f=>f.id===${JSON.stringify(realId)})`));
  context.window.DSHWorkbench={connectServices:()=>{}};
  run(chunk('    function wbConnectBridge(data) {','      } finally { wbBridgeImporting = false; wbSave(); }')+'      } finally { wbBridgeImporting = false; } }');
  context.bootstrapNow=await(await fetch(origin+'/api/bootstrap')).json();run('wbConnectBridge(bootstrapNow)');
  assert(!run(`A04_FOLDERS.some(f=>f.id===${JSON.stringify(realId)})`));assert.equal(fs.readFileSync(preserveFile,'utf8'),'目录字节保留');
  pass('删除文件夹及所含会话，目录字节保留；真实服务重连和索引重载不会复活列表项');
  assert(run(`SESSION_DATA.some(s=>s.folderId===${JSON.stringify(concurrentFolder.id)})`));assert(!run('wbFolderStorageBlocked'));
  pass('删除夹的收回期间不接受新会话，新建自动另建真实夹；不产生孤立索引或吞掉新会话');
  assert(!run("A04_FOLDERS.some(f=>f.id==='ws-old-record')"));pass('旧索引不会覆盖当前演示，更不会恢复已删除条目');
  const counterBefore=run('a04NextSessionNumber');
  while(folders())await run('a04Delete(A04_FOLDERS[0])');
  assert.equal(size(),0);assert.equal(run('activeSessionId'),'SESSION-EMPTY');assert(!run('a04SessionUI.empty.hidden'));
  run(chunk('    function getSessionById(', '    function applySessionTitleToTopbar('));assert.equal(run('getActiveSession().sessionId'),'SESSION-EMPTY');
  run(chunk('    function sendWorkbenchMessage() {','      const context = wbContext(), text =')+'    }');assert.equal(run('sendWorkbenchMessage()'),false);
  run('wbLoadFolders();renderA04Sessions()');assert.equal(folders(),0);assert.equal(size(),0);assert.equal(run('getActiveSession().sessionId'),'SESSION-EMPTY');
  run('wbServices=services');const fresh=await run('createA04Session()');flush();assert(fresh);assert.equal(size(),1);assert.equal(folders(),1);
  assert(run('Number(SESSION_DATA[0].sessionId.replace("SESSION-", ""))>=a04NextSessionNumber-1'));assert(run('a04NextSessionNumber')>counterBefore);
  pass('可删除最后文件夹／会话，空态发送不调用服务；本页重绘仍为空，重新创建使用递增新身份');
  assert(/function onA03Click[\s\S]*?tip.style.display = 'none';/.test(html));assert(!html.includes('水滴滑动就位 ➔ 切换至 A-04 调度池'));
  assert(html.includes('grid-template-columns: minmax(0,0fr) minmax(0,1fr)'));assert(html.includes('.a04-folder-fold, .a04-folder-card'));
  pass('A04说明移除，搜索两端网格可连续插值，减少动态效果覆盖新动画');
  if(process.env.DSH_TEST_REPORT)fs.writeFileSync(process.env.DSH_TEST_REPORT,JSON.stringify({version:manifest.version,checks:checks.length,passed:checks,http:true,browser:false,android:false},null,2)+'\n');
  console.log(`${checks.length} A04 checks passed; actual local HTTP, no browser layout or Android claims.`);complete=true;
  server.kill();await new Promise(resolve=>server.once('exit',resolve));fs.rmSync(temp,{recursive:true,force:true});
})().catch(error=>{console.error(error);server?.kill();process.exitCode=1;complete=true;});
