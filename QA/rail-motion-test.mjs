import assert from 'node:assert/strict';
import {RailMotion} from '../dist/rail-motion.js';

const drive={push:true,rail:true};
function ride(sim,seconds,input=drive,hz=60){
 for(let n=0;n<Math.round(seconds*hz);n++)sim.update(1/hz,input);
}
{
 const r=new RailMotion({floor:()=>.16,wall:(a,b)=>b.z<-.3,resolve(){}});
 ride(r,3);
 assert.equal(r.tracks.length,0,'blocked casts cannot accumulate empty tracks');
 assert.equal(r.mode,'ground');
 assert.equal(r.z,0);
}
let baseline;
for(const hz of [30,60,120]){
 const r=new RailMotion();
 ride(r,3,drive,hz);
 const speed=r.speed;
 ride(r,.1,{...drive,slope:1},hz);
 assert.equal(r.pitch,0,'already laid segments cannot bend');
 ride(r,.4,{...drive,slope:1},hz);
 ride(r,.9,drive,hz);
 assert(r.y>5&&r.speed<speed,'climbing spends momentum');
 const pose=[r.y,r.z,r.speed];
 baseline??=pose;assert.deepEqual(pose,baseline);
 ride(r,.5,{...drive,slope:-1},hz);
 ride(r,.6,{...drive,slope:1,crouch:true},hz);
 const downhill=r.speed;
 ride(r,.1,drive,hz);
 assert(r.speed>downhill+2&&r.notice.startsWith('Pump'));
}
{
 const r=new RailMotion();
 ride(r,3);ride(r,2,{...drive,slope:1});
 assert(r.speed<0,'holding uphill eventually rolls back even with push');
}
for(const lean of [0,1]){
 const r=new RailMotion();
 ride(r,4);ride(r,2.25,{...drive,turn:1,lean});
 assert.equal(r.mode,lean?'rail':'wipeout');
}
{
 const r=new RailMotion();
 ride(r,3);ride(r,.5,{...drive,slope:1});ride(r,1);
 const height=r.y;
 ride(r,.45,{jump:true});
 assert.equal(r.mode,'air');assert(r.vy<0&&r.y>height);
 ride(r,.44,{rail:true});
 assert.equal(r.mode,'rail');assert.equal(r.notice,'Clean catch');
 assert(r.y<=height+.001,'jumping cannot generate altitude');
 assert.equal(r.tracks.length,2);
 ride(r,7);assert.equal(r.tracks.length,1);
 assert(r.track.points.length<200,'old terrain is retired');
 r.reset();assert.equal(r.tracks.length,0);
}
{
 const r=new RailMotion();
 ride(r,3);ride(r,.5,{...drive,slope:1});ride(r,1);
 const x=r.x;
 ride(r,.5,{turn:1,jump:true});ride(r,.4,{rail:true});
 assert.equal(r.mode,'air','a sideways catch misses');
 assert.equal(r.x,x,'turning in the air cannot redirect the jump');
}
{
 const r=new RailMotion();
 ride(r,3);ride(r,.5,{...drive,slope:1});ride(r,1);
 const old=r.track;
 // Drop across an existing track without a fresh build input.
 r.launch(0);r.y+=1;r.vy=-2;r.held.rail=true;
 ride(r,.3,{rail:true});
 assert.equal(r.track,old);assert.equal(r.tracks.length,1);
}
console.log('PASS rail commitment, speed, stalls, pumping, balance, catches, lifetime and frame-rate consistency');
