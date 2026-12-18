// Serve dist/ on localhost:8772 with private mission assets. Run from the repository root.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
  for(const [mission,id] of [[2,'ninja'],[3,'volt'],[1,'ferro'],[1,'vampire']]){
   const p=await browser.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(id=>{
    window.__suspendRender=true;
    // Reproduce windowed play where Chromium has declined pointer lock.
    Element.prototype.requestPointerLock=()=>Promise.resolve();
    sessionStorage.setItem('crossfire.restart',JSON.stringify({href:location.href,id}));
   },id);
   await p.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('dist/battle.js','utf8')+`
    window.checkInput=()=>({
     ready:loaded&&lastMissionStart?.id,active:!!controlledHero(),intro:!!missionRaiders?.intro?.active,
     paused,keys:[...controlledHero()?.player?.keys||[]],locked:!!document.pointerLockElement
    });
   `}));
   await p.goto((process.env.BASE_URL||'http://127.0.0.1:8772/')+'?scene=mission-'+mission);
   await p.waitForFunction(id=>window.checkInput?.().ready===id&&window.checkInput().active,id,{timeout:90000});
   const state=()=>p.evaluate(()=>checkInput());
   assert(!(await state()).locked);
   if(mission!==1){
    assert((await state()).intro);
    await p.keyboard.press('Escape');
    assert((await state()).active&&!(await state()).paused);
    await p.keyboard.press('Enter');
    assert(!(await state()).intro&&(await state()).active);
   }else{
    await p.keyboard.down('w');await p.keyboard.down('Shift');
    assert((await state()).keys.includes('KeyW'));
    await p.keyboard.press('F1');
    const guide=p.locator('.guide-overlay');
    await guide.waitFor({state:'visible'});
    if(id==='ferro'){
     assert.match(await guide.innerText(),/grind/);
     assert.doesNotMatch(await guide.innerText(),/acts on its own/);
    }
    await p.keyboard.up('w');await p.keyboard.up('Shift');
    await p.waitForTimeout(300);await p.keyboard.press('Enter');
    await guide.waitFor({state:'hidden'});
    assert.deepEqual((await state()).keys,[]);
    assert(!(await state()).paused);
    await p.keyboard.press('Escape');assert((await state()).paused);
    await p.keyboard.press('Escape');assert(!(await state()).paused);
   }
   assert.deepEqual(errors,[]);
   console.log('PASS',mission,id);await p.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
