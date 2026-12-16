import {RUNNER_ENERGY} from './runner-energy.js?v=r374x';
export const RUNNER_BEAM=Object.freeze({range:50.05,drainPerSecond:RUNNER_ENERGY.beamDrainPerSecond,tapSeconds:.08});
// The beam follows Volt's stored energy (0..1 of the tank): a heavy, thick beam when full, thinning to a weak thread when nearly
// empty. width multiplies the drawn thickness, damage multiplies what it deals (set both ends of damage to 1 for a purely visual change).
export const BEAM_SCALE=Object.freeze({minWidth:.3,maxWidth:3.2,minDamage:.6,maxDamage:1.25,curve:1.35});
// The primary-fire impact (the contact sphere and light, plus the lightning burst on a hit robot) grows with the same energy
// curve as the beam's width: about 0.45x at a trickle of energy up to about 1.6x at full charge.
export const IMPACT_SCALE=Object.freeze({min:.45,max:1.6});
export const impactScale=(level,c=BEAM_SCALE,s=IMPACT_SCALE)=>s.min+(s.max-s.min)*Math.pow(Math.min(1,Math.max(0,level)),c.curve);
export function beamLook(level,c=BEAM_SCALE){
 const p=Math.pow(Math.min(1,Math.max(0,level)),c.curve),lerp=(a,b)=>a+(b-a)*p;
 return{p,width:lerp(c.minWidth,c.maxWidth),damage:lerp(c.minDamage,c.maxDamage)};
}
// Manual trigger: no wind-up, minimum reserve or recovery between activations.
export class RunnerBeam {
 constructor(){this.reset();}
 reset(){this.activations=0;this.secondsFired=0;this.cancel();}
 cancel(){this.phase='idle';}
 step(dt,requested,energy){
  if(!requested){this.cancel();return{phase:'idle',damageSeconds:0};}
  if(dt<=0){this.phase='idle';return{phase:'idle',damageSeconds:0};}
  if(!energy.beamReady){this.phase='idle';return{phase:'idle',damageSeconds:0};}
  const spent=energy.drainBeam(Math.max(0,dt)*RUNNER_BEAM.drainPerSecond),damageSeconds=spent/RUNNER_BEAM.drainPerSecond;
  if(damageSeconds>0){if(this.phase!=='firing')this.activations++;this.phase='firing';this.secondsFired+=damageSeconds;}
  else this.phase='idle';
  return{phase:damageSeconds>0?'firing':'idle',damageSeconds};
 }
 diagnostics(){return{mode:'sustained',phase:this.phase,seconds:0,cooldown:0,cooldownSeconds:0,bursts:this.activations,activations:this.activations,secondsFired:this.secondsFired,drainPerSecond:RUNNER_BEAM.drainPerSecond};}
}
