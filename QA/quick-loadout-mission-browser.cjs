const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('fs');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:810}}),errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  await page.addInitScript(()=>{localStorage.setItem('crossfire.debug','{"unlockAll":false}');if(!localStorage.getItem('crossfire.cityLiberationLoadout'))localStorage.setItem('crossfire.cityLiberationLoadout','{"version":2,"points":4500,"heroes":{}}')});
  await page.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('dist/battle.js','utf8')+`
window.__suspendRender=true;window.missionQA={finish:()=>missionCompleted(),started:()=>lastMissionStart,load:()=>testingLoadout?.loadout};`}));
  for(const [i,h] of [[2,'volt'],[3,'ninja']]){
   await page.goto('http://127.0.0.1:8765/?scene=mission-'+i+'&select=1&hero='+h);
   await page.waitForSelector('.ql-card',{timeout:65000});
   const title=await page.locator('#loadout-title').innerText();
   console.log(i,h,title);
   assert.equal(title,i===2?'Lightning Bolts':'Shadow Strike');
   await page.waitForTimeout(450);
   await page.screenshot({path:'/tmp/actual-'+h+'.png'});
   if(i===3){for(let click=0;click<2;click++)await page.locator('[data-choice=execution]').click();}
   await page.locator(i===2?'[data-quick-skip]':'[data-deploy]').click();
   const state=await page.evaluate(()=>[missionQA.started(),missionQA.load(),JSON.parse(localStorage.getItem('crossfire.cityLiberationLoadout')).points]);
   console.log(JSON.stringify(state).slice(0,380));assert.equal(state[0].id,h);assert.equal(state[2],i===2?4500:500);
   if(i===2)await page.evaluate(()=>missionQA.finish());else assert.equal(state[1].variants['shadow-strike'],'execution');
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
