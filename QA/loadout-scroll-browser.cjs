// The full loadout screen keeps its scroll position when an ability is picked or opened (it used to jump back to the top).
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..','dist'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'};
const server=http.createServer((q,r)=>{if(q.url.startsWith('/__t')){r.setHeader('content-type','text/html');return r.end('<!doctype html><link rel="stylesheet" href="/loadout.css"><body>');}
 fs.readFile(path.join(root,decodeURIComponent(q.url.split('?')[0])),(e,d)=>{if(e){r.statusCode=404;return r.end();}r.setHeader('content-type',types[path.extname(q.url.split('?')[0])]||'application/octet-stream');r.end(d);});});
(async()=>{
 await new Promise(r=>server.listen(0,r));const browser=await chromium.launch(),page=await browser.newPage({viewport:{width:900,height:380}});
 await page.goto('http://127.0.0.1:'+server.address().port+'/__t');
 const out=await page.evaluate(async()=>{
  const ui=await import('/loadout-ui.js'),st=await import('/loadout-store.js');
  const store=new st.LoadoutStore();store.awardPoints(st.UNLOCK_PRICE*5);
  const screen=new ui.LoadoutScreen({store,inputMode:'keyboard',onDeploy:()=>{}});
  screen.open('volt');screen.stage='build';screen.tab=screen.tabs[0];screen.render();
  const res={tab:screen.tab};
  const panel=()=>screen.dialog.querySelector('.loadout-panel');
  panel().scrollTop=140;res.max=panel().scrollHeight-panel().clientHeight;res.before=panel().scrollTop;
  const row=screen.dialog.querySelector('[data-open]');if(row)row.click();
  res.afterOpen=panel().scrollTop;
  const opt=screen.dialog.querySelector('[data-pick],[data-basic],[data-ultimate],[data-variant]');if(opt){opt.click();}
  res.afterPick=panel().scrollTop;
  screen.gotoTab(screen.tabs[1]||screen.tab);res.afterTab=panel().scrollTop;
  return res;});
 console.log(JSON.stringify(out));
 assert(out.max>60,'the panel scrolls in this viewport');assert(out.before>0);assert.equal(out.afterOpen,out.before,'opening a row keeps the scroll position');assert.equal(out.afterPick,out.before,'picking keeps the scroll position');assert.equal(out.afterTab,0,'a different step starts at the top');
 await browser.close();server.close();console.log('PASS loadout scroll position is kept');
})().catch(e=>{console.error(e);process.exit(1);});
