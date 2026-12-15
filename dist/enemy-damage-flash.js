import * as THREE from './vendor/three.module.js';
export const ENEMY_FLASH=Object.freeze({enabled:true,seconds:.20,retriggerSeconds:.12,intensity:1.8,color:'#ff233d',maxTargets:20});
// Red feedback belongs to a specific damageable section (Walker weapon, Bastion arm/weapon, Dreadnought turret...) or an entire small robot.
// Restore overlays before simulation so warning lights retain current ownership.
export class EnemyDamageFlash {
 dashMaterials=new Map();
 dashColor=new THREE.Color('#ffd522');
 dashTargets=[];
 beginDashFrame(){
  for(const [material,base] of this.dashMaterials){
   material.emissive.copy(base.color);
   material.emissiveIntensity=base.intensity;
  }
  this.dashMaterials.clear();
  this.dashTargets=[];
 }
 paintDashTargets(units,time){
  const pulse=.5+.5*Math.sin(time*Math.PI*4);
  const redMaterials=new Set();
  for(const state of this.states.values())if(state.painted){
   for(const {material} of state.materials)for(const m of [].concat(material))redMaterials.add(m);
  }
  for(const unit of units){
   const enemy=unit.entity,weapons=enemy.weapons;
   const part=weapons?.remaining===1?weapons.modules.find(module=>!module.destroyed)?.part:null;
   const target=weapons?enemy.meshes[part]:enemy.root;
   if(!target)continue;
   this.dashTargets.push(unit.id);
   target.traverseVisible(mesh=>{
    if(!mesh.isMesh)return;
    for(const material of [].concat(mesh.material)){
     if(!material.emissive||redMaterials.has(material)||this.dashMaterials.has(material))continue;
     this.dashMaterials.set(material,{color:material.emissive.clone(),intensity:material.emissiveIntensity});
     material.emissive.lerp(this.dashColor,.65+.35*pulse);
     material.emissiveIntensity=.45+2.4*pulse*pulse;
    }
   });
  }
 }
 constructor({enabled=ENEMY_FLASH.enabled}={}){this.enabled=enabled;this.states=new Map();this.hits=0;this.color=new THREE.Color(ENEMY_FLASH.color);}
 restore(s){if(!s.painted)return;for(const m of s.materials){if(m.mesh){m.mesh.material=m.orig;continue;}m.material.emissive.copy(m.emissive);m.material.emissiveIntensity=m.intensity;}s.painted=false;}
 beginFrame(){for(const s of this.states.values())this.restore(s);}
 clear(){this.beginDashFrame();this.beginFrame();this.states.clear();this.hits=0;}
 hit(unit,damage,part=null){
  const robot=unit?.kind==='robot',entity=unit?.entity,friendly=unit?.kind==='civilian'||['tank','helicopter','infantry'].includes(unit?.kind)&&entity?.team===0;
  if(!this.enabled||(!robot&&!friendly)||!(damage>0)||unit.health<=0||!entity)return;
  // Shield absorption owns its blue flash, including reduced hull damage.
  if(entity.suppressDamageFlash||entity.pulseCharging){const old=this.states.get(unit.id);if(old){this.restore(old);this.states.delete(unit.id);}return;}
  const hasWeapons=robot&&!!entity.weapons,module=hasWeapons?entity.weapons.forPart(part):null;if(hasWeapons&&module?.destroyed)return;const walker=!!module;
  // Bosses with individually damageable sections name that section (flashNodes); hits on plain hull flash nothing.
  const sections=robot&&entity.flashNodes?entity.flashNodes(part):null;if(robot&&entity.flashNodes&&!sections?.length)return;
  const id=unit.id+(walker||sections?':'+part:''),root=walker?entity.meshes[part]:sections?.[0]||entity.root||entity.character?.root;
  if(!root){entity.damageFlash?.(ENEMY_FLASH.seconds,this.color);return;}
  let s=this.states.get(id);
  if(!s){
   if(this.states.size>=ENEMY_FLASH.maxTargets){const first=this.states.keys().next().value;this.restore(this.states.get(first));this.states.delete(first);}
   const materials=[],seen=new Set(),nodes=sections||[root];
   // Private per-mesh copies keep shared vehicle and civilian materials from flashing every instance together.
   for(const node of nodes)node.traverse(mesh=>{if(!mesh.isMesh||!mesh.material||seen.has(mesh))return;seen.add(mesh);const orig=mesh.material,material=Array.isArray(orig)?orig.map(m=>m.clone()):orig.clone();
    const base=[].concat(material).map(m=>({color:m.color?.clone()||null,emissive:m.emissive?.clone()||null,intensity:m.emissiveIntensity}));
    materials.push({mesh,orig,material,base});
   });
   s={unit,part:walker?part:null,materials,life:ENEMY_FLASH.seconds,age:0,painted:false};this.states.set(id,s);
  }else{if(s.age>=ENEMY_FLASH.retriggerSeconds-1e-8)s.age=0;s.life=ENEMY_FLASH.seconds;s.emphasis=1;}
  if(entity.type==='mireguard'&&part==='head'){s.age=0;s.headshot=true;}this.hits++;
 }
 emphasize(unit,part){
  const state=this.states.get(unit.entity.weapons?unit.id+':'+part:unit.id);
  if(!state)return;
  state.age=0;state.life=.26;state.emphasis=1.55;
 }
 paint(s){const fade=Math.max(0,1-s.age/ENEMY_FLASH.seconds),emphasis=ENEMY_FLASH.intensity*(s.headshot?1.6:1)*(s.emphasis??1)*fade*fade;for(const entry of s.materials){entry.mesh.material=entry.material;const list=[].concat(entry.material);for(let i=0;i<list.length;i++){const m=list[i],base=entry.base[i];if(base.color&&m.color){m.color.copy(base.color);if(!m.emissive)m.color.lerp(this.color,Math.min(.92,emphasis*.42));}if(base.emissive&&m.emissive){m.emissive.copy(base.emissive).lerp(this.color,Math.min(1,emphasis));m.emissiveIntensity=emphasis;}}}s.painted=true;}
 update(dt){for(const[id,s]of this.states){this.restore(s);s.life-=Math.max(0,dt);s.age+=Math.max(0,dt);if(s.life<=1e-8||!s.unit.alive||s.part&&s.unit.entity.isPartAvailable?.(s.part)===false)this.states.delete(id);else if(!s.unit.entity.suppressDamageFlash&&!s.unit.entity.pulseCharging)this.paint(s);}}
 diagnostics(){return{dashTargets:this.dashTargets,active:this.states.size,hits:this.hits,color:ENEMY_FLASH.color,seconds:ENEMY_FLASH.seconds,targets:[...this.states.values()].map(s=>({id:s.unit.id,part:s.part,remaining:s.life,age:s.age,materials:s.materials.length}))};}
}
