// Real rendering checks for A04. The small-DOM suite covers business identities separately.
const assert=require('node:assert/strict');
module.exports=async (page,{viewport=page.viewportSize()}={})=>{
  const reports=[];
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize(viewport);
  const ids=await page.evaluate(async()=>{
    const item=await wbServices.createWorkspace({requestId:wbId('workspace-create'),displayName:'A04动画验收'});
    const folder={id:item.workspaceId,name:item.displayName,expanded:true,pinned:false,runState:'finished',directoryStatus:item.status};
    A04_FOLDERS.push(folder);
    const rows=[];
    for(let i=0;i<12;i++){
      const id=appendA04Session(folder);SESSION_DATA.find(s=>s.sessionId===id).title=`验收会话 ${i+1}`;rows.push(id);
    }
    wbSaveFolders();renderA04Sessions();shiftPoolTrack(POOL_SLOTS.LEFT);setA04View('folders');
    return {folderId:folder.id,rows};
  });
  await page.waitForTimeout(600);
  const menu=await page.evaluate(async ids=>{
    const data=A04_FOLDERS.find(f=>f.id===ids.folderId),view=a04SessionUI.rows.get(ids.folderId);
    const text=view.nameText,initial=text.getBoundingClientRect(),samples=[];
    const mask=()=>getComputedStyle(a04FolderScroll,'::after').backgroundColor;
    const beforeMask=mask();view.menuButton.click();const start=performance.now();
    while(performance.now()-start<200){await new Promise(requestAnimationFrame);const r=text.getBoundingClientRect();samples.push({t:performance.now()-start,left:r.left,top:r.top,font:getComputedStyle(text).fontSize});}
    const head=view.head.getBoundingClientRect(),buttons=[...view.rail.children].map(b=>b.getBoundingClientRect());
    const beforePin=data.pinned;view.operations.pin.click();
    const firstOnly=data.pinned===beforePin,onePerRow=[...view.rows.values()].every(row=>row.node.querySelectorAll('.a04-operation').length===1&&row.action.dataset.mode==='pin'&&!row.action.inert);
    const rowHeight=parseFloat(getComputedStyle(view.list).gridAutoRows),top=view.head.getBoundingClientRect().top,bottom=view.tail.getBoundingClientRect().bottom;
    view.list.scrollTop=view.list.scrollHeight;await new Promise(requestAnimationFrame);
    const frozen=Math.abs(view.head.getBoundingClientRect().top-top)<.1&&Math.abs(view.tail.getBoundingClientRect().bottom-bottom)<.1;
    view.menuButton.click();const cancel=[...view.rows.values()].every(row=>row.action.inert)&&view.rail.inert;
    return {samples,initial:{left:initial.left,top:initial.top},head:{left:head.left,right:head.right,top:head.top,bottom:head.bottom},
      buttons:buttons.map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom})),firstOnly,onePerRow,cancel,frozen,rowHeight,beforeMask,afterMask:mask(),
      headClip:getComputedStyle(view.head).overflow,toolsClip:getComputedStyle(view.rail.parentElement).overflow};
  },ids);
  assert(menu.buttons.every(b=>b.left>=menu.head.left-.5&&b.right<=menu.head.right+.5&&b.top>=menu.head.top-.5&&b.bottom<=menu.head.bottom+.5),'header operations escaped the folder header');
  assert(menu.samples.every(s=>Math.abs(s.left-menu.initial.left)<.1&&Math.abs(s.top-menu.initial.top)<.1),'opening the rail moved stationary header text');
  assert(new Set(menu.samples.map(s=>s.font)).size===1,'press feedback changed header font size');
  assert(menu.headClip==='clip'&&menu.toolsClip==='clip'&&menu.firstOnly&&menu.onePerRow&&menu.cancel&&menu.frozen,'local mode, clipping or frozen viewport broke');
  assert(Number.isInteger(menu.rowHeight)&&menu.beforeMask===menu.afterMask&&!['transparent','rgba(0, 0, 0, 0)'].includes(menu.beforeMask),'mask disappeared at rest or row baseline is fractional');
  reports.push({case:'A04 contained rail, stationary text and local mode',...menu});
  const ordering=await page.evaluate(async ids=>{
    const folder=A04_FOLDERS.find(f=>f.id===ids.folderId),view=a04SessionUI.rows.get(ids.folderId),last=SESSION_DATA.find(s=>s.sessionId===ids.rows[0]);
    const row=view.rows.get(last.sessionId),same=row.node;view.list.scrollTop=0;
    view.menuButton.click();view.operations.pin.click();row.action.click();
    const animated=Boolean(row.node._a04Motion),samples=[],start=performance.now();
    while(performance.now()-start<220){await new Promise(requestAnimationFrame);samples.push({t:performance.now()-start,y:row.node.getBoundingClientRect().top});}
    const pinned=view.list.firstElementChild===same;row.action.click();await new Promise(resolve=>setTimeout(resolve,220));
    const restored=view.list.lastElementChild===same;view.operations.rename.click();row.action.click();
    const edit=Boolean(a04SessionUI.operation.edit)&&document.activeElement===row.input;row.input.value='原位改名验收';row.action.click();await new Promise(resolve=>setTimeout(resolve,160));
    const renamed=last.title==='原位改名验收'&&row.title.textContent===last.title&&!row.node.classList.contains('is-renaming');
    view.menuButton.click();return {animated,pinned,restored,edit,renamed,samples,sameNode:view.rows.get(last.sessionId).node===same};
  },ids);
  assert(ordering.animated&&ordering.pinned&&ordering.restored&&ordering.edit&&ordering.renamed&&ordering.sameNode,'A04 reorder or inline rename broke cached identity');
  assert(new Set(ordering.samples.map(s=>s.y.toFixed(2))).size>2,'pin reorder jumped with no intermediate poses');
  reports.push({case:'A04 real pin reorder and inline rename',...ordering});
  const deletion=await page.evaluate(async ids=>{
    const folder=A04_FOLDERS.find(f=>f.id===ids.folderId),view=a04SessionUI.rows.get(ids.folderId),target=SESSION_DATA.find(s=>s.sessionId===ids.rows.at(-1));
    const row=view.rows.get(target.sessionId),samples=[],confirm=window.confirm;window.confirm=()=>true;
    try{
      view.list.scrollTop=0;view.menuButton.click();view.operations.delete.click();
      const start=performance.now(),job=a04Delete(folder,target);
      while(performance.now()-start<200){await new Promise(requestAnimationFrame);samples.push({t:performance.now()-start,height:row.node.getBoundingClientRect().height,opacity:getComputedStyle(row.node).opacity});}
      await job;view.menuButton.click();
      return {samples,removed:!SESSION_DATA.includes(target)&&!view.rows.has(target.sessionId),unlocked:!a04SessionUI.mutations.has(folder.id)};
    }finally{window.confirm=confirm;}
  },ids);
  assert(deletion.samples.some(s=>s.height>1&&s.height<37)&&deletion.removed&&deletion.unlocked,'A04 deletion did not animate height or release its lock');
  reports.push({case:'A04 real deletion collapse',...deletion});
  await page.evaluate(ids=>{
    a04CloseOperation();SESSION_DATA.splice(0,SESSION_DATA.length,...SESSION_DATA.filter(s=>s.folderId!==ids.folderId));
    A04_FOLDERS.splice(A04_FOLDERS.findIndex(f=>f.id===ids.folderId),1);wbRemovedFolderIds.add(ids.folderId);
    commitActiveSession(SESSION_DATA[0]?.sessionId||A04_EMPTY_SESSION.sessionId);wbSaveFolders();renderA04Sessions();
  },ids);
  return reports;
};
