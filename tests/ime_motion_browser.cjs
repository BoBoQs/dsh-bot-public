// Real rendered rectangles with injected native/viewport geometry.
// A desktop browser does not reproduce Android native IME or window mode.
const assert=require('node:assert/strict');
module.exports=async page=>{
 await page.setViewportSize({width:393,height:760});await page.emulateMedia({reducedMotion:'no-preference'});
 await page.evaluate(()=>{jumpToStep(3);shiftPoolTrack(POOL_SLOTS.CENTER);dismissF01()});await page.waitForTimeout(450);
 const native=await page.evaluate(async()=>{
  const saved=imeVirtualKeyboard,keyboard=new EventTarget();keyboard.overlaysContent=true;keyboard.boundingRect={x:0,y:0,width:0,height:0};
  imeVirtualKeyboard=keyboard;keyboard.addEventListener('geometrychange',handleSessionViewportGeometryChange);
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const rect=node=>{const r=node.getBoundingClientRect();return {top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
  const pose=()=>({dock:rect(compF01Dock),header:rect(compAA01),home:rect(homeViewport),e01:rect(compE01),card:rect(compC02),scroll:c03ScrollViewport.scrollTop,text:chatRealInput.value,caret:chatRealInput.selectionStart,moving:imeOcclusionMotion.active});
  const frames=async n=>{const result=[];for(let i=0;i<n;i++){await frame();result.push(pose())}return result};
  const geometry=h=>{Object.assign(keyboard.boundingRect,{x:0,y:imeBaselineHeight-h,width:h?innerWidth:0,height:h});keyboard.dispatchEvent(new Event('geometrychange'))};
  try{
   chatRealInput.value='第一行\n第二行\n第三行\n/';chatRealInput.setSelectionRange(chatRealInput.value.length,chatRealInput.value.length);
   chatRealInput.dispatchEvent(new Event('input',{bubbles:true}));requestF01Focus();await frames(18);const initial=pose();
   const opening=[];for(const h of [32,72,120,180,248,320]){geometry(h);opening.push(...await frames(2))}await frames(12);const opened=pose(),report=imeReport();
   geometry(0);const returnStart=await frames(4);geometry(320);const reopen=await frames(24);geometry(0);const closing=await frames(24);
   return {initial,opening,opened,returnStart,reopen,closing,report,focused:document.activeElement===chatRealInput};
  }finally{imeVirtualKeyboard=saved;scheduleSessionGeometryRefresh();}
 });
 const stable=(samples,initial)=>{for(const p of samples)for(const key of ['home','e01','card','header'])for(const dim of ['top','bottom','width','height'])assert(Math.abs(p[key][dim]-initial[key][dim])<.75,`${key}.${dim} changed during IME`);};
 stable([...native.opening,...native.returnStart,...native.reopen,...native.closing],native.initial);
 assert(native.opening.every(p=>p.scroll===native.initial.scroll&&p.text===native.initial.text&&p.caret===native.initial.caret));
 assert(native.opened.dock.bottom<=440&&native.opened.dock.top>=native.opened.header.bottom+20);
 assert(Math.abs(native.initial.dock.bottom-native.opened.dock.bottom-320)<1);
 assert.equal(native.report.status,'overlay-observed');assert.equal(native.report.history.at(-1).pageDelta,0);
 assert(native.report.calibration.opening);assert(native.focused);assert(Math.abs(native.closing.at(-1).dock.bottom-native.initial.dock.bottom)<1);
 const monotonic=(values,direction)=>values.every((p,i)=>!i||(p.dock.bottom-values[i-1].dock.bottom)*direction>=-.75);
 assert(monotonic(native.opening,-1));assert(monotonic(native.returnStart,1));assert(monotonic(native.reopen,-1));assert(monotonic(native.closing,1));
 await page.waitForTimeout(250);
 const fallback=await page.evaluate(async()=>{
  const savedViewport=Object.getOwnPropertyDescriptor(window,'visualViewport'),savedKeyboard=imeVirtualKeyboard;
  const viewport=new EventTarget();Object.assign(viewport,{height:innerHeight,width:innerWidth,offsetTop:0,scale:1});
  Object.defineProperty(window,'visualViewport',{configurable:true,value:viewport});imeVirtualKeyboard=null;
  viewport.addEventListener('resize',handleSessionViewportGeometryChange);
  try{
   requestF01Focus();const before=compE01.getBoundingClientRect().height;
   viewport.height=430;viewport.dispatchEvent(new Event('resize'));await new Promise(resolve=>setTimeout(resolve,360));
   return {before,after:compE01.getBoundingClientRect().height,bottom:compF01Dock.getBoundingClientRect().bottom,status:imeReport().status};
  }finally{imeVirtualKeyboard=savedKeyboard;if(savedViewport)Object.defineProperty(window,'visualViewport',savedViewport);else delete window.visualViewport;scheduleSessionGeometryRefresh();}
 });
 assert(Math.abs(fallback.before-fallback.after)<.75);assert(fallback.bottom<=430);assert.equal(fallback.status,'viewport-resized');
 await page.waitForTimeout(300);await page.emulateMedia({reducedMotion:'reduce'});
 const reduced=await page.evaluate(async()=>{
  const saved=imeVirtualKeyboard,keyboard=new EventTarget();keyboard.boundingRect={x:0,y:imeBaselineHeight-320,width:innerWidth,height:320};imeVirtualKeyboard=keyboard;
  handleSessionViewportGeometryChange(new Event('geometrychange'));
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const result={moving:imeOcclusionMotion.active,bottom:compF01Dock.getBoundingClientRect().bottom,height:compE01.getBoundingClientRect().height};
  imeVirtualKeyboard=saved;scheduleSessionGeometryRefresh();return result;
 });
 assert(!reduced.moving&&reduced.bottom<=440);assert(Math.abs(reduced.height-native.initial.e01.height)<.75);
 await page.emulateMedia({reducedMotion:'no-preference'});await page.evaluate(()=>dismissF01());await page.waitForTimeout(300);
 return {checks:8,native,fallback,reduced,rendered:true,android:false};
};
