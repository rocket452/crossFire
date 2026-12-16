// Mid-mission checkpoints. A mission calls `checkpoints.reach(id,label)` at a natural transition (a boss down, a wave cleared).
// After a defeat the player may restart from the latest one: the page reloads straight into the mission and the mission
// fast-forwards to that point (`resume`). A full restart is still offered, and is the only way to get an uninterrupted score.
export const CHECKPOINT_KEY='crossfire.checkpoint';
export class MissionCheckpoints{
 constructor(){this.latest=null;this.onReach=null;this.resumed=0;}
 // The start of a mission is implicit; `reach` only records later points.
 reach(id,label){
  if(this.latest?.id===id)return false;
  this.latest={id,label};this.onReach?.(this.latest);return true;
 }
 // After a resume the restored checkpoint stays the latest one, so dying again offers the same point.
 restore(cp,count=1){this.latest=cp?{id:cp.id,label:cp.label}:null;this.resumed=count;}
 reset(){this.latest=null;this.resumed=0;}
 // What the restart payload carries; null when no checkpoint has been reached.
 payload(stats){return this.latest?{id:this.latest.id,label:this.latest.label,stats:this.latest.stats||stats||null,resumed:this.resumed}:null;}
}
// Stats snapshot taken when a checkpoint is reached (MissionStats.snapshot) and restored after the reload (MissionStats.restore).
export const checkpointNote=n=>n>0?`Checkpoint restarts: ${n} · no medal (restart the whole mission for an uninterrupted score)`:'';
