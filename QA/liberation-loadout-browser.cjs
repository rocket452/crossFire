// City Liberation Loadout in the real game (Chromium). Checks:
// - the new map entry loads its own mode: the briefing names it and leads to the loadout screen instead of the
//   hero picker; classic City Liberation keeps its own scene id;
// - loadout screen rules: exactly 2 basics (a third is refused with a notice), Deploy disabled while incomplete,
//   locked variants and locked passives shown with their requirements, summary updates, hero tabs;
// - deploy starts the mission with no XP, credits, shop, inventory or upgrade drafts; the HUD shows the build;
// - unselected abilities are gated in the controller and their touch buttons hidden;
// - the real damage router earns mastery for equipped abilities only; the end panel shows it and it persists;
// - Change loadout returns to the builder; Redeploy keeps the build without stacking passive handlers;
// - every City Liberation hero (Volt, Kage, Luxmancer) deploys with a default loadout; Lux's ultimate casts.
// Run with a static server for dist/ on GAME_URL (default http://localhost:8234/).
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:760}}),errors=[];
  page.setDefaultTimeout(65000);page.on('pageerror',e=>errors.push(e.message));
  // Test-only hooks: the run, and the real player damage router aimed at the nearest live enemy.
  await page.route('**/battle.js*',async route=>{
   const response=await route.fetch();
   await route.fulfill({response,body:await response.text()+`
window.liberationTest=()=>missionRaiders;
window.loadoutHit=(power,kind)=>{const unit=missionRaiders.actors.map(a=>a.combatUnit).find(u=>u?.alive&&!u.hidden&&u.shapes?.length);
 if(!unit)return -1;unit.health=unit.maxHealth=Math.max(unit.maxHealth,power*4);const shape=unit.shapes[0],point=(shape.center?.isVector3?shape.center:unit.entity.root.position).clone();
 return damageRobotHit({unit,point,part:shape.part},power,kind,true);};`});
  });
  // QA_SHOTS=<dir> saves screenshots of each screen.
  const shot=async name=>{if(process.env.QA_SHOTS)await page.screenshot({path:require('node:path').join(process.env.QA_SHOTS,'loadout-'+name+'.png')});};
  const noModal=async where=>assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('dialog[open]')].map(d=>d.className)),[],'no dialog blocks input '+where);
  const enemyReady=()=>page.waitForFunction(()=>liberationTest().actors.some(a=>a.combatUnit?.alive&&!a.combatUnit.hidden&&a.combatUnit.shapes?.length));
  const base=process.env.GAME_URL||'http://localhost:8234/';
  await page.goto(base+'?scene=city-liberation-loadout');
  await page.locator('dialog.defense-title[open] [data-title-start]').waitFor();
  assert.equal(await page.locator('#scene-select').inputValue(),'city-liberation-loadout','map entry selected');
  assert.equal(await page.locator('#scene-select option[value="city-liberation"]').count(),1,'classic City Liberation is still listed');
  await page.locator('dialog.defense-title[open] [data-title-start]').click();
  const briefing=page.locator('dialog[open]');
  await briefing.getByText('City Liberation Loadout').first().waitFor();
  assert.equal(await briefing.locator('[data-next]').textContent(),'Build loadout');
  await briefing.locator('[data-next]').click();

  // ---- loadout screen rules (fresh profile: defaults preselected, mastery 0)
  const screen=page.locator('dialog.loadout-screen[open]');await screen.waitFor();await shot('open');
  assert.equal(await page.locator('.evac-briefing [data-hero]').count(),0,'no classic hero picker');
  assert.equal(await screen.locator('[data-hero][aria-selected="true"]').getAttribute('data-hero'),'volt');
  assert.equal(await screen.locator('[data-basic]').count(),4);assert.equal(await screen.locator('[data-ultimate]').count(),2);
  assert.equal(await screen.locator('[data-count="basics"]').textContent(),'2 / 2');
  assert(await screen.locator('[data-deploy]').isEnabled(),'default build can deploy');
  await screen.locator('[data-basic="ball-lightning"]').click();
  assert.match(await screen.locator('.loadout-notice').textContent(),/Two basic abilities at most/);
  assert.equal(await screen.locator('[data-basic][aria-pressed="true"]').count(),2,'a third basic is refused');
  await screen.locator('[data-basic="welding-beam"]').click();
  assert.equal(await screen.locator('[data-count="basics"]').textContent(),'1 / 2');
  assert(await screen.locator('[data-deploy]').isDisabled(),'deploy disabled with one basic');
  await screen.locator('[data-basic="ball-lightning"]').click();
  assert(await screen.locator('[data-deploy]').isEnabled());
  assert.match(await screen.locator('.loadout-summary').textContent(),/Lightning Bolts.*Ball Lightning/);
  // Variant rows: one per selected ability; mastery II/III locked with their requirement and progress.
  assert.equal(await screen.locator('.loadout-variants').count(),3);
  const locked=screen.locator('[data-ability="lightning-beam"].is-locked');assert.equal(await locked.count(),2);
  assert.match(await locked.first().locator('.loadout-requirement').textContent(),/Unlocks at 350 Lightning Bolts mastery · 0 \/ 350/);
  // Passive slot: 8 for Volt, the two starters open, the rest locked until a random mission-point unlock.
  assert.equal(await screen.locator('[data-passive]').count(),8);assert.match(await screen.locator('[data-count="passives"]').textContent(),/1 \/ 1/);
  const lockedPassive=screen.locator('[data-passive="afterimage"]');assert(await lockedPassive.isDisabled());
  assert.match(await lockedPassive.locator('.loadout-requirement').textContent(),/at random with mission points/);
  assert.match(await screen.locator('[data-random-passive]').textContent(),/Unlock a random passive.*3,000 points · 6 locked/);
  await screen.locator('[data-passive="kinetic-recovery"]').click();
  assert.equal(await screen.locator('[data-passive="kinetic-recovery"]').getAttribute('aria-pressed'),'true','choosing a passive swaps it into the slot');
  assert.equal(await screen.locator('[data-passive="momentum-engine"]').getAttribute('aria-pressed'),'false');
  await shot('builder');
  console.log('loadout screen: slot limits, deploy validation, locked variants and passives');

  // ---- deploy Volt and check the mission
  await screen.locator('[data-deploy]').click();
  await page.waitForFunction(()=>window.liberationTest?.()?.elapsed>.15);await noModal('after deploy');
  const volt=await page.evaluate(()=>{const r=liberationTest();return{hero:r.build.hero,type:r.build.constructor.name,combat:r.combat.constructor.name,basics:r.session.loadout.basics,
   rewards:r.build.rewards.length,credits:r.build.credits,xp:r.build.xp,hud:document.querySelector('.liberation-hud')?.textContent||'',access:document.querySelector('.liberation-access')?.hidden,
   strip:document.querySelector('.loadout-strip')?.textContent,weld:r.hero.allows('welding-beam'),orb:r.hero.allows('ball-lightning'),
   weldButton:document.getElementById('runner-welder')?.hidden,legend:document.querySelector('.volt-hotkeys').innerText,orbButton:document.getElementById('runner-orb')?.hidden};});
  assert.equal(volt.hero,'volt');assert.equal(volt.type,'LoadoutBuild');assert.equal(volt.combat,'LoadoutCombat');assert.deepEqual(volt.basics,['lightning-beam','ball-lightning']);
  assert.equal(volt.rewards,0);assert.equal(volt.credits,0);assert.equal(volt.xp,0);assert.doesNotMatch(volt.hud,/credit|XP|Level/i,'no run currency in the HUD');
  assert.notEqual(volt.access,false,'no shop / inventory access');assert.match(volt.strip,/Lightning Bolts · Focused Conduction/);
  assert.doesNotMatch(volt.legend,/HOLD WELD|CIRCUIT BREAKER|THUNDER PUNCH/,'legend lists only equipped abilities');assert.match(volt.legend,/SKY STRIKE · V BALL LIGHTNING/);
  assert.equal(volt.weld,false);assert.equal(volt.orb,true);if(volt.weldButton!==undefined)assert.equal(volt.weldButton,true,'unselected ability button hidden');
  // The inventory key opens nothing and never pauses the mission.
  await shot('mission');await page.keyboard.press('i');await page.waitForTimeout(150);assert.equal(await page.locator('.liberation-panel[open]').count(),0);
  // Holding the welding key does not weld.
  await page.keyboard.down('r');await page.waitForTimeout(400);
  assert.equal(await page.evaluate(()=>liberationTest().hero.welder.active),false,'gated welding beam never starts');await page.keyboard.up('r');
  // Mastery through the real damage router: equipped abilities only.
  await enemyReady();
  const mastery=await page.evaluate(()=>{const r=liberationTest();const a=loadoutHit(300,'electric'),b=loadoutHit(300,'welding');return{a,b,m:{...r.session.mastery}};});
  assert(mastery.a>0,'the hit landed');assert(mastery.m['lightning-beam']>0,'equipped ability earns mastery');assert(!(mastery.m['welding-beam']>0),'unequipped ability earns nothing');
  // Lose the mission: the end panel shows mastery; it is saved.
  await page.evaluate(()=>{const r=liberationTest();for(let i=0;i<8;i++){r.build.safeUntil=0;r.hitHero(45);}});
  const end=page.locator('dialog.loadout-result[open]');await end.waitFor();await shot('result');
  assert.match(await end.textContent(),/Hero down/);assert.match(await end.textContent(),/Lightning Bolts · \+\d+ mastery/);
  assert.doesNotMatch(await end.textContent(),/credit|evolution/i);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('crossfire.cityLiberationLoadout')));
  assert(saved.heroes.volt.mastery['lightning-beam']>0,'mastery persisted');assert.deepEqual(saved.heroes.volt.loadout.basics,['lightning-beam','ball-lightning'],'build persisted');
  assert(!(saved.heroes.volt.mastery['welding-beam']>0)||saved.heroes.volt.mastery['welding-beam']<saved.heroes.volt.mastery['lightning-beam'],'only catch-up for unequipped');
  console.log('Volt: deployed, gated, earned and saved mastery:',JSON.stringify(saved.heroes.volt.mastery));

  // ---- Redeploy keeps the build and does not stack passives
  await end.getByRole('button',{name:'Redeploy'}).click();
  await page.waitForFunction(()=>window.liberationTest?.()?.build?.hp===120&&liberationTest().elapsed>.15&&!liberationTest().ended);
  await noModal('after redeploy');
  const again=await page.evaluate(()=>{const r=liberationTest();return{basics:r.session.loadout.basics,handlers:r.combat.handlers.length,mods:r.combat.mods.length,mastery:Object.values(r.session.mastery).reduce((a,b)=>a+b,0)};});
  assert.deepEqual(again.basics,['lightning-beam','ball-lightning']);assert.equal(again.handlers,1,'one hero handler after redeploy');assert.equal(again.mastery,0,'fresh session mastery');
  const modsFirst=again.mods;
  await page.evaluate(()=>{const r=liberationTest();for(let i=0;i<8;i++){r.build.safeUntil=0;r.hitHero(45);}});
  await page.locator('dialog.loadout-result[open]').getByRole('button',{name:'Redeploy'}).click();
  await page.waitForFunction(()=>window.liberationTest?.()?.build?.hp===120&&liberationTest().elapsed>.15&&!liberationTest().ended);
  assert.equal(await page.evaluate(()=>liberationTest().combat.mods.length),modsFirst,'passive modifiers do not stack across restarts');
  console.log('Redeploy: same build, no stacking ('+modsFirst+' modifiers)');

  // ---- Change loadout → Kage default build
  await page.evaluate(()=>{const r=liberationTest();for(let i=0;i<8;i++){r.build.safeUntil=0;r.hitHero(45);}});
  await page.locator('dialog.loadout-result[open]').getByRole('button',{name:'Change loadout'}).click();
  await screen.waitFor();assert.equal(await screen.locator('[data-hero][aria-selected="true"]').getAttribute('data-hero'),'volt','returns to the last hero');
  assert.equal(await screen.locator('[data-basic="ball-lightning"]').getAttribute('aria-pressed'),'true','saved build reloads');
  await shot('change');await screen.locator('[data-hero="ninja"]').click();
  assert.equal(await screen.locator('[data-basic]').count(),4);assert.equal(await screen.locator('[data-passive]').count(),8);
  assert.match(await screen.locator('.loadout-identity').textContent(),/./);
  await screen.locator('[data-deploy]').click();
  await page.waitForFunction(()=>window.liberationTest?.()?.build?.hero==='ninja'&&liberationTest().elapsed>.15);await enemyReady();await noModal('after Kage deploy');
  const kage=await page.evaluate(()=>{const r=liberationTest();return{basics:r.session.loadout.basics,ult:r.session.loadout.ultimate,laser:r.hero.allows('laser-star'),slash:r.hero.allows('slash'),
   arrival:r.hero.allows('shadow-arrival'),laserButton:document.getElementById('ninja-laser')?.hidden,legend:document.querySelector('.ninja-hotkeys').innerText,hit:loadoutHit(200,'kunai'),m:r.session.mastery.kunai};});
  assert.deepEqual(kage.basics,['kunai','shadow-strike','slash']);assert.equal(kage.ult,'laser-star');assert.equal(kage.laser,true);assert.equal(kage.slash,true);assert.equal(kage.arrival,false);assert.doesNotMatch(kage.legend,/TELEPORT/);assert.match(kage.legend,/KUNAI[\s\S]*LASER STAR[\s\S]*DASH/);
  if(kage.laserButton!==undefined)assert.equal(kage.laserButton,true);assert(kage.hit>0&&kage.m>0,'Kage kunai earns mastery '+JSON.stringify(kage));
  console.log('Kage: default loadout deployed, laser star and slash gated');

  // ---- Luxmancer default build; Sunfall casts on its key, Light Volley is gated
  await page.evaluate(()=>{const r=liberationTest();for(let i=0;i<8;i++){r.build.safeUntil=0;r.hitHero(45);}});
  await page.locator('dialog.loadout-result[open]').getByRole('button',{name:'Change loadout'}).click();
  await screen.waitFor();await screen.locator('[data-hero="lux"]').click();await screen.locator('[data-deploy]').click();
  await page.waitForFunction(()=>window.liberationTest?.()?.build?.hero==='lux'&&liberationTest().elapsed>.15);await noModal('after Lux deploy');
  const lux=await page.evaluate(()=>{const r=liberationTest();return{hint:document.querySelector('.lux-player .violet-keys')?.textContent,comet:r.hero.allows('comet'),sunfall:r.hero.allows('sunfall'),basics:r.session.loadout.basics};});
  assert.match(lux.hint,/Sunlance.*Sunburst.*Q Sunfall/);assert.doesNotMatch(lux.hint,/Light Volley/);assert.equal(lux.comet,false);assert.equal(lux.sunfall,true);assert.deepEqual(lux.basics,['sunlance','sunburst']);
  await page.keyboard.press('q');
  await page.waitForFunction(()=>liberationTest().combat.handlers[0].diagnostics().ultimateCooldown>0,null,{timeout:8000}).catch(async e=>{
   console.log(JSON.stringify(await page.evaluate(()=>{const r=liberationTest();return{phase:r.phase,hp:r.build.hp,hero:r.build.hero,text:document.querySelector('dialog[open]')?.textContent.slice(0,160),dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.className),energy:r.hero.energy,active:r.hero.active,diag:r.combat.handlers[0].diagnostics(),low:r.hero.lowEnergyTime};})));throw e;});
  console.log('Luxmancer: default loadout deployed, Sunfall cast:',JSON.stringify(await page.evaluate(()=>liberationTest().combat.handlers[0].diagnostics())));
  assert.deepEqual(errors,[]);
  console.log('PASS City Liberation Loadout browser flow');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
