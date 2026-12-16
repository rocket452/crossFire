// Volt with Lightning Bolts (magazine) and Thunder Punch equipped shows an energy bar for each ability at once.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..','dist'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
const server=http.createServer((q,r)=>{if(q.url.startsWith('/__t')){r.setHeader('content-type','text/html');return r.end('<!doctype html><link rel="stylesheet" href="/liberation.css"><div id="v"></div>');}
 fs.readFile(path.join(root,decodeURIComponent(q.url.split('?')[0])),(e,d)=>{if(e){r.statusCode=404;return r.end();}r.setHeader('content-type',types[path.extname(q.url.split('?')[0])]||'application/octet-stream');r.end(d);});});
(async()=>{
 await new Promise(r=>server.listen(0,r));const browser=await chromium.launch(),page=await browser.newPage();
 await page.goto('http://127.0.0.1:'+server.address().port+'/__t');
 const out=await page.evaluate(async()=>{
  const m=await import('/action-bar.js'),bar=new m.ActionBar(document.getElementById('v'));
  const vis=()=>[...bar.resource.querySelectorAll('.ab-res2')].filter(e=>!e.hidden).map(e=>e.textContent.replace(/\s+/g,' ').trim());
  bar.update('volt',{value:80,max:100,second:[{name:'AMMO',value:12,max:30,color:'#ffd34d'},{name:'THUNDER PUNCH',value:0,max:100,color:'#8fe7ff'}]});
  const both=vis();
  bar.update('volt',{value:80,max:100,second:[{name:'THUNDER PUNCH',value:60,max:100,color:'#8fe7ff'}]});
  const one=vis();bar.update('volt',{value:80,max:100});return{both,one,none:vis()};});
 console.log(JSON.stringify(out));
 assert.equal(out.both.length,2);assert(/AMMO/.test(out.both[0])&&/THUNDER PUNCH/.test(out.both[1]));assert.equal(out.one.length,1);assert(/60 \/ 100/.test(out.one[0]));assert.equal(out.none.length,0);
 await browser.close();server.close();console.log('PASS action bar shows a bar for each equipped ability');
})().catch(e=>{console.error(e);process.exit(1);});
