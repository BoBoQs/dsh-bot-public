// Deterministic physical model equivalence; no DOM mocks used as FPS evidence.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const current=fs.readFileSync(path.join(root,manifest.frontend),'utf8');
const before=fs.readFileSync(process.env.DSH_BASELINE_HTML,'utf8');
const fn=(s,n)=>{const m=s.match(new RegExp('^    function '+n+'\\([^\\n]*\\)[^\\n]*\\{[\\s\\S]*?^    \\}','m'));assert(m,n);return m[0]};
function model(s){
 const c=vm.createContext({});let declarations='const clamp01=x=>Math.max(0,Math.min(1,x)),lerpValue=(a,b,t)=>a+(b-a)*t;';
 for(const n of ['P6_DAUGHTER_MASS_RATIO','P16_PINCH_STRENGTH','P16_MIN_RUPTURE_TRANSFER','P16_RUPTURE_NECK_RADIUS'])declarations+=s.match(new RegExp('const '+n+' = [^;]+;'))[0];
 if(s.includes('const p17SagBasis'))declarations+=s.slice(s.indexOf('    const p17SagBasis'),s.indexOf('    function p17LowerArcs'));
 for(const n of ['smoothRange','rangeProgress','p16CapsuleArea','p17LowerArcs','p17ArcArea','p16RawLiquidState','springStep'])declarations+=fn(s,n)+'\n';
 vm.runInContext(declarations,c);return code=>vm.runInContext(code,c);
}
const a=model(before),b=model(current);let maxArcDifference=0,maxStateDifference=0;
for(let i=0;i<600;i++){
 const args=[10+i%60,.28+(i%30)/7,2+i%22,(i%19)/5,3+i%40,(i*97%599)/599];
 const left=a(`p17LowerArcs(${args.join(',')})`),right=b(`p17LowerArcs(${args.join(',')})`);
 for(let j=0;j<3;j++)for(let k=0;k<8;k++)maxArcDifference=Math.max(maxArcDifference,Math.abs(left[j][k]-right[j][k]));
 const g={dropletWidth:44+i%140,sourceHeight:24+i%22,sourceTop:30+i%27};
 const x=a(`p16RawLiquidState(${i/599},${JSON.stringify(g)})`),y=b(`p16RawLiquidState(${i/599},${JSON.stringify(g)})`);
 for(const key of Object.keys(x))if(typeof x[key]==='number')maxStateDifference=Math.max(maxStateDifference,Math.abs(x[key]-y[key]));else assert.equal(x[key],y[key]);
}
assert(maxArcDifference<1e-10);assert(maxStateDifference<1e-9);
for(const [k,d] of [[.24,.67],[.20,.72],[.27,.62]]){
 const simulate=hz=>b(`(()=>{let x=.1,v=.07;for(let i=0;i<${hz};i++)[x,v]=springStep(x,v,.8,${k},${d},${60/hz});return [x,v]})()`);
 const reference=simulate(60);for(const hz of [120,180])simulate(hz).forEach((x,i)=>assert(Math.abs(x-reference[i])<1e-10));
 const old=a(`springStep(.1,.07,.8,${k},${d},1)`),now=b(`springStep(.1,.07,.8,${k},${d},1)`);now.forEach((x,i)=>assert(Math.abs(x-old[i])<1e-12));
}
const report={version:manifest.version,checks:6,passed:true,samples:600,maxArcDifference,maxStateDifference,refreshRates:[60,120,180],androidDevice:false};
fs.writeFileSync(path.join(root,'docs/performance-contracts.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
