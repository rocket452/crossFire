// Insulated Bomb: Electric Bomb variant with half damage and no self-stun.
import assert from 'node:assert/strict';import fs from 'node:fs';
import {ABILITIES} from '../dist/loadout-catalog.js';
const bomb=ABILITIES.find(a=>a.id==='volt-bomb'),v=bomb.variants.find(x=>x.id==='insulated-bomb');
assert(v&&v.params.damage===.5&&v.params.selfStun===0);
assert.equal(bomb.variants.find(x=>x.id==='classic-bomb').params?.damage,undefined,'classic bomb keeps full damage and self-stun');
const src=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
assert(src.includes("param('volt-bomb','damage',1)")&&src.includes("param('volt-bomb','selfStun',1)"));
console.log('PASS insulated bomb: half damage, no self-stun, classic unchanged');
// Capacitor Bomb: 30% smaller blast, still stuns, the stun restores 50 charge.
const cap=bomb.variants.find(x=>x.id==='capacitor-bomb');assert(cap&&cap.params.radius===.7&&cap.params.stunCharge===50&&cap.params.selfStun===undefined);
const vb=fs.readFileSync(new URL('../dist/volt-bomb.js',import.meta.url),'utf8');
assert.equal(vb.split('this.config.radius*this.radiusScale').length-1,3,'marker, blast visuals and blast radius all scale');
assert(src.includes("param('volt-bomb','stunCharge',0)")&&src.includes("param('volt-bomb','radius',1)"));
console.log('PASS capacitor bomb: radius x0.7, stun still applies, +50 charge');
// Reckless Punch: +30% damage, 30% of it back at Volt, and a ragdoll.
const tp=ABILITIES.find(a=>a.id==='thunder-punch').variants.find(x=>x.id==='reckless-punch');assert(tp&&tp.params.damage===1.3&&tp.params.selfShare===.3);
assert(src.includes("param('thunder-punch','selfShare',0)")&&src.includes("this.pendingKnock")&&src.includes("this.knockdown(v)")&&src.includes("param('thunder-punch','damage',1)"));
console.log('PASS reckless punch: +30% damage, 30% self damage, ragdoll');
// Anchored Punch: twice the charge rate, rooted while holding.
const ap=ABILITIES.find(a=>a.id==='thunder-punch').variants.find(x=>x.id==='anchored-punch');assert(ap&&ap.params.rate===2&&ap.params.rooted===true);
const tpSrc=fs.readFileSync(new URL('../dist/thunder-punch.js',import.meta.url),'utf8');
assert(tpSrc.includes('options?.rate??1')&&src.includes("param('thunder-punch','rooted',false)"));
const {ThunderPunch}=await import('../dist/thunder-punch.js'),{Scene}=await import('../dist/vendor/three.module.js');
const mk=()=>{const e={amount:100,spent:0,spend(c){this.amount-=c;return true;}};const t=new ThunderPunch(new Scene());t.beginHold(e);return t;};
const a1=mk(),b1=mk();a1.stepHold(.2);b1.stepHold(.2,{rate:2});assert(b1.hold.spent-25>1.9*(a1.hold.spent-25),'rate 2 charges twice as fast');
console.log('PASS anchored punch: 2x charge rate, rooted');
// Electromagnetic Disruption extends the stun of Volt's stunning abilities by 50%.
assert(/emStunScale\(\)\{return this\.liberation\?\.loadout\?\.has\('em-disruption'\)\?1\.5:1;\}/.test(src)&&src.split('this.emStunScale()').length-1===4);
const {weldStun}=await import('../dist/runner-welder.js');let got=0;const unit={kind:'robot',alive:true,entity:{stun:s=>{got=s;}}};
weldStun({unit},10,[],0,1);const base=got;weldStun({unit},10,[],0,1.5);assert(Math.abs(got-base*1.5)<1e-9,'Shock stun scales');
console.log('PASS em-disruption extends ability stuns by 50%');
