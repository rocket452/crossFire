// A Bruiser dropped from a Dreadnought's hangar works round rocks and towers instead of standing in front of them.
// Run: node QA/dreadnought-bruiser-test.mjs
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const THREE=await import('../dist/vendor/three.module.js');
const {DreadnoughtBruiser,BRUISER_DROP}=await import('../dist/dreadnought-bruiser.js');
// A bare Bruiser stand-in with the pieces objective() reads; the wall blocks any step that crosses it.
function make(walls,target){
 const root={position:new THREE.Vector3(0,.1,0)};
 const b={root,age:5,getTargets:()=>[{alive:true,shapes:[{center:new THREE.Vector3(...target)}]}],
  isPathClear:(a,c)=>!walls.some(w=>{for(let i=0;i<=8;i++){const x=a.x+(c.x-a.x)*i/8,z=a.z+(c.z-a.z)*i/8;if(x>w[0]&&x<w[1]&&z>w[2]&&z<w[3])return true;}return false;})};
 const d=Object.create(DreadnoughtBruiser.prototype);d.b=b;return d;
}
function walk(d,seconds){const p=d.b.root.position;let hist=[];
 for(let t=0;t<seconds;t+=1/30){d.b.age+=1/30;const g=d.objective(),dx=g.x-p.x,dz=g.z-p.z,len=Math.hypot(dx,dz);if(len>1){const n=Math.min(len-1,BRUISER_DROP.moveSpeed/30),nx=p.x+dx/len*n,nz=p.z+dz/len*n;if(d.b.isPathClear(p,{x:nx,y:p.y,z:nz})){p.x=nx;p.z=nz;}}}
 return p;}
// 1. A long wall straight ahead (z 20..22, x -40..40): it goes round the end and reaches the far side.
{const d=make([[-40,40,20,22]],[0,0,120]);const p=walk(d,60);assert(p.z>40,'worked round a wall ('+p.x.toFixed(0)+','+p.z.toFixed(0)+')');}
// 2. A deep pocket (a wall with side returns): it still escapes rather than standing in the corner.
{const d=make([[-12,12,20,22],[-12,-10,8,22],[10,12,8,22]],[0,0,120]);const p=walk(d,90);assert(p.z>30,'escaped a U-shaped pocket ('+p.x.toFixed(0)+','+p.z.toFixed(0)+')');}
// 3. Open ground: straight to the firing position, then stops short of the target.
{const d=make([],[0,0,120]);const p=walk(d,40);assert(Math.abs(p.x)<1&&Math.abs(p.z-(120-BRUISER_DROP.approachDistance))<2,'stops at the firing distance ('+p.z.toFixed(0)+')');}
console.log('PASS Dreadnought Bruiser steering');
