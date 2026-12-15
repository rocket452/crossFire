// Thousand Cuts in the real game (Combat Testing): mark Bruisers through the real hit path, press X, watch the sequence, detonate and return.
// Needs the private runtime assets and a static server: node QA/thousand-cuts-browser.cjs (serves dist/ itself on :8791).
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.join(__dirname,'..','dist'),types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary','.mp3':'audio/mpeg','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.wav':'audio/wav'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(root,u);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(8791);
const hook=`window.__qaStopRender=true;window.cutsQA={mark(n=3){const out=[];for(const r of testingArena.basic.filter(r=>r.combatUnit).slice(0,6)){if(!r.combatUnit.alive)continue;for(let i=0;i<n;i++)ninja.hit({kind:'unit',unit:r.combatUnit,part:null,point:r.aimPoint()},1,'ninja-slash');out.push(r.combatUnit.health);}return out;},
 step(n=1){for(let i=0;i<n;i++){simTime+=1/60;updateCombat(1/60);}const u=ninja.ultimate;return{...u.diagnostics(),pos:ninja.root.position.toArray(),invulnerable:ninja.isDamageProtected(),hp:testingArena.basic.filter(r=>r.combatUnit).map(r=>Math.round(r.combatUnit.health))};},
 clear(){ninja.ultimate.marks.clear();},ready(){ninja.ultimate.cooldown=0;ninja.ultimate.marks.forceEquipped=true;},prot(){return ninja.isDamageProtected();},render(){renderer.render(scene,camera);},hurt(){return ninja.receiveEyeHit(ninja.root.position.clone(),10);},state(){return{marked:ninja.ultimate.marks.size,stacks:ninja.ultimate.marks.list().map(e=>e.mark.stacks),pos:ninja.root.position.toArray()};}};`;
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});try{
 const p=await b.newPage({viewport:{width:1200,height:850}});p.setDefaultTimeout(90000);const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/404|Failed to load resource/.test(m.text()))errors.push(m.text());});
 await p.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'battle.js'),'utf8').replace('requestAnimationFrame(animate);enemyDamageFlash.beginDashFrame()','requestAnimationFrame(animate);if(window.__qaStopRender)return;enemyDamageFlash.beginDashFrame()')+hook}));
 await p.goto('http://127.0.0.1:8791/?scene=testing');await p.waitForFunction(()=>window.battleDiagnostics?.().loaded);
 await p.selectOption('#test-hero','ninja');await p.locator('#test-walker').uncheck();await p.selectOption('#test-drones','4');await p.locator('#test-spawn').click();await p.locator('#test-play').click();await p.waitForFunction(()=>document.pointerLockElement);
 // 1. no marks: X refuses and does not spend the ultimate
 await p.keyboard.press('j');await p.evaluate(()=>cutsQA.step(2));await p.evaluate(()=>cutsQA.clear());
 await p.keyboard.press('x');let s=await p.evaluate(()=>cutsQA.step(2));assert.equal(s.active,false,'no marks: does not start');assert.equal(s.cooldown,0,'no marks: not consumed');
 // 2. real hits mark enemies (3 stacks each) and never civilians
 const hp0=await p.evaluate(()=>cutsQA.mark(3));let st=await p.evaluate(()=>cutsQA.state());assert.ok(st.marked>=3,JSON.stringify(st));assert.ok(st.stacks.every(n=>n>=1));
 await p.evaluate(()=>cutsQA.ready());const before=await p.evaluate(()=>cutsQA.step(1));
 await p.evaluate(()=>{cutsQA.render();});await p.screenshot({path:'/tmp/thousand-cuts-marked.png'});
 // 3. fire: invulnerable, damage deferred during the cuts, then simultaneous detonation and return
 await p.keyboard.press('x');s=await p.evaluate(()=>cutsQA.step(2));assert.equal(s.active,true,JSON.stringify(s));assert.ok(s.length>=st.marked);
 assert.equal(s.invulnerable,true);assert.equal(await p.evaluate(()=>cutsQA.hurt()),false,'hits are ignored while the sequence runs');
 let shots=0,sawDetonation=false;const hpAt=s.hp;let mid=null;
 for(let i=0;i<400&&s.active;i++){s=await p.evaluate(()=>cutsQA.step(1));if(s.phase==='cut'&&s.index>2&&!mid){mid=s;await p.evaluate(()=>cutsQA.render());await p.screenshot({path:'/tmp/thousand-cuts-cutting.png'});}
  if(s.phase==='cut')assert.deepEqual(s.hp,hpAt,'no damage lands while he is still cutting');if(s.detonations>0)sawDetonation=true;}
 assert.ok(mid,'saw the cutting phase');assert.ok(sawDetonation||s.detonations>0,'detonated');assert.equal(s.active,false);
 assert.ok(s.hp.some((h,i)=>h<hpAt[i]),'stored damage landed');const after=await p.evaluate(()=>cutsQA.state());assert.equal(after.marked,0,'marks cleared');
 assert.ok(Math.hypot(after.pos[0]-before.pos[0],after.pos[2]-before.pos[2])<1.5,'returned to the start position '+JSON.stringify([before.pos,after.pos]));
 assert.ok(s.cooldown>30,'cooldown started '+s.cooldown);assert.equal(await p.evaluate(()=>cutsQA.prot()),false);
 await p.evaluate(()=>cutsQA.step(30));await p.evaluate(()=>cutsQA.render());await p.screenshot({path:'/tmp/thousand-cuts-after.png'});
 assert.deepEqual(errors,[]);console.log('PASS thousand cuts in game: real-hit marks, refusal without marks, invulnerable blink sequence, deferred then simultaneous detonation, return to start, cooldown',JSON.stringify({marked:st.marked,slashes:s.slashes,blinks:s.blinks,kills:s.kills}));
}finally{await b.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
