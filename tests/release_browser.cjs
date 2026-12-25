// Startup/renderer checks on the actual page. No Android FPS claim.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const out=process.env.DSH_TEST_OUTPUT||fs.mkdtempSync('/tmp/dsh-ui-release-');fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 try {
 const page=await browser.newPage({viewport:{width:393,height:873},deviceScaleFactor:3,isMobile:true,hasTouch:true});const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.DSHNative={getCapabilities:()=>JSON.stringify({protocol:1,appVersion:'17.4.124',frontendInApk:true,windowPolicy:'overlay',systemBars:'persistent',systemBarInsets:'page',edgeToEdge:true,uiUpdateProtocol:1,workbenchMode:'standalone-demo'}),openUiUpdate(){},openAppUpdate(){},openRefreshRateCheck(){}};});
 await page.route('http://127.0.0.1:8765/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({body:fs.readFileSync(path.join(root,m.frontend)),contentType:'text/html'}):r.fulfill({status:404,body:''}));
 await page.goto('http://127.0.0.1:8765/');await page.waitForTimeout(650);
 const ready=await page.evaluate(()=>Boolean(window.__DSH_NATIVE_IME__&&__DSH_NATIVE_IME__.protocol===1&&__DSH_NATIVE_IME__.systemBarInsets==='page'&&window.__DSH_APP_MENU__));assert(ready,'actual APK pageReady predicate');
 if(process.env.DSH_TEST_FONT){const font=fs.readFileSync(process.env.DSH_TEST_FONT).toString('base64');await page.addStyleTag({content:`@font-face{font-family:QA;src:url(data:font/otf;base64,${font})}body,button,input,textarea,svg text{font-family:QA,sans-serif!important}`});await page.evaluate(()=>document.fonts.ready);}
 const slots=[];
 for(const slot of [-1,0,1]){
  await page.evaluate(s=>shiftPoolTrack(s),slot);await page.waitForTimeout(320);
  const result=await page.evaluate(()=>{
   const bot=topDeckMotion.bots[currentPoolSlot+1];const pixels=bot.context.getImageData(0,0,bot.canvas.width,bot.canvas.height).data;
   let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>0)visible++;
   return {slot:currentPoolSlot,canvases:[...document.querySelectorAll('.top-bot-orb')].map(n=>n.querySelectorAll('canvas').length),width:bot.canvas.width,visible,
    painted:bot.canvas.toDataURL(),yaw:bot.pose.yaw,frame:topDeckMotion.frame};
  });assert.deepEqual(result.canvases,[1,1,1]);assert.equal(result.width,96);assert(result.visible>1500);assert.equal(result.yaw,0);assert.equal(result.frame,0);
  await page.screenshot({path:path.join(out,`pool-${slot+1}.png`)});slots.push(result);
 }
 assert.equal(new Set(slots.map(s=>s.painted)).size,3);
 const smooth=await page.evaluate(()=>{
  const bot=topDeckMotion.bots[1], keys=[],hashes=[];
  for(const pos of [1.1000,1.1001,1.2,2]){const pose=getTopBotPose(1,pos,393);paintTopBot(bot,pose);keys.push(bot.paintCache.paintKey);hashes.push(bot.canvas.toDataURL());}
  projectTopDeck(currentPoolSlot+1);return {keys,distinctPictures:new Set(hashes).size,backFace:getTopBotPose(1,2,393).faceVisible};
 });assert.equal(new Set(smooth.keys).size,4);assert(smooth.distinctPictures>=3);assert.equal(smooth.backFace,false);
 assert.deepEqual(errors,[]);slots.forEach(s=>delete s.painted);
 fs.writeFileSync(path.join(out,'ui-release-browser.json'),JSON.stringify({version:m.version,passed:true,apkReadyPredicate:ready,slots,continuousPoseKeys:true,backFaceOccluded:true,errors,androidDevice:false},null,2));
 console.log('PASS APK启动握手、原三canvas、三造型、连续姿态缓存、背面遮挡、96px上限、三池零脚本错误');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
