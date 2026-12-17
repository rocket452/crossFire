// Mid-mission checkpoints: registry, score carry-over (no medal after a checkpoint restart), Mission 1 and 2 reach/resume.
import assert from 'node:assert/strict';
globalThis.document={getElementById:()=>null};
const {MissionCheckpoints}=await import('../dist/mission-checkpoints.js?v=ckpt-1');
const {MissionStats}=await import('../dist/mission-report.js?v=legion-1');
// registry
const c=new MissionCheckpoints();const seen=[];c.onReach=cp=>{cp.stats={k:1};seen.push(cp.id);};
assert.equal(c.payload(),null,'no checkpoint at the start: only a full restart');
assert(c.reach('a','First'));assert(!c.reach('a','First'),'a checkpoint is reached once');assert(c.reach('b','Second'));
assert.deepEqual(seen,['a','b']);assert.equal(c.latest.id,'b');assert.deepEqual(c.payload().stats,{k:1});
c.restore(c.payload(),1);assert.equal(c.latest.label,'Second');assert.equal(c.payload().resumed,1);c.reset();assert.equal(c.latest,null);
// stats: snapshot at the checkpoint, restore after the reload, no medal
const s=new MissionStats();s.start(100);s.kills=7;s.damageDealt=900;s.damageTaken=300;
const snap=s.snapshot(160);assert.equal(snap.seconds,60);
const t=new MissionStats();t.start(0);t.restore({...snap,restarts:0},500);
assert.equal(t.kills,7);assert.equal(t.checkpointRestarts,1);assert.equal(t.startTime,440);
const r=t.finish(500+100);assert.equal(r.seconds,160,'time continues from the checkpoint, not from the failed attempt');
assert.equal(r.checkpointRestarts,1);assert.equal(r.medal,null,'no medal after a checkpoint restart');
const u=new MissionStats();u.start(0);assert.equal(u.finish(100).medal,'gold','uninterrupted runs still medal');
// Mission 1
const {Mission1Battle}=await import('../dist/mission1-battle.js?v=legion-1');
const walker={dead:false,root:{visible:true},combatUnit:{alive:true,shapes:[1]}};
const calls=[];
const mk=()=>Object.assign(Object.create(Mission1Battle.prototype),{options:{walker,hasBastion:true},checkpoints:new MissionCheckpoints(),
 bruisers:{members:[{reset:()=>calls.push('b')}]},drones:[{actor:{reset:()=>calls.push('d')}}],flow:{phase:'battle'},dialogue:{clear(){}},
 spawnReinforcements(){calls.push('spawn');this.secondSpawned=true;},secondForceDefeated(){calls.push('second');this.bastionIn=8;}});
let m=mk();assert.equal(m.resume('nope'),false);
assert(m.resume('walker'));assert(walker.dead&&!walker.root.visible&&!walker.combatUnit.alive,'Siege Walker stays down');
assert.equal(m.flow.phase,'reinforcements');assert(calls.includes('spawn')&&calls.includes('b')&&calls.includes('d'),'phase-1 force cleared, reinforcements spawned');
calls.length=0;m=mk();assert(m.resume('reinforcements'));assert.equal(m.flow.phase,'complete');assert(calls.includes('second'));assert(m.bastionIn<=3,'Bastion follows quickly');
// Mission 2
const {Mission2Battle}=await import('../dist/mission2-battle.js?v=legion-1');
const ships=[0,1,2,3].map(()=>({engaged:false,arrived:false,ship:{reset(){this.mode='inactive';},root:{visible:true},mode:'active'}}));
const m2=Object.assign(Object.create(Mission2Battle.prototype),{ships,checkpoints:new MissionCheckpoints(),intro:{skip(){this.skipped=true;}},dialogue:{clear(){}}});
assert(m2.resume('two-down'));assert.equal(m2.destroyedDreadnoughts,2);assert(ships[0].engaged&&ships[1].engaged&&!ships[2].engaged);assert(m2.intro.skipped);assert.equal(m2.remaining(),2);
assert.equal(m2.resume('missing'),false);
console.log('PASS mid-mission checkpoints: registry, score carry-over, Mission 1 and 2 resume');
