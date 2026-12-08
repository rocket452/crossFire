// Pause menu shows the active hero's abilities and a description panel on hover; the P key no longer pauses.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'../dist');
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(q.url.startsWith('/__t')){r.setHeader('content-type','text/html');return r.end('<!doctype html><link rel="stylesheet" href="/battle.css"><link rel="stylesheet" href="/liberation.css"><body></body>');}
 fs.readFile(f,(e,d)=>{if(e){r.statusCode=404;return r.end();}r.setHeader('content-type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'application/octet-stream');r.end(d);});}).listen(0);
(async()=>{const br=await chromium.launch();const p=await br.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:'+srv.address().port+'/__t');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert(!/KeyP/.test(fs.readFileSync(path.join(root,'battle.js'),'utf8')),'no P key handler');assert(!/Pause or resume \(P\)/.test(html),'no P hint');
const out=await p.evaluate(async()=>{const {PauseMenu}=await import('/pause-menu.js?v=r166x');const m=new PauseMenu({heroId:()=>'lux'});m.open();
 const slots=[...document.querySelectorAll('.pa-slot')];const before=document.querySelector('.pa-desc').textContent;
 slots[6].dispatchEvent(new PointerEvent('pointerenter'));const after=document.querySelector('.pa-desc').textContent;
 const n=new PauseMenu({heroId:()=>null});document.querySelector('dialog').close();n.open();return{count:slots.length,before,after,none:n.dialog.querySelectorAll('.pa-slot').length};});
assert.equal(out.count,8);assert(/Hover an ability/.test(out.before));assert(/Celestial Judgment/.test(out.after)&&/Cost 75 solar/.test(out.after)&&/Cooldown 6 s/.test(out.after),out.after);assert.equal(out.none,0,'no abilities panel when the controlled hero has no bar');
assert.deepEqual(errs,[]);console.log('PASS pause menu lists the hero abilities, hover shows description with cost/cooldown; P no longer pauses');await br.close();srv.close();})().catch(e=>{console.error(e);process.exit(1);});
