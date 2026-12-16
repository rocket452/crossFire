// Heroes cannot walk through enemies. After the heroes move each frame, the controlled hero (an upright capsule) is
// pushed horizontally out of every living enemy's hit boxes (boxes turned by their yaw), and the part of its velocity
// driving into the enemy is removed, so it slides around them. Bosses and mini-bosses are solid in the same way.
// Not applied while the hero dashes or is phased (dash attacks pass through enemies by design), while ragdolled, or to
// enemies whose bodies are already walkable collision sections (the Bastion, the DREADNOUGHT's deck); a walker with deck slabs on top (the Siege Walker, `solidBody`) is also solid at its sides. A hero whose
// feet are above a box (standing or landing on top) or whose head is below it (under a flying drone) is not pushed.
// An enemy's lowest boxes (within `legReach` m of its lowest) reach down to its feet (its root), so tall walkers whose
// leg hit boxes stop short of the street (the Astra Ronin) and raised bodies (the Skitter) are solid to the ground.
export const HERO_ENEMY_CONTACT=Object.freeze({radius:.5,height:1.8,stepOver:.3,shrink:.9,iterations:2,maxPush:1.5,legReach:1.5,maxDrop:3});

const yawOf=q=>q?Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.x*q.x)):0;
// Vertical extent of a turned box (its world AABB in y).
function spanY(s){const q=s.rotation,h=s.half;if(!q)return[s.center.y-h.y,s.center.y+h.y];
 const r10=2*(q.x*q.y+q.z*q.w),r11=1-2*(q.x*q.x+q.z*q.z),r12=2*(q.y*q.z-q.x*q.w),e=Math.abs(r10)*h.x+Math.abs(r11)*h.y+Math.abs(r12)*h.z;return[s.center.y-e,s.center.y+e];}

// Push (x,z) of a capsule at feet height y out of one box. Returns the push {x,z} or null.
export function pushFromShape(p,s,c=HERO_ENEMY_CONTACT,floor=Infinity){
 let [low,top]=spanY(s);low=Math.min(low,floor);if(p.y>=top-c.stepOver||p.y+c.height<=low)return null;
 const yaw=yawOf(s.rotation),cos=Math.cos(yaw),sin=Math.sin(yaw),dx=p.x-s.center.x,dz=p.z-s.center.z;
 // Into the box's frame (yaw only).
 const lx=dx*cos-dz*sin,lz=dx*sin+dz*cos,hx=s.half.x*c.shrink,hz=s.half.z*c.shrink,r=c.radius;
 let px=0,pz=0;
 if(Math.abs(lx)<hx&&Math.abs(lz)<hz){const ox=hx-Math.abs(lx)+r,oz=hz-Math.abs(lz)+r;if(ox<oz)px=Math.sign(lx||1)*ox;else pz=Math.sign(lz||1)*oz;}
 else{const qx=Math.max(-hx,Math.min(hx,lx)),qz=Math.max(-hz,Math.min(hz,lz)),ex=lx-qx,ez=lz-qz,d=Math.hypot(ex,ez);if(d>=r||d<1e-9)return null;px=ex/d*(r-d);pz=ez/d*(r-d);}
 // Back to world.
 return{x:px*cos+pz*sin,z:-px*sin+pz*cos};
}

export class HeroEnemyContact{
 constructor(config=HERO_ENEMY_CONTACT){this.config=config;this.reset();}
 reset(){this.total=0;this.last={contacts:0,pushed:0,enemies:[]};}
 // hero: the controlled hero; units: the damage router's units; body: {p:{x,y,z}, v:{x,y,z}|null} for the hero.
 update(hero,units,body,{skip=false}={}){
  this.last={contacts:0,pushed:0,enemies:[]};if(!hero||!body||skip)return this.last;const c=this.config,p=body.p;
  const solid=units.filter(u=>u.kind==='robot'&&u.alive&&u.shapes?.length&&!u.hidden&&u.entity!==hero&&!u.entity?.sections&&(!u.entity?.walkableDecks||u.entity.solidBody)&&u.entity?.root?.visible!==false);
  let pushedX=0,pushedZ=0;
  // Per enemy: which boxes reach down to its feet.
  const floors=new Map();for(const u of solid){const spans=u.shapes.filter(s=>s.center&&s.half).map(s=>spanY(s)[0]),lowest=Math.min(...spans),feet=u.entity?.root?.position?.y;
   floors.set(u,u.shapes.map(s=>{if(!s.center||!s.half||!Number.isFinite(feet))return Infinity;const low=spanY(s)[0];return low<=lowest+c.legReach&&low>feet&&low-feet<=c.maxDrop?feet:Infinity;}));}
  for(let pass=0;pass<c.iterations;pass++)for(const u of solid)for(const [i,s] of u.shapes.entries()){if(!s.center||!s.half)continue;const push=pushFromShape(p,s,c,floors.get(u)[i]);if(!push)continue;
   const len=Math.hypot(push.x,push.z),k=len>c.maxPush?c.maxPush/len:1;p.x+=push.x*k;p.z+=push.z*k;pushedX+=push.x*k;pushedZ+=push.z*k;this.last.contacts++;if(!this.last.enemies.includes(u.id))this.last.enemies.push(u.id);
   const v=body.v;if(v&&len>1e-9){const nx=push.x/len,nz=push.z/len,into=v.x*nx+v.z*nz;if(into<0){v.x-=into*nx;v.z-=into*nz;}}}
  const moved=Math.hypot(pushedX,pushedZ);if(moved>0){this.last.pushed=moved;this.total++;if(hero.root&&hero.root.position!==p){hero.root.position.x=p.x;hero.root.position.z=p.z;}}
  return this.last;
 }
 diagnostics(){return{...this.last,total:this.total};}
}
