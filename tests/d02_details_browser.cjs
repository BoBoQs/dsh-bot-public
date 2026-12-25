// Complete-page layout/transition checks; run only with a real browser engine.
const assert=require('node:assert/strict');
module.exports=async page=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:393,height:760});
  await page.evaluate(()=>{document.activeElement?.blur();jumpToStep(3);shiftPoolTrack(POOL_SLOTS.RIGHT);wbD02UI.previewUsage=true;wbD02UI.previewPlugins={};wbD02UI.search='';wbD02UI.pluginTab='market';renderD02Page();wbD02Focus('token');});
  await page.waitForTimeout(480);
  const token=await page.evaluate(()=>{
    const view=document.getElementById('d02-usage')._d02UsageView,plot=view.svg.getBoundingClientRect();
    const lines=[...view.svg.querySelectorAll(':scope > line')];
    const ticks=view.axis.map((node,i)=>{const rect=node.getBoundingClientRect();return Math.abs((rect.top+rect.bottom)/2-(plot.top+Number(lines[i].getAttribute('y1'))/144*plot.height));});
    const centers=[...view.breakdown.children].map(card=>{const a=card.getBoundingClientRect(),b=card.querySelector('strong').getBoundingClientRect();return Math.abs((a.left+a.right-b.left-b.right)/2);});
    wbD02SelectBucket(document.getElementById('d02-usage'),3);
    return {lines:lines.length,ticks,centers,tooltip:view.tooltip.getBoundingClientRect().width};
  });
  assert.equal(token.lines,6);assert(token.ticks.every(delta=>delta<1.5));assert(token.centers.every(delta=>delta<1));assert(token.tooltip<=164.5);
  await page.evaluate(()=>wbD02Focus('plugins'));await page.waitForTimeout(460);
  const tracks=await page.evaluate(async()=>{
    const view=document.getElementById('d02-service')._d02ServiceView,samples=[],start=performance.now();
    wbD02Focus('service');
    while(performance.now()-start<370){await new Promise(requestAnimationFrame);samples.push(view.tracks.map(({track})=>({clip:getComputedStyle(track).clipPath,white:track.querySelector('i').getBoundingClientRect().width,left:track.querySelector('i').getBoundingClientRect().left})));}return samples;
  });
  for(let i=0;i<2;i++){assert(tracks.at(-1)[i].white>tracks[0][i].white+3);assert(tracks.some(row=>row[i].white>tracks[0][i].white+1&&row[i].white<tracks.at(-1)[i].white-1));assert(tracks.at(-1)[i].clip.split('round')[0].match(/[\d.]+/g).every(value=>Number(value)===0));}
  const editor=await page.evaluate(async()=>{
    const view=document.getElementById('d02-service')._d02ServiceView,samples=[],start=performance.now();wbEditProfile();
    while(performance.now()-start<330){await new Promise(requestAnimationFrame);samples.push({t:performance.now()-start,old:Number(getComputedStyle(view.rail).opacity),hidden:getComputedStyle(view.rail).visibility,editor:Number(getComputedStyle(view.editor).opacity)});}
    const boxes=[...view.editor.querySelector('.d02-edit-fields').children].map(node=>node.getBoundingClientRect().height);
    return {samples,boxes,height:document.getElementById('d02-tools').getBoundingClientRect().height,shadow:getComputedStyle(view.stage,'::after').boxShadow};
  });
  assert(editor.height<=352.5);assert(editor.boxes.every(height=>height>=51.5&&height<=74));assert(editor.samples.filter(s=>s.t>=110).every(s=>s.old<.01&&s.hidden==='hidden'));assert(editor.shadow!=='none');
  await page.evaluate(()=>{wbD02CloseEditor();wbD02Focus('plugins');});await page.waitForTimeout(460);
  const before=await page.locator('.d02-search').boundingBox();await page.locator('.d02-search-submit').tap();await page.waitForTimeout(280);
  const search=await page.evaluate(()=>{
    const v=document.getElementById('d02-plugins')._d02PluginView,a=v.search.getBoundingClientRect(),b=v.tabs.getBoundingClientRect(),c=v.toolbar.getBoundingClientRect();
    return {width:a.width,overlap:a.right>b.left,bounded:b.right<=c.right+.5,focus:document.activeElement===v.search};
  });
  assert(search.width>before.width*1.15&&search.bounded&&search.focus&&!search.overlap);await page.locator('.d02-search').blur();await page.waitForTimeout(280);
  const quick=page.locator('.d02-plugin-item').filter({has:page.locator('#d02-plugin-detail-market-preview-layout-files')}).locator('.d02-plugin-quick');
  const origin=await quick.boundingBox();await page.locator('.d02-batch-toggle').tap();await page.waitForTimeout(290);
  const ring=await quick.evaluate(node=>{const r=node.getBoundingClientRect(),s=getComputedStyle(node,'::before');return {x:(r.left+r.right)/2,y:(r.top+r.bottom)/2,w:parseFloat(s.width),h:parseFloat(s.height)};});
  assert(Math.abs(ring.x-origin.x-origin.width/2)<.5&&Math.abs(ring.y-origin.y-origin.height/2)<.5);assert(Math.abs(ring.w-ring.h)<.5&&ring.w<origin.width);
  await quick.tap();await page.locator('.d02-batch-install').tap();await page.waitForTimeout(250);
  const water=await quick.evaluate(node=>{const a=node.querySelector('.d02-install-water'),b=node.querySelector('.d02-water-fill');return {height:a.getBoundingClientRect().height,fill:b.getBoundingClientRect().height,visible:Number(getComputedStyle(a).opacity),busy:node.getAttribute('aria-busy')};});
  assert(water.visible===1&&water.fill>0&&water.fill<water.height-1&&water.busy==='true');await page.waitForFunction(()=>wbD02UI.installJobs.size===0);
  return {token,tracks,editor,search,ring,water,browser:true,android:false};
};
