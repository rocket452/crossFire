// The pause menu shows the equipped loadout beside the card: hotkey, name and short description for each slot.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..','dist'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'};
const server=http.createServer((q,r)=>{if(q.url.startsWith('/__t')){r.setHeader('content-type','text/html');return r.end('<!doctype html><link rel="stylesheet" href="/battle.css"><body>');}
 fs.readFile(path.join(root,decodeURIComponent(q.url.split('?')[0])),(e,d)=>{if(e){r.statusCode=404;return r.end();}r.setHeader('content-type',types[path.extname(q.url.split('?')[0])]||'application/octet-stream');r.end(d);});});
(async()=>{
 await new Promise(r=>server.listen(0,r));const browser=await chromium.launch(),page=await browser.newPage({viewport:{width:1280,height:720}});const errs=[];page.on('pageerror',e=>errs.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/__t');
 const out=await page.evaluate(async()=>{
  const {PauseMenu}=await import('/pause-menu.js?v=loadout-1'),st=await import('/loadout-store.js?v=merge-1');
  const store=new st.LoadoutStore();
  const menu=new PauseMenu({loadout:()=>({hero:'volt',build:store.loadout('volt')})});
  menu.open();
  document.querySelector('dialog.pause-menu')?.style;const aside=document.querySelector('.pause-loadout'),box=aside?.getBoundingClientRect(),card=document.querySelector('.pause-card').getBoundingClientRect();
  const rows=[...document.querySelectorAll('.pause-loadout li')].map(li=>({key:li.querySelector('kbd')?.textContent,name:li.querySelector('b')?.textContent,text:li.querySelector('p')?.textContent}));
  const none=new PauseMenu({});none.open();
  return {rows,left:box&&box.right<=card.left+1,onScreen:box&&box.left>=0&&box.right<=innerWidth,plain:document.querySelectorAll('.pause-loadout').length};});
 console.log(JSON.stringify(out));await page.screenshot({path:process.env.SHOT||'/tmp/pl.png'});
 assert(out.rows.length>=3,'basics, ultimate shown');assert(out.rows.every(r=>r.name&&r.text),'names and descriptions');assert(out.rows.some(r=>r.key&&r.key!=='●'),'hotkeys shown');
 assert(out.left&&out.onScreen,'panel sits to the left of the menu card');assert.equal(out.plain,1,'a menu without a loadout adds no panel');assert.deepEqual(errs,[]);
 await browser.close();server.close();console.log('PASS pause menu loadout side panel');
})().catch(e=>{console.error(e);process.exit(1);});
