// Real mouse/keyboard through the interception layer: the first basic fires from left click, the second from right click, the ultimate from C.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert');
const html=`<!doctype html><body><canvas id=c width=100 height=100 style="width:100px;height:100px"></canvas><script type=module>
import {controls} from './controls.js';
window.controls=controls;window.log=[];
const c=document.getElementById('c');let locked=true;
Object.defineProperty(document,'pointerLockElement',{get:()=>locked?c:null});window.setLock=v=>{locked=v;};
controls.provider=()=>window.ctx||null;
// stand-in hero listeners (what Volt / Lux / Kage register)
c.addEventListener('mousedown',e=>window.log.push('md'+e.button));window.addEventListener('mouseup',e=>window.log.push('mu'+e.button));
window.addEventListener('keydown',e=>{if(!e.repeat)window.log.push('kd'+e.code);});window.addEventListener('keyup',e=>window.log.push('ku'+e.code));
window.ready=true;</script></body>`;
(async()=>{const b=await chromium.launch();const p=await b.newPage();p.on('pageerror',e=>{console.log('ERR',e.message);process.exitCode=1;});
await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname==='/s.html')return r.fulfill({body:html,contentType:'text/html'});const f=path.join(__dirname,'../dist',u.pathname);if(!fs.existsSync(f))return r.fulfill({status:404,body:''});r.fulfill({body:fs.readFileSync(f),contentType:'text/javascript'});});
await p.goto('http://x.test/s.html');await p.waitForFunction(()=>window.ready);
const run=async fn=>{await p.evaluate(()=>{window.log=[];});await fn();return p.evaluate(()=>window.log.slice());};
const volt={hero:'volt',basics:['welding-beam','lightning-beam'],ultimate:'thunder-punch'};
await p.evaluate(c=>{window.ctx=c;},volt);
assert.deepEqual(await run(async()=>{await p.mouse.move(50,50);await p.mouse.down();await p.mouse.up();}),['kdKeyR','kuKeyR'],'left click = first basic (Shock, legacy R)');
assert.deepEqual(await run(async()=>{await p.mouse.down({button:'right'});await p.mouse.up({button:'right'});}),['md0','mu0'],'right click = second basic (bolts, legacy left click)');
assert.deepEqual(await run(async()=>{await p.keyboard.down('c');await p.keyboard.up('c');}),['md2','mu2'],'C = ultimate (Thunder Punch, legacy right click)');
assert.deepEqual(await run(async()=>{await p.keyboard.press('r');await p.keyboard.press('v');await p.keyboard.press('z');}),[],'legacy ability keys no longer fire');
await p.evaluate(()=>{window.reloads=0;controls.reload=()=>{window.reloads++;};});
assert.deepEqual(await run(async()=>{await p.keyboard.press('r');}),[],'R fires no ability');assert.equal(await p.evaluate(()=>window.reloads),1,'physical R is the Magazine reload');
assert.deepEqual(await run(async()=>{await p.keyboard.press('w');await p.keyboard.press('Space');}),['kdKeyW','kuKeyW','kdSpace','kuSpace'],'movement keys pass through');
// Lux: left click stays the sunlance; the second basic is Sunburst on right click; the ultimate is Sunfall (legacy V).
await p.evaluate(()=>{window.ctx={hero:'lux',basics:['sunlance','sunburst'],ultimate:'sunfall'};});
assert.deepEqual(await run(async()=>{await p.mouse.down();await p.mouse.up();await p.mouse.down({button:'right'});await p.mouse.up({button:'right'});await p.keyboard.press('c');}),['md0','mu0','kdKeyQ','kuKeyQ','kdKeyV','kuKeyV']);
// Rebinding: primary -> F, ultimate -> middle mouse.
await p.evaluate(()=>{controls.set('primary','KeyF');controls.set('ultimate','Mouse1');});
assert.deepEqual(await run(async()=>{await p.keyboard.press('f');await p.mouse.down({button:'middle'});await p.mouse.up({button:'middle'});}),['md0','mu0','kdKeyV','kuKeyV']);
assert.deepEqual(await run(async()=>{await p.mouse.down();await p.mouse.up();}),[],'an unbound legacy input (left click) no longer fires the sunlance');
// Kage: Shadow Strike is fixed to Shift; the remaining basics follow Primary / Secondary.
await p.evaluate(()=>{controls.reset();window.ctx={hero:'ninja',basics:['shadow-strike','slash','kunai'],ultimate:'laser-star'};});
assert.deepEqual(await run(async()=>{await p.keyboard.press('Shift');await p.mouse.down();await p.mouse.up();await p.mouse.down({button:'right'});await p.mouse.up({button:'right'});}),['kdShiftLeft','kuShiftLeft','kdKeyR','kuKeyR','md0','mu0'],'Kage Shadow Strike uses Shift and other basics use Primary / Secondary');
assert.deepEqual(await run(async()=>{await p.keyboard.press('r');await p.keyboard.press('f');}),[],'legacy R and F do not fire Kage abilities outside their remapped bindings');
// Not captured / no loadout: nothing is remapped.
await p.evaluate(()=>{controls.reset();window.ctx=null;});
assert.deepEqual(await run(async()=>{await p.keyboard.press('r');await p.mouse.down();await p.mouse.up();}),['kdKeyR','kuKeyR','md0','mu0'],'without a loadout the legacy inputs work');
await p.evaluate(()=>{window.ctx={hero:'volt',basics:['welding-beam','lightning-beam'],ultimate:'thunder-punch'};window.setLock(false);});
assert.deepEqual(await run(async()=>{await p.mouse.down();await p.mouse.up();}),['md0','mu0'],'a click that only captures the mouse is left alone');
console.log('controls browser ok');await b.close();})().catch(e=>{console.error(e);process.exit(1);});
