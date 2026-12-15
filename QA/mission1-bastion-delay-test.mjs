import assert from 'node:assert/strict';
globalThis.document={getElementById:()=>null};
const {Mission1Battle,MISSION1}=await import('../dist/mission1-battle.js');
assert.equal(MISSION1.bastionDelay,8);
const lines=[],music=[];let step=null;const track=name=>({play:o=>music.push([name,'play',o?.fadeIn,performance.now()]),stop:sec=>music.push([name,'stop',sec])});
const m=Object.assign(Object.create(Mission1Battle.prototype),{
 options:{hasBastion:true,bastionDefeated:()=>false},onEvent:()=>{},result:null,bastionReleased:false,bastionIn:0,reportIn:0,
 bruisers:{update(){}},reinforcements:{update(){},members:[]},flightDrones:[],reinforcementDrones:[],ronin:{spawned:false},skitters:[],
 getTargets:()=>[],firstAlive:()=>false,secondAlive:()=>false,secondSpawned:true,flow:{step:()=>{const e=step;step=null;return e;}},
 showDialogue:t=>lines.push(t?.text||t),stepDialogue(){},music:track('battle'),bastionMusic:track('bastion')});
Object.defineProperty(m,'started',{value:true});
step='complete';m.update(1/30,0);
assert.ok(!m.bastionReleased&&!lines.length,'second force down: no Bastion yet');
assert.deepEqual(music,[['battle','stop',MISSION1.musicFadeSeconds]],'the battle track fades out; the Bastion theme has not started (silence)');
let t=1/30;while(!m.bastionReleased&&t<10){m.update(1/30,t);t+=1/30;}
assert.ok(m.bastionReleased,'Bastion called in');assert.ok(Math.abs(t-8)<.1,'after 8 s ('+t.toFixed(2)+')');
assert.ok(MISSION1.bastionDelay-MISSION1.musicFadeSeconds>=5,'five seconds of silence between the tracks (2 s + 3 s extra)');
assert.deepEqual(music.slice(1).map(x=>x.slice(0,3)),[['bastion','play',MISSION1.bastionMusicSwell]],'the Bastion theme starts silent and swells when the Bastion is called in');
assert.equal(lines.length,1);assert.match(lines[0],/Bastion|know what that is/);assert.equal(m.result,null,'mission continues');
for(let i=0;i<300;i++)m.update(1/30,t);assert.equal(lines.length,1,'announced once');
console.log('PASS music fades, then silence, then swells; Mission 1: Bastion dropship called in 8 s after the second force falls');
