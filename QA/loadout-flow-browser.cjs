// Loadout builder flow: one decision at a time. Standalone (stand-in page, no private assets): node QA/loadout-flow-browser.cjs
const{chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const html=picker=>`<!doctype html><html><head><meta charset=utf-8><link rel=stylesheet href="battle.css"><link rel=stylesheet href="loadout.css"></head><body style="background:#000">
<script type=module>import {LoadoutScreen} from './loadout-ui.js';import {LoadoutStore} from './loadout-store.js';
const mem=new Map();const store=new LoadoutStore({getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k)});store.data.points=4200;
window.log=[];window.lo=new LoadoutScreen({store,inputMode:{desktop:true},heroPicker:${picker},onBack(){log.push('back')},onDeploy(h,l){log.push('deploy:'+h)}});${picker?'lo.open();':"lo.open('volt');"}window.ready=true;</script></body></html>`;
(async()=>{
 const b=await chromium.launch();
 for(const [name,W,H,touch] of [['desktop',1280,720,false],['phone',390,844,true]]){
  const p=await b.newPage({viewport:{width:W,height:H},hasTouch:touch,isMobile:touch});const errs=[];p.on('pageerror',e=>errs.push(e.message));let page='picker';
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname==='/shot.html')return r.fulfill({body:html(page==='picker'),contentType:'text/html'});
   const f=path.join(__dirname,'../dist',u.pathname);if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.fulfill({status:404,body:''});
   r.fulfill({body:fs.readFileSync(f),contentType:{'.js':'text/javascript','.css':'text/css','.json':'application/json'}[path.extname(f)]||'application/octet-stream'});});
  const visible=async sel=>p.$eval(sel,e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1;});
  await p.goto('http://x.test/shot.html');await p.waitForFunction(()=>window.ready);
  // 1. hero selection first: three hero cards, no build tabs yet
  assert.equal(await p.locator('[data-hero]').count(),3);assert.equal(await p.locator('[data-tab]').count(),0);
  // debug checkboxes: unlock-everything on by default, invincible off; toggles persist and survive re-render
  assert.equal(await p.locator('[data-debug="unlockAll"]').isChecked(),true);assert.equal(await p.locator('[data-debug="invincible"]').isChecked(),false);
  await p.check('[data-debug="invincible"]');assert.equal(await p.locator('[data-debug="invincible"]').isChecked(),true);
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('crossfire.debug')).invincible),true,'saved');
  await p.uncheck('[data-debug="invincible"]');assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('crossfire.debug')).invincible),false);
  assert(await visible('[data-debug="invincible"]'),'debug checkboxes are on screen');
  // 2. choosing a hero opens the build with exactly the four steps in order, starting on the hero guide
  await p.click('[data-hero="volt"]');
  assert.deepEqual(await p.$$eval('[data-tab]',e=>e.map(x=>x.dataset.tab)),['guide','basic','ultimate','passive']);
  assert.equal(await p.$eval('[data-tab][aria-selected="true"]',e=>e.dataset.tab),'guide');assert.equal(await p.locator('[data-basic],[data-ultimate],[data-passive]').count(),0,'guide shows no choices');
  assert.equal(await p.locator('[data-deploy]').count(),0,'no deploy before the last step');
  // 3. each choice step: rows collapsed, at most one open
  await p.click('[data-next]');assert.equal(await p.$eval('[data-tab][aria-selected="true"]',e=>e.dataset.tab),'basic');
  const rows=await p.locator('.loadout-opt').count();assert(rows>=2);assert.equal(await p.locator('.loadout-opt.is-open').count(),1,'one row open');assert(await p.locator('.loadout-opt-body').count()===1,'collapsed rows carry no detail');
  const closed=await p.locator('.loadout-opt:not(.is-open) .loadout-opt-head').first();await closed.click();
  assert.equal(await p.locator('.loadout-opt.is-open').count(),1,'opening a row closes the previous');assert.equal(await p.locator('.loadout-variants').count(),1);
  // equipping: basics are limited, remove and re-equip
  const equipped=()=>p.locator('[data-tab="basic"] i').textContent();
  const before=await equipped();
  await p.locator('[data-basic]').click();assert.notEqual(await equipped(),before,'equip/remove changes the basic count');await p.locator('[data-basic]').click();assert.equal(await equipped(),before);
  await p.click('[data-next]');assert.equal(await p.$eval('[data-tab][aria-selected="true"]',e=>e.dataset.tab),'ultimate');
  assert.equal(await p.locator('.loadout-opt.is-open').count(),1);
  await p.click('[data-next]');assert.equal(await p.$eval('[data-tab][aria-selected="true"]',e=>e.dataset.tab),'passive');
  assert.equal(await p.locator('[data-next]').count(),0);assert.equal(await p.locator('[data-deploy]').count(),1,'deploy only on the last step');
  assert(await visible('[data-deploy]'),'deploy is on screen');assert(await visible('[data-back]'),'back is on screen');
  assert(await p.evaluate(()=>document.querySelector('dialog').scrollWidth<=innerWidth+1),'no horizontal overflow');
  // a blocked Deploy still takes the click: it flashes the missing-requirement text red and deploys nothing
  await p.click('[data-tab="basic"]');await p.locator('[data-basic]').click();await p.click('[data-tab="passive"]');
  assert.equal(await p.locator('[data-deploy]').getAttribute('aria-disabled'),'true','deploy is blocked with one basic');assert.match(await p.locator('.loadout-need').textContent(),/Pick 1 more basic ability/);
  await p.locator('[data-deploy]').click({force:true});assert(await p.locator('.loadout-need.is-flash').count()===1,'the requirement flashes when Deploy is clicked');assert.deepEqual(await p.evaluate(()=>log),[],'a blocked deploy deploys nothing');
  await p.click('[data-tab="basic"]');await p.locator('[data-basic]').click();await p.click('[data-tab="passive"]');
  // tabs are free to revisit
  await p.click('[data-tab="guide"]');assert.equal(await p.$eval('[data-tab][aria-selected="true"]',e=>e.dataset.tab),'guide');
  // 4. back: build -> hero selection -> out to the previous screen
  await p.click('[data-back]');assert.equal(await p.locator('[data-hero]').count(),3);assert.deepEqual(await p.evaluate(()=>log),[]);
  await p.click('[data-back]');assert.deepEqual(await p.evaluate(()=>log),['back']);
  assert.deepEqual(errs,[]);console.log('PASS',name,'hero selection, four steps, one open row, one forward action, back to hero selection');
  // 5. missions (hero already chosen): back leaves straight to the screen before
  page='mission';await p.reload();await p.waitForFunction(()=>window.ready);
  assert.equal(await p.locator('[data-hero]').count(),0);assert.equal(await p.$eval('[data-tab][aria-selected="true"]',e=>e.dataset.tab),'guide');
  await p.click('[data-back]');assert.deepEqual(await p.evaluate(()=>log),['back']);
  console.log('PASS',name,'mission loadout: back goes to hero selection');await p.close();
 }
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
