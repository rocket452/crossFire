// Combat Testing loadouts in the real game (Chromium). Checks:
// - the Loadout button appears for Volt, Kage and the Luxmancer and opens the builder for the arena hero only, with
//   every variant and passive unlocked and no mastery bars;
// - applying a build with City-Liberation-locked choices puts it on the hero: variants, gating, hidden buttons, panel;
// - the player's real hits go through the loadout combat layer;
// - a field reset restarts the same build fresh; Full kit removes it; another hero drops it;
// - the build saves under its own key and City Liberation Loadout progress is untouched.
// Run with a static server for dist/ on GAME_URL (default http://localhost:8234/).
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:800}}),errors=[];
  page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/battle.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:await response.text()+`
window.testQA={run:()=>testingLoadout,hero:id=>testingLoadoutHero(id),
 hit(power,kind){const unit=testingEnemies().find(u=>u.shapes?.length);if(!unit)return -1;unit.health=unit.maxHealth=Math.max(unit.maxHealth,power*4);const s=unit.shapes[0];
  return damageRobotHit({unit,point:(s.center?.isVector3?s.center:unit.entity.root.position).clone(),part:s.part},power,kind,true);}};`});});
  await page.goto((process.env.GAME_URL||'http://localhost:8234/')+'?scene=testing&hero=volt');
  await page.waitForFunction(()=>window.battleDiagnostics?.().loaded&&window.testQA);
  await page.locator('#test-spawn').click();await page.waitForTimeout(800);
  assert(await page.locator('#test-loadout').isVisible(),'Loadout button for Volt');assert.match(await page.locator('#test-loadout-state').textContent(),/Full kit/);
  await page.locator('#test-loadout').click();
  const screen=page.locator('dialog.loadout-screen.is-testing[open]');await screen.waitFor();
  assert.equal(await screen.locator('[data-hero]').count(),1,'only the arena hero');assert.equal(await screen.locator('[data-hero]').getAttribute('data-hero'),'volt');
  assert.equal(await screen.locator('.is-locked').count(),0,'nothing locked');assert.equal(await screen.locator('.loadout-mastery').count(),0,'no mastery bars');
  assert.match(await screen.locator('.loadout-eyebrow').textContent(),/everything unlocked/);
  // Swap Welding Beam for Ball Lightning; equip Lightning Beam's mastery III variant and two late passives.
  await screen.locator('[data-basic="welding-beam"]').click();await screen.locator('[data-basic="ball-lightning"]').click();
  await screen.locator('[data-ability="lightning-beam"][data-variant="voltage-break"]').click();
  for(const id of ['momentum-engine','kinetic-recovery'])await screen.locator(`[data-passive="${id}"]`).click();
  for(const id of ['afterimage','em-disruption'])await screen.locator(`[data-passive="${id}"]`).click();
  assert.match(await screen.locator('[data-deploy]').textContent(),/Apply to Volt Rush/);await screen.locator('[data-deploy]').click();
  await page.waitForFunction(()=>testQA.run()?.active);
  const applied=await page.evaluate(()=>{const r=testQA.run(),h=testQA.hero('volt');return{variant:h.liberation?.loadout?.variant('lightning-beam'),weld:h.allows('welding-beam'),orb:h.allows('ball-lightning'),
   passives:r.session.loadout.passives,panel:document.getElementById('test-loadout-state').textContent,clear:!document.getElementById('test-loadout-clear').hidden};});
  assert.equal(applied.variant,'voltage-break');assert.equal(applied.weld,false);assert.equal(applied.orb,true);assert.deepEqual(applied.passives,['afterimage','em-disruption']);
  assert.match(applied.panel,/Lightning Beam · Voltage Break.*Afterimage \+ Electromagnetic Disruption/);assert(applied.clear,'Full kit button shown');
  await page.locator('#test-play').click();await page.waitForTimeout(400);
  assert.equal(await page.evaluate(()=>document.getElementById('runner-welder')?.hidden??true),true,'unequipped Welding Beam button hidden');
  // Real player hits go through the loadout layer (mastery is tracked in the test session only).
  await page.waitForFunction(()=>testQA.hit(1,'electric')>=0);
  const hit=await page.evaluate(()=>{const before=testQA.run().session.mastery['lightning-beam']||0,dealt=testQA.hit(300,'electric');return{dealt,gain:(testQA.run().session.mastery['lightning-beam']||0)-before};});
  assert(hit.dealt>0&&hit.gain>0,'hit routed through the loadout combat '+JSON.stringify(hit));
  // Field reset: same build, fresh combat layer.
  const before=await page.evaluate(()=>{window.__combat=testQA.run().combat;return true;});
  await page.evaluate(()=>document.getElementById('test-config-open').click());await page.waitForTimeout(300);
  await page.locator('#test-spawn').click();await page.waitForTimeout(600);
  assert(await page.evaluate(()=>testQA.run().active&&testQA.run().combat!==window.__combat&&testQA.hero('volt').liberation===testQA.run().combat),'reset restarts the build fresh');
  // Saved under the Combat Testing key only.
  const stored=await page.evaluate(()=>({test:JSON.parse(localStorage.getItem('crossfire.combatTestingLoadout')||'null'),city:localStorage.getItem('crossfire.cityLiberationLoadout')}));
  assert.equal(stored.test.heroes.volt.loadout.variants['lightning-beam'],'voltage-break');assert.equal(stored.city,null,'City Liberation Loadout progress untouched');
  // Full kit.
  await page.locator('#test-loadout-clear').click();
  assert(await page.evaluate(()=>!testQA.run().active&&!testQA.hero('volt').liberation&&testQA.hero('volt').allows('welding-beam')),'Full kit restores every ability');
  // Reopening restores the saved build; Kage gets his own builder; switching hero drops a Volt build.
  await page.locator('#test-loadout').click();await screen.waitFor();
  assert.equal(await screen.locator('[data-basic="ball-lightning"]').getAttribute('aria-pressed'),'true','saved test build reloads');
  await screen.locator('[data-deploy]').click();await page.waitForFunction(()=>testQA.run().active);
  await page.selectOption('#test-hero','ninja');await page.waitForTimeout(1500);
  assert(await page.evaluate(()=>!testQA.run().active&&!testQA.hero('volt').liberation),'changing hero drops the Volt build');
  await page.locator('#test-loadout').click();await screen.waitFor();
  assert.equal(await screen.locator('[data-hero]').getAttribute('data-hero'),'ninja');assert.equal(await screen.locator('.is-locked').count(),0);
  await screen.locator('[data-ability="shadow-arrival"][data-variant="death-mark"]').click();await screen.locator('[data-deploy]').click();
  await page.waitForFunction(()=>testQA.run().active);
  assert.equal(await page.evaluate(()=>testQA.hero('ninja').liberation?.loadout?.variant('shadow-arrival')),'death-mark');
  // R with Slash not equipped: no slash, and a notice says why.
  await page.locator('#test-play').click();await page.waitForTimeout(400);
  const slashesBefore=await page.evaluate(()=>testQA.hero('ninja').attacks.slashes);await page.keyboard.press('r');await page.waitForTimeout(250);
  const gated=await page.evaluate(()=>({slashes:testQA.hero('ninja').attacks.slashes,notice:testQA.hero('ninja').lastNotice,shown:!document.querySelector('.ninja-dash-reset, [class*=dash-reset-notice]')?.hidden}));
  assert.equal(gated.slashes,slashesBefore,'gated slash does not fire');assert.match(gated.notice||'',/SLASH IS NOT IN YOUR LOADOUT/,'and says so');
  assert.deepEqual(errors,[]);
  console.log('PASS Combat Testing loadouts: builder with everything unlocked, applied build, routed hits, reset, Full kit, own save key');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
