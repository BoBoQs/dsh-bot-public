// Execute the production storage and bootstrap owners. No layout/Android claim.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const html=fs.readFileSync(path.join(root,manifest.frontend),'utf8');
function chunk(a,b){const start=html.indexOf(a),end=html.indexOf(b,start);assert(start>=0&&end>start,a);return html.slice(start,end);}
const oldKeys=['dsh.workbench.v1','dsh.a04.workspaces.v1','dsh.f01.workspace-tree.v1','dsh.f01.workspace-trees.v2','dsh.workspace-create-pending.v1','dsh:project-library:v2','dsh:a04-demo-library:v1'];
let checks=0;const pass=text=>{checks++;console.log('PASS',text);};
function page(local,session){
  let reads=0,writes=0;const deleted=[];
  const storage=map=>({removeItem:key=>map.delete(key),getItem:key=>{reads++;return map.get(key)||null;},setItem:()=>{writes++;throw Error('a demo must not write a browser snapshot');}});
  const context=vm.createContext({console,Blob,Map,Set,Promise,clearTimeout,setTimeout,queueMicrotask,window:{localStorage:storage(local),sessionStorage:storage(session)},indexedDB:{
    deleteDatabase(name){deleted.push(name);const request={};queueMicrotask(()=>request.onsuccess?.());return request;},
    open(){throw Error('a demo must not open a persistent database');}
  }});
  const run=code=>vm.runInContext(code,context);
  run(chunk('    const DSH_DEMO_OLD_KEYS','    function preventScroll()'));
  run(html.match(/    const wbEmpty = [^\n]+/)[0]);
  run("let wbState=wbEmpty(),wbStorageBlocked=false,wbBridgeImporting=false,wbFolderStorageBlocked=false,a04LibrarySaveTimer=0;const A04_FOLDERS=[{id:'workspace',name:'初始演示'}];let SESSION_DATA=[{sessionId:'SESSION-01',title:'初始会话'}];const A04_PROJECTS=[{id:'project-prototype',name:'原型架'}];");
  run(chunk('    function wbSave()','    function wbEl('));
  run(chunk('    function loadA04DemoLibrary()','    loadA04DemoLibrary();'));
  run(chunk('    function saveA04DemoLibrary()','    function canEditA04Library()'));
  run(chunk('    function wbLoadFolders()','    async function wbPost('));
  run(chunk('    function loadF01WorkspaceState()','    let f01WorkspaceState ='));
  run("const createDefaultF01WorkspaceState=()=>({currentPath:'/dsh-workspace',folders:{'/dsh-workspace':['src','assets','sessions']}});");
  run(chunk('    const a04FileBytes =','    // Real racks are mounted'));
  run(chunk('    const wbAttachmentBytes =','    function renderAttachmentDraft()'));
  run(chunk('    function initializeWorkbench()','      wbTeamDemoButton =')+'}');
  run("let wbBridgeToken=null,wbBridgeReady=false,wbServices={},wbTaskProgress=0,wbTaskGeometry=null;const wbWorkspace=()=> 'workspace',getActiveConversationKey=()=> 'SESSION-01',f01WorkspaceState={currentPath:'/dsh-workspace'},c03Transcript={dataset:{messageCount:'old'}};function wbPost(){throw Error('unexpected network action')}function wbGet(){throw Error('unexpected network read')}function renderA04Sessions(){}function renderTaskNotice(){}function wbRefreshDirectory(){}function renderD02IfVisible(){}function renderAgentConfig(){}function renderOfficeBoard(){}function renderTeamTaskControl(){}function renderC03Transcript(){}window.DSHWorkbench={connectServices:services=>wbServices=services};");
  run(chunk('    function wbConnectBridge(data)','    async function wbStartBridge()'));
  return {run,context,deleted,get reads(){return reads;},get writes(){return writes;}};
}
(async()=>{
  const local=new Map(oldKeys.map(key=>[key,'old operation record'])),session=new Map(oldKeys.map(key=>[key,'old session record']));
  local.set('unrelated.site.setting','keep');session.set('unrelated.session.setting','keep');
  const first=page(local,session);assert.deepEqual(Array.from(await first.run('dshDemoCleanupDone')),[true,true]);
  assert(oldKeys.every(key=>!local.has(key)&&!session.has(key)));assert.equal(local.get('unrelated.site.setting'),'keep');assert.equal(session.get('unrelated.session.setting'),'keep');
  assert.deepEqual(first.deleted,['dsh-workbench','dsh-project-library']);pass('新版加载清理七个旧演示键与两份字节库，只删除明确属于本演示的数据');
  first.run("initializeWorkbench();loadA04DemoLibrary();wbLoadFolders();wbState.drafts.s={view:{draft:'本次输入'},attachments:[]};wbState.messages.s=[{text:'本次会话'}];wbState.profiles.p={alias:'本次 API'};wbSave();wbSaveFolders();saveA04DemoLibrary();A04_FOLDERS[0].name='本次改名';");
  assert.equal(first.run('wbState.drafts.s.view.draft'),'本次输入');assert.equal(first.run('A04_FOLDERS[0].name'),'本次改名');assert.equal(first.reads,0);assert.equal(first.writes,0);pass('输入／会话／API／改名保留本页操作能力，生产入口零浏览器读取与写入');
  first.context.file=new Blob(['temporary attachment'],{type:'text/plain'});
  await first.run("writeA04FileBytes('project-file',file);wbWriteFile('attachment',file)");
  assert.equal(await (await first.run("readA04FileBytes('project-file')")).text(),'temporary attachment');
  assert.equal(await (await first.run("wbReadAttachment({source:'local',localHandle:'attachment'})")).text(),'temporary attachment');
  assert.equal(await (await first.run("wbReadAttachment({source:'project',projectFileRef:{fileId:'project-file'}})")).text(),'temporary attachment');
  await first.run("wbWriteFile('attachment',null);writeA04FileBytes('project-file',null)");
  assert.equal(await first.run("readA04FileBytes('project-file')"),null);assert.equal(await first.run("wbReadAttachment({source:'local',localHandle:'attachment'})"),null);pass('附件与项目库文件字节能在本页读写和移除，不创建 IndexedDB');
  const second=page(local,session);await second.run('dshDemoCleanupDone');second.run('initializeWorkbench();loadA04DemoLibrary();wbLoadFolders()');
  assert.equal(second.run('A04_FOLDERS[0].name'),'初始演示');assert.equal(second.run('Object.keys(wbState.profiles).length'),0);assert.equal(second.run('Object.keys(wbState.messages).length'),0);assert.equal(second.run('Object.keys(wbState.drafts).length'),0);
  assert.equal(await second.run("readA04FileBytes('project-file')"),null);pass('新页面回初始文件夹，草稿／消息／配置／导入字节都不从旧页恢复');
  const bridge={token:'TEST-ONLY',catalog:[],workspaces:[{workspaceId:'ws-old-record',displayName:'旧改名',status:'ready'}],usage:[{requestId:'old-usage'}],messages:[{messageId:'old-message'}],tasks:[{taskId:'old-task'}],installations:[{installationId:'old-install'}],bindings:{}};
  second.context.bridge=bridge;const snapshot=JSON.stringify(bridge);second.run('wbConnectBridge(bridge)');
  assert.equal(second.run('wbBridgeReady'),true);assert.equal(second.run('typeof wbServices.storeCredential'),'function');assert.equal(second.run('A04_FOLDERS.length'),1);
  for(const key of ['usage','messages','tasks','installations','bindings'])assert.equal(second.run('Object.keys(wbState.'+key+').length'),0);
  assert.equal(JSON.stringify(bridge),snapshot);assert.equal(second.reads,0);assert.equal(second.writes,0);pass('本机接线仍可用，bootstrap 不重放旧文件夹／用量／任务／会话／安装，也不删除实际服务数据');
  assert(!/\b(?:localStorage|sessionStorage)\.(?:getItem|setItem)\(/.test(html));assert(!/indexedDB\.open\(/.test(html));pass('正式页面没有任何遗留持久读写或字节库重开入口');
  const result={version:manifest.version,checks,browser:false,android:false,productionOwners:true};
  if(process.env.DSH_TEST_REPORT)fs.writeFileSync(process.env.DSH_TEST_REPORT,JSON.stringify(result,null,2)+'\n');
  console.log(checks+' demo-memory checks passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
