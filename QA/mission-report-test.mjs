import assert from 'node:assert/strict';
import {MissionStats,scoreMission,MISSION_SCORE as C,formatTime} from '../dist/mission-report.js';
const fast=scoreMission({seconds:200,kills:20,damageDealt:50000,damageTaken:0});
assert.equal(fast.points.speed,C.speedMax);assert.equal(fast.points.care,C.careMax);assert.equal(fast.total,C.clear+20*C.perKill+C.speedMax+C.careMax);assert.equal(fast.grade,'S');
const slow=scoreMission({seconds:1200,kills:20,damageDealt:1,damageTaken:C.damageHalf*10});
assert.equal(slow.points.speed,0);assert.ok(slow.points.care<5);assert.ok(['C','D'].includes(slow.grade));
const mid=scoreMission({seconds:(C.fastSeconds+C.slowSeconds)/2,kills:0,damageDealt:0,damageTaken:C.damageHalf});
assert.equal(mid.points.speed,C.speedMax/2);assert.equal(mid.points.care,C.careMax/2);
assert.ok(scoreMission({seconds:300,kills:10,damageDealt:0,damageTaken:100}).total>scoreMission({seconds:300,kills:10,damageDealt:0,damageTaken:2000}).total,'less damage scores more');
assert.ok(scoreMission({seconds:250,kills:10,damageDealt:0,damageTaken:0}).total>scoreMission({seconds:600,kills:10,damageDealt:0,damageTaken:0}).total,'faster scores more');
const s=new MissionStats();s.kill({});s.dealt(5);s.taken(5);assert.equal(s.kills,0,'nothing counts before the mission starts');
s.start(100);const u={};s.kill(u);s.kill(u);s.kill({});s.dealt(300.4);s.dealt(-5);s.taken(50);
const r=s.finish(190);assert.equal(r.kills,2,'each enemy counts once');assert.equal(r.seconds,90);assert.equal(r.damageDealt,300);assert.equal(r.damageTaken,50);
s.kill({});s.dealt(999);assert.equal(s.kills,2,'stats freeze at completion');assert.equal(s.finish(500),null,'finishes once');
assert.equal(formatTime(75),'1:15');
console.log('PASS mission report: scoring rewards speed and low damage taken, stats count once and freeze at completion');
{const m=await import('../dist/mission-report.js');const at=s=>m.scoreMission({seconds:s,kills:0,damageDealt:0,damageTaken:0}).medal;
 assert.deepEqual([at(200),at(240),at(241),at(480),at(481),at(720),at(721)],['gold','gold','silver','silver','bronze','bronze',null],'medal thresholds 4:00 / 8:00 / 12:00');}
