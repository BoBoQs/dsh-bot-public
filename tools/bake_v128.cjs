// Cache geometry only, never UI text, credentials, or rendered backgrounds.
const fs=require('fs'),path=require('path'),zlib=require('zlib');
const root=path.resolve(__dirname,'..'),scope={performance,console,Float32Array,Uint8Array,Math};scope.window=scope;
new Function('window',fs.readFileSync(path.join(root,'source/materials/prism-v128.1-reference.js'),'utf8'))(scope);
const api=scope.PrismLiquid.diagnostics,models=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const output={},summary=[];let bytes=0;
for(const model of models){
 const H=Math.min(model.w,model.h),scale=Math.min(H*.16,model.radius*.82)/(H*.16);
 const g=api.geometryOptions({w:model.w,h:model.h},{refractionStrength:1.08,elevationRatio:.18*scale,cornerRatio:model.radius/model.h,thicknessRatio:.14*scale,crownRatio:.012*scale,rearCrownRatio:.045*scale});
 const key=JSON.stringify(g);if(output[key])continue;
 const t=performance.now(),p={edge:api.buildEdgeTransport(g),receiver:api.buildReceiverLight(g)};
 const pack=rows=>{const values=[];for(const q of rows){values.push(q.x,q.y,q.wr||0,q.wi||0,...(q.env||[0,0,1]),q.absorption||0,q.i??-1,q.full?1:0,q.paths.length);for(const r of q.paths)values.push(r.dx,r.dy,r.w);}
  const a=new Float32Array(values);return Buffer.from(a.buffer).toString('base64');};
 // The reference itself builds half the centrally symmetric edge transport.
 const half=[];for(let y=0;y<p.edge.H;y++)half.push(...p.edge.records.slice(y*p.edge.W,y*p.edge.W+p.edge.W/2));
 const packed={receiver:p.receiver,edge:{...p.edge,records:undefined},edgeOnly:true,packedPrecision:32,edgePacked:pack(half)};
 const json=JSON.stringify(packed,(_k,v)=>v instanceof Float32Array?{f32:Buffer.from(v.buffer,v.byteOffset,v.byteLength).toString('base64')}:v);
 const data=zlib.deflateSync(Buffer.from(json),{level:9}).toString('base64');
 if(bytes+data.length>4800000){console.log('SKIP encoded-budget',model);continue;}
 output[key]=data;bytes+=data.length;summary.push({model,encodedBytes:data.length,buildMs:performance.now()-t,edgeRecords:p.edge.records.length});
 console.log('BAKED',JSON.stringify(summary.at(-1)));
 fs.writeFileSync(path.join(root,'source/materials/prism-v128-baked.json'),JSON.stringify(output));
 fs.writeFileSync(path.join(root,'docs/prism-v128-baked94.json'),JSON.stringify({models:summary,encodedBytes:bytes,source:'V128.1 geometry; Float32 transport precision and source central symmetry; no scene pixels',android:false},null,2));
}
fs.writeFileSync(path.join(root,'source/materials/prism-v128-baked.json'),JSON.stringify(output));
fs.writeFileSync(path.join(root,'docs/prism-v128-baked94.json'),JSON.stringify({models:summary,encodedBytes:bytes,source:'V128.1 reference shoulder proportions and strength 1.08; Float32 edge transport with central symmetry; scene-independent cache',android:false},null,2));
