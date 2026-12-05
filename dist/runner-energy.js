export const RUNNER_ENERGY=Object.freeze({capacity:100,attackCost:17.5,beamDrainPerSecond:17.5,perMetre:100/(46*6),
 // Shift boost (Volt's dash) earns charge this much faster per metre than plain running.
 boostEarnRate:1.1});
export class RunnerEnergy {
 constructor(){this.reset();}
 reset(){this.amount=0;this.gained=0;this.spent=0;this.discharges=0;this.beamSpent=0;}
 get beamReady(){return this.amount>1e-8;}
 get ready(){return this.amount>=RUNNER_ENERGY.attackCost-1e-8;}
 earn(distance,dt,{surface=true,moving=true,dashing=false,dashMultiplier=0,boost=false,momentum=1}={}){
  // Count real surface travel; reject teleports, passive falls and wall pushing.
  if(!surface||dt<=0||!Number.isFinite(distance)||distance<=0)return 0;
  if(dashing?dashMultiplier<=0:!moving||distance>48*dt+.02)return 0;
  const scale=(this.liberation?.earnScale?.()??1)*(dashing?1:Math.max(1,momentum));let next=Math.min(RUNNER_ENERGY.capacity,this.amount+distance*RUNNER_ENERGY.perMetre*(dashing?dashMultiplier:boost?RUNNER_ENERGY.boostEarnRate:1)*scale);if(RUNNER_ENERGY.capacity-next<1e-8)next=RUNNER_ENERGY.capacity;const gain=next-this.amount;
  this.liberation?.overflow(distance*RUNNER_ENERGY.perMetre*(dashing?dashMultiplier:boost?RUNNER_ENERGY.boostEarnRate:1)-gain);
  this.amount=next;this.gained+=gain;return gain;
 }
 // City Liberation Loadout passives: costFactor(cost) is the share of a cost actually taken from the tank (cheaper
 // or dearer, part paid from a reserve); afterSpend settles it; earnScale() scales charge gained by running.
 factor(cost){return this.liberation?.loadout?this.liberation.costFactor?.(cost)??1:1;}
 // Returns the charge actually taken (truthy) or false. `raw` ignores loadout cost modifiers (Thunder Punch dumps all).
 spend(cost=RUNNER_ENERGY.attackCost,{raw=false}={}){if(!Number.isFinite(cost)||cost<=0)return false;const q=raw?1:this.factor(cost),need=cost*q;if(this.amount<need-1e-8)return false;this.amount=Math.max(0,this.amount-need);this.spent+=need;this.discharges++;if(!raw)this.liberation?.afterSpend?.(cost,need);return need>0?need:true;}
 // Returns the nominal drain covered (beam damage follows it), whatever share the loadout took from the tank.
 drainBeam(cost){if(!Number.isFinite(cost)||cost<=0)return 0;const q=this.factor(cost),want=cost*q,spent=Math.min(this.amount,want);this.amount=Math.max(0,this.amount-spent);if(this.amount<1e-8)this.amount=0;this.spent+=spent;this.beamSpent+=spent;if(q!==1)this.liberation?.afterSpend?.(want>0?cost*spent/want:0,spent);return q>0?spent/q:spent;}
 diagnostics(){return{amount:this.amount,capacity:RUNNER_ENERGY.capacity,attackCost:RUNNER_ENERGY.attackCost,ready:this.ready,beamReady:this.beamReady,beamDrainPerSecond:RUNNER_ENERGY.beamDrainPerSecond,beamSpent:this.beamSpent,gained:this.gained,spent:this.spent,discharges:this.discharges,perMetre:RUNNER_ENERGY.perMetre};}
}
