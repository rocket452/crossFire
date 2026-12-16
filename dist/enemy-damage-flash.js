import * as THREE from './vendor/three.module.js';
export const ENEMY_FLASH=Object.freeze({enabled:true,seconds:.20,retriggerSeconds:.12,npcCooldownSeconds:1.6,intensity:1.8,color:'#ff233d',maxTargets:20});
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
   for(const {material} of state.copies)redMaterials.add(material);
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
 constructor({enabled=ENEMY_FLASH.enabled}={}){this.enabled=enabled;this.states=new Map();this.hits=0;this.clock=0;this.npcUntil=new Map();this.color=new THREE.Color(ENEMY_FLASH.color);}
 restore(s){
  if(!s.painted)return;
  for(const {mesh,orig} of s.materials)mesh.material=orig;
  s.painted=false;
 }
 release(id,s){
  this.restore(s);
  for(const copy of s.copies)copy.material.dispose();
  this.states.delete(id);
 }
 beginFrame(){for(const s of this.states.values())this.restore(s);}
 clear(){this.npcUntil.clear();this.beginDashFrame();for(const [id,s] of this.states)this.release(id,s);this.hits=0;}
 // `npc`: the damage came from a friendly NPC (tank, helicopter, soldier). Their constant fire would keep an enemy flashing red, so each enemy
 // flashes for them at most once per npcCooldownSeconds; the player's own hits always flash.
 hit(unit,damage,part=null,{npc=false}={}){
  const robot=unit?.kind==='robot',entity=unit?.entity,friendly=unit?.kind==='civilian'||['tank','helicopter','infantry'].includes(unit?.kind)&&entity?.team===0;
  if(!this.enabled||(!robot&&!friendly)||!(damage>0)||unit.health<=0||!entity)return;
  if(npc&&robot){if(this.clock<(this.npcUntil.get(unit.id)||0))return;this.npcUntil.set(unit.id,this.clock+ENEMY_FLASH.npcCooldownSeconds);}
  // Shield absorption owns its blue flash, including reduced hull damage.
  if(entity.suppressDamageFlash||entity.pulseCharging){const old=this.states.get(unit.id);if(old)this.release(unit.id,old);return;}
  const hasWeapons=robot&&!!entity.weapons,module=hasWeapons?entity.weapons.forPart(part):null;if(hasWeapons&&module?.destroyed)return;const walker=!!module;
  // Bosses with individually damageable sections name that section (flashNodes); hits on plain hull flash nothing.
  const sections=robot&&entity.flashNodes?entity.flashNodes(part):null;if(robot&&entity.flashNodes&&!sections?.length)return;
  const id=unit.id+(walker||sections?':'+part:''),root=walker?entity.meshes[part]:sections?.[0]||entity.root||entity.character?.root;
  if(!root){entity.damageFlash?.(ENEMY_FLASH.seconds,this.color);return;}
  let s=this.states.get(id);
  if(!s){
   if(this.states.size>=ENEMY_FLASH.maxTargets){const first=this.states.keys().next().value;this.release(first,this.states.get(first));}
   const materials=[],seen=new Set(),nodes=sections||[root];
   // Reuse a copy across parts in the same flash. Separate targets and
   // separately timed sections must never recolor each other's materials.
   const bySource=new Map(),copies=[];
   function copy(source){
    if(bySource.has(source))return bySource.get(source);
    // Shader materials have no colour or emissive to flash, and cloning one JSON-copies its userData. Ronin's sheath keeps its own
    // mesh there, so every hit serialised that mesh's geometry arrays (about a second) before failing on the cycle. Leave them as they are.
    if(source.isShaderMaterial||!(source.color||source.emissive))return source;
    const keep=source.userData;source.userData={};
    const material=source.clone();source.userData=keep;material.userData=keep;
    bySource.set(source,material);
    copies.push({material,color:material.color?.clone(),emissive:material.emissive?.clone()});
    return material;
   }
   for(const node of nodes)node.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material||seen.has(mesh))return;
    seen.add(mesh);
    const orig=mesh.material;
    materials.push({mesh,orig,material:Array.isArray(orig)?orig.map(copy):copy(orig)});
   });
   s={unit,part:walker?part:null,materials,copies,life:ENEMY_FLASH.seconds,age:0,painted:false};this.states.set(id,s);
  }else{if(s.age>=ENEMY_FLASH.retriggerSeconds-1e-8)s.age=0;s.life=ENEMY_FLASH.seconds;s.emphasis=1;}
  if(entity.type==='mireguard'&&part==='head'){s.age=0;s.headshot=true;}this.hits++;
 }
 emphasize(unit,part){
  const state=this.states.get(unit.entity.weapons?unit.id+':'+part:unit.id);
  if(!state)return;
  state.age=0;state.life=.26;state.emphasis=1.55;
 }
 paint(s){
  const fade=Math.max(0,1-s.age/ENEMY_FLASH.seconds);
  const emphasis=ENEMY_FLASH.intensity*(s.headshot?1.6:1)*(s.emphasis??1)*fade*fade;
  for(const {material,color,emissive} of s.copies){
   if(color&&!emissive)material.color.copy(color).lerp(this.color,Math.min(.92,emphasis*.42));
   if(emissive){
    material.emissive.copy(emissive).lerp(this.color,Math.min(1,emphasis));
    material.emissiveIntensity=emphasis;
   }
  }
  for(const {mesh,material} of s.materials)mesh.material=material;
  s.painted=true;
 }
 update(dt){this.clock+=dt;
  const step=Math.max(0,dt);
  for(const [id,s] of this.states){
   this.restore(s);s.life-=step;s.age+=step;
   if(s.life<=1e-8||!s.unit.alive||s.part&&s.unit.entity.isPartAvailable?.(s.part)===false)this.release(id,s);
   else if(!s.unit.entity.suppressDamageFlash&&!s.unit.entity.pulseCharging)this.paint(s);
  }
 }
 diagnostics(){return{dashTargets:this.dashTargets,active:this.states.size,hits:this.hits,color:ENEMY_FLASH.color,seconds:ENEMY_FLASH.seconds,targets:[...this.states.values()].map(s=>({id:s.unit.id,part:s.part,remaining:s.life,age:s.age,materials:s.materials.length}))};}
}
