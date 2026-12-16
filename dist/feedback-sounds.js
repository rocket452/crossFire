// Delegation survives dialog re-renders. Only user navigation (not autofocus,
// or moving between children of the same button) gets a focus tick.
export function installMenuFeedback(doc,sound){
 const menu='dialog[open], .hero-down:not([hidden]), [role="menu"]';
 const control=target=>{
  const item=target.closest?.('button,a[href],select,input,[role="button"],[role="menuitem"]');
  return item?.closest(menu)&&!item.matches(':disabled,[aria-disabled="true"]')?item:null;
 };
 const play=name=>sound.play(name,{ui:true});
 let navigating=false;
 doc.addEventListener('keydown',e=>{
  navigating=e.key==='Tab'||e.key.startsWith('Arrow');
  if(e.repeat)return;
  if(e.key==='Escape'&&doc.querySelector('dialog[open]:not(.mission-report):not(#defense-result)'))play('uiBack');
  if(e.key==='Enter'&&e.target.closest?.('.defense-title[open]')&&!e.target.closest('[data-title-resume],[data-title-options]'))play('uiConfirm');
 },true);
 doc.addEventListener('pointerdown',()=>{navigating=false;},true);
 doc.addEventListener('focusin',e=>{
  if(navigating&&control(e.target))play('uiFocus');
  navigating=false;
 },true);
 doc.addEventListener('pointerover',e=>{
  if(e.pointerType!=='mouse')return;
  const item=control(e.target);
  if(item&&!item.contains(e.relatedTarget))play('uiFocus');
 },true);
 doc.addEventListener('click',e=>{
  const item=control(e.target);
  if(!item||!e.isTrusted||item.matches('select,input[type="range"],.loadout-screen [data-hero],.loadout-screen [data-deploy]'))return;
  const back=item.matches('[data-back],[data-close],[data-cancel],[data-quit],[data-down="quit"],[data-options-close],[data-restart-cancel],[data-pause="back"],[data-pause="resume"]');
  play(back?'uiBack':'uiConfirm');
 },true);
}

// Sample only the controlled actor after simulation. Accumulate actual travel
// (not held keys), with a stride floor in time for super-speed movement.
export class MovementFeedback{
 constructor(sound){this.sound=sound;this.reset();}
 reset(){this.hero=null;this.distance=0;this.elapsed=0;this.air=0;this.side=0;}
 update(hero,dt){
  const m=hero?.motion,p=hero?.player,at=hero?.root?.position;
  if(!at||hero.ragdoll?.active||hero.dash?.active||m?.dash||m?.fallingCut||m?.knockback||m?.body?.knockback||
     hero.boostWas||hero.solarMode==='flight'||hero.solarMode==='landing'||hero.preferences?.sound===false||
     hero.lunge||hero.gdash||hero.clawDash>0||hero.pounce||hero.latched||hero.diving){
   if(this.hero)this.reset();
   return;
  }
  // Volt and Kage have ground/air motion, Vampire has a separate bat
  // flight state, and Rift and Lux share the grounded player controller.
  const mode=m?.mode??(hero.form==='falling'?'air':hero.form)??(typeof p?.grounded==='boolean'?(p.grounded?'ground':'air'):null);
  if((mode!=='ground'&&mode!=='air')||hero.form==='air'){this.reset();return;}
  const travel=Math.hypot(at.x-this.x,at.z-this.z);
  const jump=m?.jumpCount??p?.jumpCount??0;
  const ground=mode==='ground';
  if(this.hero!==hero||travel>Math.max(3,dt*100)){
   this.reset();this.hero=hero;
  }else if(!ground){
   this.air+=dt;this.distance=this.elapsed=0;
   if(jump>this.jump||(this.ground&&hero.form==='falling'&&hero.lastEvent==='jump'))
    this.sound.play('jumpTakeoff',{at});
  }else if(!this.ground){
   if(this.air>.095)this.sound.play('playerLand',{at});
   this.air=0;
  }else if(travel>.001){
   this.distance+=travel;this.elapsed+=dt;
   if(this.distance>=3.2&&this.elapsed>=.15){
    this.sound.play('footstep',{at,variant:this.side});
    this.side^=1;this.distance=Math.max(0,Math.min(this.distance-3.2,.6));this.elapsed=0;
   }
  }else this.distance=this.elapsed=0;
  this.x=at.x;this.z=at.z;this.ground=ground;this.jump=jump;
 }
}
