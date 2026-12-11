// Pyroclast's Heat bar in a real browser (Playwright + Chromium). It uses the boss health HUD markup copied from index.html on a small
// synthetic page, not the game, so it runs without the private assets. Checks: the row goes inside the existing boss HUD without
// touching its health label or bar, the three looks (normal, low, burned out), the accessible values, no churn when nothing changes,
// and hide() removing it. Run: node QA/pyroclast-heat-hud-browser.cjs   (set SHOTS=/some/dir to also save screenshots)
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'../dist');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const hud=/<div class="boss-health-hud"[\s\S]*?<\/div><\/div>/.exec(html);assert(hud,'the boss HUD markup is in index.html');
const PAGE=`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/battle.css"><body><div class="viewer" style="position:relative;height:200px;width:900px">${hud[0]}</div>
<script type="module">
 const {PyroclastHeatHud}=await import('/pyroclast-heat-hud.js');const {PyroclastDuel,DUEL}=await import('/pyroclast-duel.js');
 window.hud=new PyroclastHeatHud();window.duel=new PyroclastDuel(DUEL);window.ready=true;
</script>`;
const server=http.createServer((q,r)=>{const url=q.url.split('?')[0];
 if(url==='/__t'){r.setHeader('content-type','text/html');return r.end(PAGE);}
 fs.readFile(path.join(root,decodeURIComponent(url)),(e,d)=>{if(e){r.statusCode=404;return r.end();}r.setHeader('content-type',url.endsWith('.js')?'text/javascript':url.endsWith('.css')?'text/css':'application/octet-stream');r.end(d);});});
(async()=>{
 await new Promise(res=>server.listen(0,res));const port=server.address().port;
 const br=await chromium.launch(),shots=process.env.SHOTS,p=await br.newPage({viewport:{width:960,height:240}}),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(`http://localhost:${port}/__t`);await p.waitForFunction(()=>window.ready);
 const label=()=>p.locator('.boss-heat').first().innerText(),bar=()=>p.evaluate(()=>{const b=document.querySelector('.boss-heat>div:last-child>span');return{w:b.style.width,bg:b.style.background};});
 const healthBefore=await p.evaluate(()=>document.querySelector('.boss-health-hud>div:first-child').outerHTML+document.getElementById('boss-hp-meter').outerHTML);
 // full
 await p.evaluate(()=>hud.update(duel));
 assert.equal(await p.locator('.boss-health-hud .boss-heat').count(),1,'one Heat row inside the boss HUD');
 assert.match(await label(),/HEAT\s*100%/);assert.equal((await bar()).w,'100%');assert.equal(await p.getAttribute('.boss-heat','aria-valuenow'),'100');
 assert.equal(await p.evaluate(()=>document.querySelector('.boss-health-hud>div:first-child').outerHTML+document.getElementById('boss-hp-meter').outerHTML),healthBefore,'the health label and bar are untouched');
 if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,'heat-full.png')});}
 // partial, then low
 await p.evaluate(()=>{duel.heat=60;hud.update(duel);});assert.match(await label(),/60%/);assert.equal((await bar()).w,'60%');const normalColor=(await bar()).bg;
 await p.evaluate(()=>{duel.heat=12;hud.update(duel);});assert.match(await label(),/12%/);assert.notEqual((await bar()).bg,normalColor,'low Heat looks different');
 if(shots)await p.screenshot({path:path.join(shots,'heat-low.png')});
 // burned out
 await p.evaluate(()=>{duel.startBurnout();hud.update(duel);});assert.match(await label(),/BURNED OUT/);assert.equal((await bar()).w,'100%');assert.equal(await p.getAttribute('.boss-heat','aria-valuetext'),'Burned out');
 if(shots)await p.screenshot({path:path.join(shots,'heat-burned-out.png')});
 // no churn: an unchanged state does not touch the DOM
 const touched=await p.evaluate(()=>{const row=document.querySelector('.boss-heat');let n=0;const o=new MutationObserver(m=>{n+=m.length;});o.observe(row,{subtree:true,attributes:true,childList:true,characterData:true});for(let i=0;i<50;i++)hud.update(duel);return new Promise(r=>setTimeout(()=>{o.disconnect();r(n);},50));});
 assert.equal(touched,0,'50 identical updates change nothing');
 // reignited, then hidden
 await p.evaluate(()=>{duel.endBurnout();hud.update(duel);});assert.match(await label(),/40%/);
 await p.evaluate(()=>hud.hide());assert.equal(await p.locator('.boss-heat').count(),0,'hide removes the row');
 await p.evaluate(()=>hud.update(duel));assert.equal(await p.locator('.boss-heat').count(),1,'and it comes back');
 // narrow screens: the row fits inside the HUD
 await p.setViewportSize({width:390,height:240});const fit=await p.evaluate(()=>{const h=document.querySelector('.boss-health-hud').getBoundingClientRect(),r=document.querySelector('.boss-heat').getBoundingClientRect();return r.left>=h.left-1&&r.right<=h.right+1;});assert(fit,'fits on a phone-width screen');
 assert.deepEqual(errs,[]);
 await br.close();server.close();console.log('PASS pyroclast heat hud (browser)');
})().catch(e=>{console.error(e);process.exit(1);});
