// Combat Testing with the Luxmancer: selectable in the hero dropdown, spawned at the hero start, enemies target it,
// "Play / Watch" hands it to the player, it walks (W) and its Sunlance (held F) damages the enemy. Needs the private
// Luxmancer runtime asset and a static server for dist/ on 127.0.0.1:8765.
const {chromium}=require('/opt/codex/cua_node/lib/node_modules/playwright-core'),fs=require('fs'),assert=require('assert/strict');
const hook=`window.luxAim=()=>{const t=testingArena.titan;t.stunRemaining=1e9;const a=t.aimPoint(),l=lux.root.position;lux.player.yaw=Math.atan2(a.x-l.x,a.z-l.z);};
window.luxQA=()=>({enabled:lux?.enabled,active:lux?.active,visible:lux?.root.visible,z:lux?.root.position.z,controlled:controlledHero()===lux,roster:roster.active,
 targeted:testingArena.heroUnits().some(u=>u.entity===lux),health:testingArena.getTarget()?.combatUnit?.health,energy:lux?.energy});`;
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const p=await browser.newPage({viewport:{width:1100,height:720}});p.setDefaultTimeout(120000);const errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/404|Failed to load resource/.test(m.text()))errors.push(m.text());});
  await p.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('dist/battle.js','utf8')+'\n'+hook}));
  await p.goto('http://127.0.0.1:8765/?scene=testing&enemy=titan-06');await p.waitForFunction(()=>window.battleDiagnostics?.().loaded&&window.luxQA);
  await p.selectOption('#test-hero','lux');await p.locator('#test-spawn').click();await p.waitForTimeout(1000);
  let s=await p.evaluate(()=>luxQA());assert.deepEqual(s.roster,['lux']);assert(s.enabled&&s.visible&&s.targeted&&!s.active,'spawned, targeted, not yet controlled');
  await p.locator('#test-play').click();await p.waitForTimeout(800);s=await p.evaluate(()=>luxQA());assert(s.active&&s.controlled,'player controls the Luxmancer');
  const z0=s.z;await p.keyboard.down('KeyW');await p.waitForTimeout(7000);await p.keyboard.up('KeyW');s=await p.evaluate(()=>luxQA());assert(z0-s.z>20,'walks towards the enemy ('+(z0-s.z).toFixed(1)+' m)');
  // Hold the Titan still and aim the Luxmancer's view at its chest so the check measures the Sunlance, not the duel.
  await p.evaluate(()=>luxAim());
  const hp=(await p.evaluate(()=>luxQA())).health;await p.keyboard.down('KeyF');await p.waitForTimeout(4000);await p.keyboard.up('KeyF');s=await p.evaluate(()=>luxQA());
  assert(s.health<hp,'Sunlance damages the Titan ('+hp+' -> '+s.health+')');assert(s.energy<100,'Sunlance spends Solar Energy');
  assert.deepEqual(errors,[]);console.log('PASS Combat Testing Luxmancer: select, spawn, targeted, player control, walk, Sunlance damage, no browser errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
