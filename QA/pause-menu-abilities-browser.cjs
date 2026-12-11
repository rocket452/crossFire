// Pause menu: the live action bar is docked inside the dialog, visible and hoverable (tooltip shows); it returns to its home on resume.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'../dist');
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(q.url.startsWith('/__t')){r.setHeader('content-type','text/html');return r.end('<!doctype html><link rel="stylesheet" href="/liberation.css"><link rel="stylesheet" href="/battle.css"><body><div class="viewer" style="position:relative;height:600px"></div>');}
 fs.readFile(f,(e,d)=>{if(e){r.statusCode=404;return r.end();}r.setHeader('content-type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'application/octet-stream');r.end(d);});}).listen(0);
(async()=>{const br=await chromium.launch();const p=await br.newPage({viewport:{width:1000,height:700}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:'+srv.address().port+'/__t');
const tag=fs.readFileSync(path.join(root,'battle.js'),'utf8').match(/pause-menu\.js\?v=([^']+)/)[1];
assert(!/KeyP/.test(fs.readFileSync(path.join(root,'battle.js'),'utf8')),'no P key handler');
await p.evaluate(async t=>{const {PauseMenu}=await import('/pause-menu.js?v=r227x'+t);const {ActionBar}=await import('/action-bar.js?v=r227x'+t);
 const bar=new ActionBar(document.querySelector('.viewer'));bar.update('lux',{value:50,max:100});window.bar=bar;window.m=new PauseMenu({actionBar:()=>bar});window.m.open();},tag);
assert.equal(await p.evaluate(()=>bar.el.parentNode===m.dialog),true,'bar docked in the dialog');
assert.equal(await p.evaluate(()=>document.querySelectorAll('.pa-slot,.pause-abilities').length),0,'no separate ability panel');
await p.hover('.action-bar .ab-slot:nth-child(5)');
const tip=await p.evaluate(()=>getComputedStyle(document.querySelectorAll('.action-bar .ab-slot')[4].querySelector('.ab-tip')).display);assert.equal(tip,'block','tooltip visible on hover');
await p.evaluate(()=>m.close());assert.equal(await p.evaluate(()=>bar.el.parentNode===document.querySelector('.viewer')),true,'bar returns after resume');
assert.deepEqual(errs,[]);console.log('PASS action bar stays visible and hoverable inside the pause menu and returns on resume');await br.close();srv.close();})().catch(e=>{console.error(e);process.exit(1);});
