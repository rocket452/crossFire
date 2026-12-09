// The mission-loss report: the victory breakdown plus the death penalty and the points kept.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..','dist');
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return;}r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':'text/html'});r.end(d);});});
srv.listen(0,async()=>{const port=srv.address().port;const b=await chromium.launch();const p=await b.newPage();
 await p.goto(`http://localhost:${port}/pause-menu.html`).catch(()=>{});await p.setContent('<body><div class="viewer"></div></body>');
 const out=await p.evaluate(async port=>{const {MissionReport,scoreMission}=await import(`http://localhost:${port}/mission-report.js`);
  const r=scoreMission({seconds:300,kills:12,damageDealt:5000,damageTaken:900});const kept=Math.round(r.total*.25);r.defeat={penalty:.75,kept,lost:r.total-kept};
  const rep=new MissionReport({host:document.querySelector('.viewer')});let restarted=false;rep.show(r,{onRestart:()=>restarted=true});
  document.querySelector('[data-restart]').click();
  return {text:document.querySelector('dialog').innerText,restarted,quit:!!document.querySelector('[data-quit]'),total:r.total,kept};},port);
 const ok=/Mission failed/.test(out.text)&&/Death penalty/.test(out.text)&&/Points kept/.test(out.text)&&/Enemies defeated/.test(out.text)&&/Completion time/.test(out.text)&&out.restarted&&out.quit&&out.text.includes(out.kept.toLocaleString());
 console.log(ok?'PASS defeat report matches the victory detail with the death penalty':'FAIL '+JSON.stringify(out));await b.close();srv.close();process.exit(ok?0:1);});
