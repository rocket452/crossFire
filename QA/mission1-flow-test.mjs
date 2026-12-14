import assert from 'node:assert/strict';
import {Mission1Flow,MISSION1} from '../dist/mission1-battle.js';
// Mission 1 phases: waiting -> battle -> reinforcements -> complete, never skipping or flickering.
for(const fps of [30,60,120]){
 const dt=1/fps,flow=new Mission1Flow();
 const run=(seconds,state)=>{let last=null;for(let i=0;i<Math.round(seconds*fps);i++){const e=flow.step(dt,state);if(e)last=e;}return last;};
 assert.equal(run(5,{firstAlive:false}),null,'nothing happens before the mission starts');assert.equal(flow.phase,'waiting');
 assert(flow.start());assert(!flow.start(),'starts once');assert.equal(flow.phase,'battle');
 // Enemies alive: stays in phase 1, even with brief clear gaps shorter than the delay.
 assert.equal(run(10,{firstAlive:true}),null);
 assert.equal(run(MISSION1.reinforceDelay*.5,{firstAlive:false}),null);assert.equal(run(1,{firstAlive:true}),null);assert.equal(flow.phase,'battle','a short gap does not advance');
 // Cleared for the whole delay: reinforcements exactly once.
 assert.equal(run(MISSION1.reinforceDelay-.5,{firstAlive:false}),null,'the longer gap is respected');assert.equal(run(1,{firstAlive:false}),'reinforce');assert.equal(flow.phase,'reinforcements');
 assert.equal(run(3,{firstAlive:false,secondSpawned:false,secondAlive:false}),null,'cannot complete before the force has spawned');
 assert.equal(run(20,{secondSpawned:true,secondAlive:true}),null);
 assert.equal(run(MISSION1.clearDelay+.5,{secondSpawned:true,secondAlive:false}),'complete');assert.equal(flow.phase,'complete');
 assert.equal(run(10,{secondSpawned:true,secondAlive:false}),null,'completes once');
 flow.reset();assert.equal(flow.phase,'waiting');
}
assert.ok(Number.isFinite(MISSION1.postRollSeconds)&&MISSION1.postRollSeconds>=14.5,'post-roll dialogue is timed before the report');
console.log('PASS Mission 1 flow: phases advance once, tolerate gaps, need the second force to spawn, complete once');
