const {chromium}=require('playwright');const {spawn}=require('child_process');const fs=require('fs');
(async()=>{const W=1280,H=720;
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:W,height:H}});p.on('pageerror',e=>console.log('E:',e.message));
await p.goto(`http://localhost:8765/film2.html?w=${W}&h=${H}`);await p.waitForFunction(()=>window.READY,null,{timeout:180000});
const total=await p.evaluate(()=>TOTAL);
const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','slow','-crf','18','-pix_fmt','yuv420p','/tmp/render/video2.mp4'],{stdio:['pipe','inherit','inherit']});
const t0=Date.now();
for(let i=0;i<total;i++){await p.evaluate(n=>renderTo(n),i);const u=await p.evaluate(()=>grab(0.95));
 if(!ff.stdin.write(Buffer.from(u.split(',')[1],'base64')))await new Promise(r=>ff.stdin.once('drain',r));
 if(i%60===0)console.log(i,'/',total,((Date.now()-t0)/1000).toFixed(0)+'s');}
fs.writeFileSync('/tmp/render/events2.json',JSON.stringify(await p.evaluate(()=>EVENTS)));
ff.stdin.end();await new Promise(r=>ff.on('close',r));await b.close();console.log('done',((Date.now()-t0)/1000).toFixed(0)+'s');})();
