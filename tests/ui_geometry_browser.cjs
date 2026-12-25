// Complete-page geometry checks. Mock DOM tests cannot validate these shapes.
const assert = require('node:assert/strict');
module.exports = async page => {
  const reports = [];
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:393,height:760});
  await page.evaluate(() => {jumpToStep(3);shiftPoolTrack(POOL_SLOTS.RIGHT)});
  await page.waitForTimeout(500);
  await page.evaluate(() => wbD02Focus('service'));
  await page.waitForTimeout(450);
  const form = await page.evaluate(async () => {
    const tools = document.getElementById('d02-tools'), view = document.getElementById('d02-service')._d02ServiceView;
    const token = document.getElementById('d02-usage'), tokenHeight = token.getBoundingClientRect().height;
    const left = view.action.querySelector('.d02-action-left'), right = view.action.querySelector('.d02-action-right');
    getComputedStyle(left).borderTopRightRadius;
    wbEditProfile();
    const samples = [], start = performance.now();
    while(performance.now()-start<470){
      await new Promise(requestAnimationFrame);
      const style = getComputedStyle(left), radius = parseFloat(style.borderTopRightRadius);
      const gap = right.getBoundingClientRect().left - left.getBoundingClientRect().right;
      samples.push({t:performance.now()-start,radius,gap});
    }
    const fields = view.editor.querySelector('.d02-edit-fields'), rows = [...fields.children].map(node=>node.getBoundingClientRect());
    return {samples, finalRadius:parseFloat(getComputedStyle(left).borderTopRightRadius),
      endGap:fields.getBoundingClientRect().bottom-rows.at(-1).bottom, heights:rows.map(r=>r.height),
      tokenStable:token===document.getElementById('d02-usage')&&Math.abs(token.getBoundingClientRect().height-tokenHeight)<.5,
      sameTools:tools===document.getElementById('d02-tools')};
  });
  assert(form.endGap>=-1&&form.endGap<=4,'API fields left a large unused bottom region');
  assert(form.heights.every(h=>h>=51.5&&h<=74),'API field fell below its short-window minimum');
  assert(form.finalRadius>=17.5&&form.samples.some(s=>s.radius>0&&s.radius<17),'split seam has no rounded intermediate pose');
  assert(form.samples.find(s=>s.gap>.5)?.radius>0,'seam separates before its inner edge softens');
  assert(form.tokenStable&&form.sameTools,'editor reallocated Token or rebuilt its outer window');
  await page.evaluate(() => wbD02CloseEditor());
  await page.waitForTimeout(470);
  assert(await page.evaluate(() => {
    const view=document.getElementById('d02-service')._d02ServiceView;
    return view.cancel.inert&&view.footer.dataset.mode==='browse'&&parseFloat(getComputedStyle(view.action.querySelector('.d02-action-left')).borderTopRightRadius)<.1;
  }));
  reports.push({case:'API form utilization and reversible rounded seam',...form});

  await page.evaluate(() => {shiftPoolTrack(POOL_SLOTS.LEFT);setA04View('folders');renderA04Sessions()});
  await page.waitForTimeout(500);
  const folder = await page.evaluate(async () => {
    const data=A04_FOLDERS.find(folder=>SESSION_DATA.some(session=>session.folderId===folder.id))||A04_FOLDERS[0];
    setA04FolderExpanded(data,true); await new Promise(resolve=>setTimeout(resolve,360));
    const view=a04SessionUI.rows.get(data.id), parent=view.node.getBoundingClientRect(), head=view.head.getBoundingClientRect();
    const viewport=view.card.querySelector('.a04-session-viewport'), list=view.list.getBoundingClientRect(), tail=view.tail.getBoundingClientRect();
    const top=head.top,bottom=tail.bottom;view.list.scrollTop=view.list.scrollHeight;
    const transparent=node=>getComputedStyle(node).backgroundColor==='rgba(0, 0, 0, 0)';
    const result={seam:viewport.getBoundingClientRect().top-head.bottom,
      widthDifference:Math.abs(head.width-viewport.getBoundingClientRect().width),
      sharedSurface:transparent(view.head)&&transparent(view.card)&&transparent(view.tail),
      frozen:Math.abs(view.head.getBoundingClientRect().top-top)<.1&&Math.abs(view.tail.getBoundingClientRect().bottom-bottom)<.1,
      contained:list.top>=parent.top&&list.bottom<=parent.bottom};
    setA04FolderExpanded(data,false);return result;
  });
  assert(Math.abs(folder.seam)<.5&&folder.widthDifference<.5,'folder head and list have a geometric seam');
  assert(folder.sharedSurface&&folder.frozen&&folder.contained,'folder surface or frozen clipping boundaries broke');
  reports.push({case:'continuous folder surface and frozen edges',...folder});

  await page.evaluate(() => shiftPoolTrack(POOL_SLOTS.CENTER));
  await page.waitForTimeout(500);
  for(const viewport of [{width:393,height:760},{width:360,height:640},{width:393,height:470}]){
    await page.setViewportSize(viewport);await page.waitForTimeout(200);
    await page.evaluate(() => {
      chatRealInput.value='';chatRealInput.setSelectionRange(0,0);closeF01Suggestions();renderF01ComposerHint();chatRealInput.blur();syncF01ComposerLayout();
    });
    await page.waitForTimeout(240);
    const waiting=await page.locator('#comp-F01').evaluate(node=>node.getBoundingClientRect().height);
    await page.evaluate(() => requestF01Focus());await page.waitForTimeout(240);
    const focused=await page.locator('#comp-F01').evaluate(node=>node.getBoundingClientRect().height);
    assert(Math.abs(waiting-focused)<.5,'empty textarea grew merely because it received focus');
    await page.evaluate(() => {
      chatRealInput.value='/';chatRealInput.setSelectionRange(1,1);renderF01ComposerHint();closeF01Suggestions();
    });
    await page.waitForTimeout(240);
    const motion=await page.evaluate(async () => {
      const card=document.getElementById('comp-F01'), input=document.getElementById('f01InputShell');
      const bottom=card.getBoundingClientRect().bottom,textTop=input.getBoundingClientRect().top,value=chatRealInput.value,caret=chatRealInput.selectionStart;
      const start=performance.now(),samples=[];updateF01Suggestions();
      while(performance.now()-start<250){await new Promise(requestAnimationFrame);samples.push({
        t:performance.now()-start,bottom:card.getBoundingClientRect().bottom,textTop:input.getBoundingClientRect().top,height:card.getBoundingClientRect().height});}
      return {bottom,textTop,samples,unchanged:value===chatRealInput.value&&caret===chatRealInput.selectionStart&&document.activeElement===chatRealInput,
        nested:card.contains(f01Suggest)};
    });
    assert(motion.unchanged&&motion.nested,'suggestion opening replaced input text, caret, focus or outer surface');
    assert(motion.samples.every(s=>Math.abs(s.bottom-motion.bottom)<.5&&Math.abs(s.textTop-motion.textTop)<.5),'suggestions moved the text or bottom anchor');
    await page.evaluate(() => {
      chatRealInput.value='第一行\n第二行\n第三行\n/';chatRealInput.setSelectionRange(chatRealInput.value.length,chatRealInput.value.length);
      renderF01ComposerHint();updateF01Suggestions();
    });
    await page.waitForTimeout(250);
    const result=await page.evaluate(() => {
      const card=document.getElementById('comp-F01').getBoundingClientRect(), header=compAA01.getBoundingClientRect(),
        parent=compC02.getBoundingClientRect(),scale=parent.height/compC02.offsetHeight;
      const row=f01SuggestList.querySelector('.f01-suggestion'),title=row.querySelector('.f01-suggestion-title').getBoundingClientRect(),note=row.querySelector('.f01-suggestion-note').getBoundingClientRect();
      const visible=Math.round(f01SuggestList.clientHeight/row.offsetHeight), available=parseFloat(compF01Dock.style.getPropertyValue('--f01-room'));
      return {top:card.top,headerBottom:header.bottom,scale,visible,available,
        sameLine:Math.abs((title.top+title.bottom)/2-(note.top+note.bottom)/2)<1,
        textHeight:chatRealInput.clientHeight,scrollable:f01SuggestList.scrollHeight>f01SuggestList.clientHeight};
    });
    assert(result.top>=result.headerBottom+23*result.scale,'max text and suggestion window crossed the topbar boundary');
    assert(result.textHeight<=88&&result.visible<=4&&result.visible>=1&&result.sameLine,'compact single-line candidate budget broke');
    if(result.available>=251)assert.equal(result.visible,4,'available room should show four candidates');
    assert(result.scrollable,'remaining commands cannot scroll in their own window');
    reports.push({case:'composer top-edge reveal and viewport clamp',viewport,waiting,focused,motion,result});
    await page.evaluate(() => {chatRealInput.value='';chatRealInput.setSelectionRange(0,0);closeF01Suggestions();renderF01ComposerHint();chatRealInput.blur()});
  }
  await page.setViewportSize({width:393,height:760});
  return reports;
};
