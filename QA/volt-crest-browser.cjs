// Browser check: Volt wall-runs the Mission 2 old-design test tower; the camera must not lunge at any lip.
// Needs the Volt assets and a stand-in city: python3 QA/make-standin-city.py /tmp/standin; node QA/volt-crest-browser.cjs [outDir]
const assert=require('node:assert/strict');
// Drive Volt up the Mission 2 test tower in headless Chromium and record the camera/body every frame.
const{chromium}=require('playwright'),fs=require('fs'),path=require('path');
const out=process.argv[2]||'/tmp/volt-crest',target=process.argv[3]||'legacy';
fs.mkdirSync(out,{recursive:true});
const harness=`;window.__qaStopRender=true;window.qa={
 prep:(x,z,yaw)=>{runner.clearInput?.();runner.energy.reset();runner.motion.reset({x,y:.08,z});runner.yaw=runner.motion.yaw=yaw;runner.heading.reset(yaw);runner.pitch=.1;runner.pose(0);runner.updateCamera(1/60,true);},
 step:(n,keys)=>{const rows=[];for(let i=0;i<n;i++){runner.update(1/60,simTime+=1/60);runner.updateCamera(1/60);const m=runner.motion,c=camera.position,r=runner.root.position;rows.push({mode:m.mode,py:m.position.y,px:m.position.x,pz:m.position.z,ry:r.y,rz:r.z,cx:c.x,cy:c.y,cz:c.z,glide:!!m.glide,camWall:runner.camWall,vz:m.velocity.z,vy:m.velocity.y});}return rows;},
 shot:()=>{renderer.render(scene,camera);renderer.getContext().finish();},
 enter:()=>{const before={en:runner.enabled,act:runner.active};runner.enabled=true;runner.enter();runner.mouseLocked=true;return {before,after:runner.active,view:document.getElementById('viewer')?.className};},
 trace:()=>{const orig=runner.traceAim.bind(runner);window.__tr=[];runner.traceAim=(a,b,o)=>{const h=orig(a,b,o);if(o?.sectionsOnly&&!o.allied)window.__tr.push({a:[a.x,a.y,a.z].map(v=>+v.toFixed(1)),b:[b.x,b.y,b.z].map(v=>+v.toFixed(1)),hit:h?[h.point.x,h.point.y,h.point.z].map(v=>+v.toFixed(1)):null,sec:h?.section?.building||h?.section?.type});return h;};},
 takeTr:()=>{const t=window.__tr;window.__tr=[];return t;},
 keys:on=>{for(const k of ['w','shift']){on?runner.keys.add(k):runner.keys.delete(k);}},
 dbg:()=>({keys:[...runner.keys],paused:runner.isPaused?.(),enabled:runner.enabled,pos:runner.motion.position,vel:runner.motion.velocity,mouse:runner.mouseLocked,dialog:!!document.querySelector('dialog[open]'),stun:runner.critical?.stunned,lock:runner.attackMovementLocked,ragdoll:runner.ragdoll?.active}),
 info:()=>({active:runner.active,mode:runner.motion.mode,pos:runner.motion.position})
};`;
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:900,height:560}});const errs=[];p.on('pageerror',e=>errs.push(e.message.slice(0,300)));
 await p.route('**/*',r=>{const u=new URL(r.request().url());let f='/home/user/crossFire/dist'+(u.pathname==='/'?'/index.html':u.pathname);if(u.pathname.includes('licensed-city/city-test'))f=(process.env.STANDIN||'/tmp/standin')+'/'+path.basename(u.pathname);
  if(!fs.existsSync(f))return r.fulfill({status:404,body:''});
  let body=fs.readFileSync(f);if(u.pathname.endsWith('/battle.js')){body=body.toString().replace('function animate(now){requestAnimationFrame(animate);','function animate(now){requestAnimationFrame(animate);if(window.__qaStopRender)return;')+harness;}
  r.fulfill({body,contentType:{'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json'}[path.extname(f)]});});
 await p.goto('http://x.test/?scene=mission-2');await p.waitForTimeout(12000);
 console.log('errors',errs.slice(0,3));
 const has=await p.evaluate(()=>typeof window.qa+' '+typeof runner);console.log('qa/runner',has);
 await p.keyboard.press('Enter');await p.waitForTimeout(500);
 await p.evaluate(()=>{for(const d of document.querySelectorAll('dialog')){try{d.close();}catch(e){}d.remove();}});
 console.log('enter',JSON.stringify(await p.evaluate(()=>qa.enter())));
 console.log('info',JSON.stringify(await p.evaluate(()=>qa.info())));
 const [x,z,yaw]=target==='legacy'?[-32,-70,Math.PI]:[0,-70,Math.PI];
 await p.evaluate(a=>qa.prep(...a),[x,z,yaw]);await p.evaluate(()=>qa.shot());await p.screenshot({path:out+'/start.png'});
 await p.locator('canvas').focus();await p.evaluate(()=>qa.keys(true));
 await p.evaluate(()=>qa.step(5));console.log('dbg',JSON.stringify(await p.evaluate(()=>qa.dbg())));await p.evaluate(()=>qa.trace());const rows=[];let shots=0;
 for(let chunk=0;chunk<60;chunk++){const r=[];for(let k=0;k<6;k++){const one=await p.evaluate(()=>qa.step(1));r.push(...one);rows.push(...one);await p.evaluate(()=>qa.takeTr());if((rows.length>=55&&rows.length<=63)||(rows.length>=185&&rows.length<=192)){await p.evaluate(()=>qa.shot());await p.screenshot({path:out+'/c'+String(rows.length).padStart(4,'0')+'.png',clip:{x:150,y:80,width:600,height:380}});}}
  const mode=r[r.length-1].mode;const tag=rows.length;if(false){await p.evaluate(()=>qa.shot());await p.screenshot({path:out+'/f'+String(tag).padStart(4,'0')+'.png'});shots++;}}
 await p.evaluate(()=>qa.keys(false));
 fs.writeFileSync(out+'/rows.json',JSON.stringify(rows));
 let prev=null,worst=null;rows.forEach((r,i)=>{if(prev){const d=Math.hypot(r.cx-prev.cx,r.cy-prev.cy,r.cz-prev.cz);if(!worst||d>worst.d)worst={d,i,from:prev.mode,to:r.mode};}prev=r;});
 const modes=[];rows.forEach((r,i)=>{if(!i||r.mode!==rows[i-1].mode)modes.push(i+':'+r.mode)});
 console.log('frames',rows.length,'modes',modes.join(' '),'worst camera step',JSON.stringify(worst),'maxY',Math.max(...rows.map(r=>r.py)).toFixed(1));
 {let worst=0;for(let i=1;i<rows.length;i++){if(rows[i].mode==='air'||rows[i-1].mode==='air')continue;worst=Math.max(worst,Math.hypot(rows[i].cx-rows[i-1].cx,rows[i].cy-rows[i-1].cy,rows[i].cz-rows[i-1].cz)-Math.hypot(rows[i].px-rows[i-1].px,rows[i].py-rows[i-1].py,rows[i].pz-rows[i-1].pz));}
  assert.ok(modes.filter(m=>/wall/.test(m)).length>=4,'Volt wall-runs several levels');assert.ok(worst<1,'camera never moves more than 1 m beyond Volt himself in one frame at a lip: '+worst.toFixed(2)+' m');console.log('PASS camera moves at most',worst.toFixed(2),'m per frame more than Volt over every lip');}
 await b.close();})();
