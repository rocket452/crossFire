// Vampire cloak cloth: stable, trails when the wearer moves, keeps its link lengths, stays behind and above ground, and is cheap.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const dist=path.join(__dirname,'../dist');
(async()=>{const b=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||undefined});const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname==='/')return r.fulfill({body:'<!doctype html><body></body>',contentType:'text/html'});r.fulfill({body:fs.readFileSync(path.join(dist,u.pathname)),contentType:'text/javascript'});});
await p.goto('http://x.test/');
const out=await p.evaluate(async()=>{
 const T=await import('/vendor/three.module.js'),{VampireCloak}=await import('/vampire-cloak.js'),{VAMPIRE}=await import('/vampire-flyer.js');
 const scene=new T.Scene(),root=new T.Group(),mk=(x,y,z)=>{const o=new T.Object3D();o.position.set(x,y,z);root.add(o);return o;};
 scene.add(root);const nodes={B_L_UpperArm:mk(-.35,1.55,0),B_R_UpperArm:mk(.35,1.55,0),B_Neck:mk(0,1.7,0)};
 const cloak=new VampireCloak(scene,{root,nodes},VAMPIRE.cloak);cloak.setVisible(true);
 const hem=()=>{const c=VAMPIRE.cloak,i=(c.rows-1)*c.cols+((c.cols-1)>>1)*1;return new T.Vector3(cloak.pos[i*3],cloak.pos[i*3+1],cloak.pos[i*3+2]);};
 const run=(n)=>{for(let i=0;i<n;i++)cloak.update(1/60,0);};
 run(120);const rest=hem(),restLen=cloak.links.map(l=>l[2]);
 // run forward (+z, the direction he faces) for 1 s at 8 m/s: the hem should lag behind (smaller z than the body)
 for(let i=0;i<60;i++){root.position.z+=8/60;cloak.update(1/60,0);}
 const moving=hem(),bodyZ=root.position.z;
 for(let i=0;i<240;i++)cloak.update(1/60,0);const settled=hem();
 let maxStretch=0;cloak.links.forEach(([a,b2,len],k)=>{const d=Math.hypot(cloak.pos[a*3]-cloak.pos[b2*3],cloak.pos[a*3+1]-cloak.pos[b2*3+1],cloak.pos[a*3+2]-cloak.pos[b2*3+2]);maxStretch=Math.max(maxStretch,Math.abs(d/len-1));});
 const finite=[...cloak.pos].every(Number.isFinite);let minY=1e9,front=-1e9;const c=VAMPIRE.cloak;for(let i=c.cols;i<cloak.n;i++){minY=Math.min(minY,cloak.pos[i*3+1]);front=Math.max(front,cloak.pos[i*3+2]-root.position.z);}
 const t0=performance.now();for(let i=0;i<600;i++)cloak.update(1/60,0);const perStep=(performance.now()-t0)/600;
 cloak.setVisible(false);const t1=performance.now();for(let i=0;i<100;i++)cloak.update(1/60,0);
 return {rest:rest.toArray(),lag:bodyZ-moving.z,settledLag:bodyZ-settled.z,maxStretch,finite,minY,front,perStep,hiddenCost:performance.now()-t1,particles:cloak.n,links:cloak.links.length,draws:1};
});
console.log(out);
assert.ok(out.finite,'no NaN');assert.ok(out.lag>.3,'hem trails behind a running wearer');assert.ok(out.settledLag<1&&out.settledLag>0,'cloak settles under him');
assert.ok(out.maxStretch<.35,'cloth does not tear');assert.ok(out.minY>=.02,'above ground');assert.ok(out.front<=.1,'stays behind him');
assert.ok(out.perStep<2,'under 2 ms per 60Hz update');assert.ok(out.hiddenCost<5,'free when hidden');assert.deepEqual(errs,[]);
console.log('PASS vampire cloak');await b.close();})();
