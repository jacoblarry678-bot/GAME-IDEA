const http=require('http'),fs=require('fs'),path=require('path');
const root=__dirname;const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.glb':'model/gltf-binary','.fbx':'application/octet-stream'};
http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
if(p.startsWith('/three/'))p='/node_modules/three/'+p.slice(7);
const f=path.join(root,p);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();console.log('404',p);return;}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});r.end(d);});
}).listen(8765,()=>console.log('up'));
