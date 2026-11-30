// Ragdoll knockdown in the live game (Combat Testing, Astra Ronin): for Volt, Kage and Luxmancer as the player,
// a real Ronin sword strike flings the hero, the held move key does nothing while the body tumbles and gets up,
// and control returns afterwards. Screenshots of Volt's flight in $QA_SHOTS. Needs the private character runtime.
// Needs a static server for dist/ on 127.0.0.1:$PORT (default 8765). Run: node QA/hero-ragdoll-browser.cjs
const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict');
const shots=process.env.QA_SHOTS||'/tmp',port=process.env.PORT||8765;
const hook=`window.ragQA={
 hero:id=>id==='volt'?runner:id==='ninja'?ninja:lux,
 enter(id){const h=this.hero(id);if(id==='lux'){if(!h.active)h.player.enter({yaw:Math.PI});}else h.enter();h.mouseLocked=true;return !!h.active;},
 place(id){const r=testingArena.ronin,h=this.hero(id);r.root.position.set(0,.1,0);r.root.rotation.set(0,0,0);r.root.updateMatrixWorld(true);r.update=()=>{};
  if(id==='lux'){h.root.position.set(0,.08,9);h.player.vertical=0;h.player.grounded=true;}else{const m=id==='ninja'?h.motion.body:h.motion;m.reset({x:0,y:.08,z:9});}},
 strike(){const r=testingArena.ronin;r.struck=new Set();r.overhead=false;r.strike({ignoreBuildings:true,damage:1});return r.diagnostics().knockdowns;},
 hold(id,on){const h=this.hero(id);if(id==='lux'){on?h.player.keys.add('KeyW'):h.player.keys.delete('KeyW');}else{on?h.keys.add('w'):h.keys.delete('w');}},
 state(id){const h=this.hero(id);return{rag:h.ragdoll.diagnostics(),root:h.root.position.toArray().map(v=>+v.toFixed(2)),active:!!h.active};},
 cam(p,l){window.__qaCam=p?{p:new THREE.Vector3(...p),l:new THREE.Vector3(...l)}:null;}};`;
const patch=src=>src.replace('effectLights?.sync(camera);','if(window.__qaCam){camera.position.copy(window.__qaCam.p);camera.lookAt(window.__qaCam.l);camera.updateMatrixWorld();}effectLights?.sync(camera);')+'\n'+hook;
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const summary={};
 try{for(const id of ['volt','ninja','lux']){
  const p=await browser.newPage({viewport:{width:960,height:620}});p.setDefaultTimeout(150000);const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/404|Failed to load resource/.test(m.text()))errors.push(m.text());});
  await p.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:patch(fs.readFileSync('dist/battle.js','utf8'))}));
  await p.goto(`http://127.0.0.1:${port}/?scene=testing&enemy=ronin&hero=${id}`);await p.waitForFunction(()=>window.battleDiagnostics?.().loaded&&window.ragQA);
  await p.locator('#test-spawn').click();await p.waitForTimeout(500);
  assert(await p.evaluate(i=>ragQA.enter(i),id),id+' is the player');await p.evaluate(i=>ragQA.place(i),id);await p.waitForTimeout(300);
  assert.equal(await p.evaluate(()=>ragQA.strike()),1,id+': the sword strike knocks the hero down');
  await p.evaluate(i=>ragQA.hold(i,true),id);
  const trail=[];let shot=0;const t0=Date.now();
  while(Date.now()-t0<20000){const s=await p.evaluate(i=>ragQA.state(i),id);trail.push(s);
   if(id==='volt'&&shot<4&&(s.rag.phase==='tumble'&&s.rag.age>.12*(shot+1)*2||s.rag.phase==='getup'&&shot<4&&s.rag.age>2)){await p.evaluate(r=>ragQA.cam([r[0]+11,3.5,r[2]-2],[r[0],1.2,r[2]]),s.root);await p.waitForTimeout(40);await p.locator('#viewport').screenshot({path:`${shots}/ragdoll-${id}-${shot++}.png`});await p.evaluate(()=>ragQA.cam(null));}
   if(!s.rag.phase)break;await p.waitForTimeout(60);}
  const last=trail.at(-1),down=trail.filter(s=>s.rag.phase);
  assert.deepEqual(last.rag.history,['tumble','rest','getup','up'],id+' phases '+last.rag.history);
  assert(Math.max(...trail.map(s=>s.rag.peak))>2.5&&last.rag.travel>6,id+' flung up and away: '+JSON.stringify(last.rag));
  // Holding forward did not steer the body: it went where it was thrown (+z, away from the Ronin), not further.
  assert(down.every(s=>Math.abs(s.root[0])<2.5),id+' no steering while down');
  const before=last.root;await p.waitForTimeout(1200);const after=(await p.evaluate(i=>ragQA.state(i),id)).root;
  const moved=Math.hypot(after[0]-before[0],after[2]-before[2]);assert(moved>1,id+' control returns after getting up (moved '+moved.toFixed(1)+' m)');
  // Immunity: a second sword hit right after getting up does not knock the hero down again (or count as one).
  await p.evaluate(i=>ragQA.place(i),id);await p.waitForTimeout(200);
  const again=await p.evaluate(i=>{const k=ragQA.strike();return{knockdowns:k,state:ragQA.state(i)};},id);
  assert(again.knockdowns===1&&!again.state.rag.phase&&again.state.rag.immunity>0,id+' immune to a second knockdown ('+JSON.stringify({k:again.knockdowns,phase:again.state.rag.phase,immunity:again.state.rag.immunity})+')');
  summary[id]={peak:Math.max(...trail.map(s=>s.rag.peak)),travel:last.rag.travel,landed:before,movedAfter:+moved.toFixed(1),immunityLeft:again.state.rag.immunity};
  assert.deepEqual(errors,[]);await p.close();}
  console.log('PASS hero ragdoll browser:',JSON.stringify(summary));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
