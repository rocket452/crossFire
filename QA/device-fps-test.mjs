import assert from 'node:assert/strict';
import {DeviceSample} from '../dist/device-fps.js';
for(const hz of [20,30,60,90,120]){
 const test=new DeviceSample();
 let now=0;
 test.frame(now,false,1);
 now+=10000;
 for(let i=0;i<hz*36;i++){
  if(i===hz*8){
   test.frame(now,false,1);now+=50000;
  }
  now+=1000/hz;test.frame(now,true,i>hz*10?.75:1);
 }
 const result=test.result;
 assert.ok(Math.abs(result.fps-hz)<1e-6);
 assert.ok(Math.abs(result.p95-1000/hz)<1e-6);
 assert.equal(result.minRatio,.75);assert.equal(result.maxRatio,1);
 assert.ok(result.seconds>=30&&result.seconds<30.06);
 test.frame(now+2000,true,1);
 assert.equal(test.result,result);
}
const slow=new DeviceSample(0,1900);
slow.frame(0,true,1);
for(let i=1;i<=90;i++)slow.frame(10*i,true,1);
for(let i=1;i<=10;i++)slow.frame(900+100*i,true,1);
assert.equal(slow.result.p95,100);
assert.equal(slow.result.p99,100);
assert.equal(slow.result.frames,100);
console.log('PASS warm-up, pauses, refresh rates, resolution tracking and slow frames');
