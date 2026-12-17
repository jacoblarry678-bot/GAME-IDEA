// usage: node stills.cjs w h t1 t2 ...
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const [w,h,...ts]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:+w,height:+h}});
p.on('pageerror',e=>console.log('E:',e.message));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log('C:',m.text().slice(0,200))});
await p.goto(`http://localhost:8765/film2.html?w=${w}&h=${h}`);await p.waitForFunction(()=>window.READY,null,{timeout:180000});
console.log(JSON.stringify(await p.evaluate(()=>window.STATS)));
for(const t of ts){const t0=Date.now();await p.evaluate(n=>renderTo(n),Math.round(+t*30));const u=await p.evaluate(()=>grab(0.9));fs.writeFileSync(`/tmp/render/p2_${t}.jpg`,Buffer.from(u.split(',')[1],'base64'));console.log('t',t,Date.now()-t0,'ms');}
const evs=await p.evaluate(()=>EVENTS);console.log('events',evs.length, JSON.stringify(evs.slice(0,10)));
const t0=Date.now();for(let i=0;i<5;i++){await p.evaluate(()=>renderTo(0));} 
await b.close();})();
