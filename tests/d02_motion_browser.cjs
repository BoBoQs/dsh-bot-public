// Runs inside browser_smoke against the complete page and a real layout engine.
// A fade-only swap must fail: each page needs intermediate interior heights.
const assert = require('node:assert/strict');
module.exports = async page => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const reports=[];
  for (const [from,to] of [['service','plugins'],['plugins','service']]) {
    await page.evaluate(key=>{document.activeElement?.blur();wbD02Focus(key)},from);
    await page.waitForTimeout(450);
    const result=await page.evaluate(async ({from,to})=>{
      const tools=document.getElementById('d02-tools'),current=document.getElementById('d02-'+to),old=document.getElementById('d02-'+from);
      const view=current[to==='plugins'?'_d02PluginView':'_d02ServiceView'];
      const interior=to==='plugins'?view.toolbar:view.setup,anchor=to==='plugins'?view.batch:current.querySelector('.d02-api-heading');
      const frame=tools.getBoundingClientRect(),initialHeight=interior.getBoundingClientRect().height,initialAnchor=anchor.getBoundingClientRect().top;
      const start=performance.now(),samples=[];wbD02Focus(to);
      while(performance.now()-start<460){
        await new Promise(requestAnimationFrame);
        samples.push({t:performance.now()-start,height:interior.getBoundingClientRect().height,anchor:anchor.getBoundingClientRect().top,
          oldOpacity:Number(getComputedStyle(old).opacity),oldVisibility:getComputedStyle(old).visibility,
          currentOpacity:Number(getComputedStyle(current).opacity),oldInert:old.inert});
      }
      const end=tools.getBoundingClientRect();return {from,to,initialHeight,initialAnchor,samples,finalHeight:interior.getBoundingClientRect().height,
        frameStable:Math.abs(frame.top-end.top)<.5&&Math.abs(frame.height-end.height)<.5,sameNodes:document.getElementById('d02-tools')===tools&&document.getElementById('d02-'+to)===current};
    },{from,to});
    assert(result.initialHeight<1,`${to}: hidden interior was already expanded`);
    assert(result.finalHeight>20,`${to}: final interior is missing`);
    const middle=result.samples.filter(s=>s.t>=95&&s.t<=310);
    assert(middle.some(s=>s.height>2&&s.height<result.finalHeight-2&&s.currentOpacity>.15),`${to}: no visible interior expansion`);
    assert(middle.some(s=>s.anchor>result.initialAnchor+3&&s.anchor<result.samples.at(-1).anchor-2),`${to}: content never made room gradually`);
    assert(result.samples.filter(s=>s.t>=105).every(s=>s.oldOpacity<.01&&s.oldVisibility==='hidden'&&s.oldInert),`${from}: old text outlived retirement`);
    assert(result.frameStable&&result.sameNodes);reports.push(result);
  }
  const reversal=await page.evaluate(async()=>{
    const tools=document.getElementById('d02-tools'),service=document.getElementById('d02-service'),plugins=document.getElementById('d02-plugins');
    wbD02Focus('plugins');await new Promise(r=>setTimeout(r,130));wbD02Focus('service');await new Promise(r=>setTimeout(r,120));wbD02Focus('plugins');await new Promise(r=>setTimeout(r,470));
    return {current:wbD02ToolPage(),same:tools===document.getElementById('d02-tools')&&service===document.getElementById('d02-service')&&plugins===document.getElementById('d02-plugins'),
      count:tools.querySelectorAll('.is-current').length,hidden:service.inert&&getComputedStyle(service).visibility==='hidden',height:plugins._d02PluginView.toolbar.getBoundingClientRect().height};
  });
  assert(reversal.same&&reversal.current==='plugins'&&reversal.count===1&&reversal.hidden&&reversal.height>20);
  await page.emulateMedia({reducedMotion:'reduce'});
  const reduced=await page.evaluate(async()=>{
    wbD02Focus('service');await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
    const service=document.getElementById('d02-service');return {height:service._d02ServiceView.setup.getBoundingClientRect().height,duration:getComputedStyle(service).transitionDuration,hidden:document.getElementById('d02-plugins').inert};
  });
  assert(reduced.height>20&&reduced.duration==='0s'&&reduced.hidden);
  await page.emulateMedia({reducedMotion:'no-preference'});await page.evaluate(()=>wbD02Focus('token'));await page.waitForTimeout(450);
  return {reports,reversal,reduced,browser:true,android:false};
};
