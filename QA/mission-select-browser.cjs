// Mission mode: opening cinematic -> Start -> mission list -> pick a mission -> hero select (then back returns to the list).
let pw;try{pw=require('playwright');}catch{pw=require('/opt/codex/cua_node/lib/node_modules/playwright-core');}
const assert=require('assert/strict');
const base=process.env.QA_URL||'http://127.0.0.1:8765/';
(async()=>{const b=await pw.chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const p=await b.newPage({viewport:{width:1280,height:800}});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(120000);
  await p.goto(base+'?scene=mission-1');
  const start=p.locator('dialog.defense-title[open] [data-title-start]');await start.waitFor({state:'visible'});
  assert.doesNotMatch(await p.locator('dialog.defense-title').innerText(),/Missions/);
  await start.click();
  const dialog=p.locator('dialog.evac-briefing[open]');await dialog.waitFor({state:'visible'});
  assert.match(await dialog.locator('h2').innerText(),/Choose a mission/);
  assert.ok(await dialog.locator('[data-mission]').count()>=2,'lists several missions');
  assert.ok(await dialog.locator('[data-mission="combat-testing"]').isVisible(),'debug mode offers Combat Testing');
  await dialog.locator('[data-mission="city-battle"]').click();
  assert.match(await dialog.locator('h2').innerText(),/Choose your hero/);
  assert.ok(await dialog.locator('[data-hero]').count()>=3,'character select');
  await dialog.locator('[data-back]').click();
  assert.match(await dialog.locator('h2').innerText(),/Choose a mission/,'back returns to the list');
  await dialog.locator('[data-mission="combat-testing"]').click();
  await p.waitForURL(/scene=testing.*select=1/);
  await p.waitForFunction(()=>window.battleDiagnostics?.().testing);
  assert.equal(new URL(p.url()).searchParams.get('scene'),'testing','Combat Testing opens the existing testing scene');
  assert.ok(await p.locator('#test-config-open').isVisible(),'testing scene controls are available');
  const loadout=p.locator('dialog.loadout-screen.is-testing[open]');await loadout.waitFor();
  assert.equal(await loadout.locator('[data-hero]').count(),3,'choose a loadout-capable hero before entering the test');
  await loadout.locator('[data-hero="ninja"]').click();
  assert.match(await loadout.locator('h2').innerText(),/Test a loadout/);
  await loadout.locator('[data-tab="basic"]').click();
  assert.ok(await loadout.locator('[data-basic]').count()>0,'hero loadout choices are available');
  await loadout.locator('[data-back]').click();
  assert.match(await loadout.locator('h2').innerText(),/Choose your hero/,'can return to hero selection from the builder');
  await loadout.locator('[data-hero="ninja"]').click();
  await loadout.locator('[data-tab="passive"]').click();
  assert.ok(await loadout.locator('[data-deploy]').isEnabled(),'the selected loadout can deploy');
  await loadout.locator('[data-deploy]').click();
  await p.waitForFunction(()=>document.querySelector('#test-loadout-state')?.textContent.startsWith('Loadout:'));
  assert.equal(await p.locator('#test-hero').inputValue(),'ninja','selected hero is applied to the test map');
  assert.deepEqual(errors,[]);console.log('PASS debug mission selection opens hero and loadout selection in Combat Testing');
  await p.goto(base+'?scene=mission-1');
  await p.locator('dialog.defense-title[open] [data-title-start]').click();
  const missionDialog=p.locator('dialog.evac-briefing[open]');
  await missionDialog.locator('[data-mission="city-battle"]').click();await missionDialog.locator('[data-hero="volt"]').click();
  assert.match(await missionDialog.locator('h2').innerText(),/Volt/i);
  assert.deepEqual(errors,[]);console.log('PASS mission mode: cinematic -> mission list -> hero select');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
