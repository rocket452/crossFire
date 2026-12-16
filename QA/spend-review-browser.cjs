// Pre-mission equipped-abilities review and the post-mission spend flow, driven in a real browser.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..','dist'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));
 if(q.url.startsWith('/__t')){r.setHeader('content-type','text/html');return r.end('<!doctype html><link rel="stylesheet" href="/loadout.css"><body>');}
 fs.readFile(f,(e,d)=>{if(e){r.statusCode=404;return r.end();}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');r.end(d);});});
(async()=>{
 await new Promise(r=>server.listen(0,r));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch(),page=await browser.newPage({viewport:{width:1280,height:720}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/__t');
 const out=await page.evaluate(async()=>{
  const ui=await import('/loadout-ui.js'),st=await import('/loadout-store.js');
  const store=new st.LoadoutStore();store.awardPoints(st.UNLOCK_PRICE*3);
  let deployed=0,done=0;
  const screen=new ui.LoadoutScreen({store,inputMode:'keyboard',onDeploy:()=>deployed++,mission:1});
  const q=s=>screen.dialog.querySelector(s);const res={};
  screen.open('volt');
  res.reviewStage=screen.stage;res.reviewCards=screen.dialog.querySelectorAll('.ql-card.is-review').length;
  res.reviewHasPoints=/points/.test(screen.dialog.textContent);res.reviewChoices=screen.dialog.querySelectorAll('[data-choice]').length;
  res.reviewText=screen.dialog.querySelector('.ql-card').textContent;
  q('[data-change]').click();res.changeStage=screen.stage;q('[data-back]').click();res.backToReview=screen.stage;
  q('[data-deploy]').click();res.deployed=deployed;
  screen.openSpend('volt',()=>done++);
  res.spendStage=screen.stage;res.spendHead=q('.ql-head span').textContent;res.spendSkip=!!q('[data-quick-skip]');res.spendBtn=q('[data-deploy]').textContent.trim();
  res.spendChoices=screen.dialog.querySelectorAll('[data-choice]').length;
  q('[data-deploy]').click();res.done=done;res.deployedAfter=deployed;
  return res;});
 console.log(JSON.stringify(out));
 assert.equal(out.reviewStage,'review');assert(out.reviewCards>=3);assert(!out.reviewHasPoints);assert.equal(out.reviewChoices,0);
 assert.equal(out.changeStage,'quick');assert.equal(out.backToReview,'review');assert.equal(out.deployed,1);
 assert.equal(out.spendStage,'quick');assert(/Spend/.test(out.spendHead));assert(!out.spendSkip);assert(/Done/.test(out.spendBtn));assert(out.spendChoices>0);
 assert.equal(out.done,1);assert.equal(out.deployedAfter,1);
 await page.evaluate(async()=>{const ui=await import('/loadout-ui.js'),st=await import('/loadout-store.js');
  window.s=new ui.LoadoutScreen({store:new st.LoadoutStore(),inputMode:'keyboard',onDeploy(){},mission:1});window.s.open('lux');});
 const btn=await page.evaluate(async()=>{const m=await import('/mission-report.js');let n=0;const rep=new m.MissionReport();
  const r={grade:'A',total:100,points:{clear:1,kills:1,speed:1,care:1},kills:1,seconds:60,damageTaken:0,damageDealt:5,wallet:100,banked:100};
  const d=rep.show(r,{onSpend:()=>n++});const b=d.querySelector('[data-spend]');b.click();const none=m&&new m.MissionReport().show(r).querySelector('[data-spend]');return {text:b.textContent,n,none:!!none};});
 assert.equal(btn.text,'Spend Mission Points');assert.equal(btn.n,1);assert.equal(btn.none,false);
 await page.screenshot({path:process.env.SHOT||'/tmp/claude-0/s/037972742371/scratchpad/review.png'});
 assert.deepEqual(errors,[]);
 await browser.close();server.close();console.log('PASS review screen, change/back, spend mode, done callback');
})().catch(e=>{console.error(e);process.exit(1);});
