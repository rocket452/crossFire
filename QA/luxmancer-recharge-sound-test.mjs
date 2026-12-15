import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../dist/vendor/three.module.js';
import {Luxmancer,LuxPlayer} from '../dist/luxmancer.js';

// Exercise the real Solar Communion controller without requiring a character GLB.
const calls=[];
const hero={
 root:new T.Group(),energy:10,solarMode:null,windup:0,lowEnergyTime:0,enabled:true,active:true,
 effects:{cast(){},reset(){}},solarEffects:{reset(){}},
 setRadiance(){},clearLocks(){},clearLance(){},rechargeSound:{hold(active){calls.push(active);}},
 ragdoll:{cancel(){},immune:false,start(){return true;}},shots:[],character:{reset(){}},judgment:{reset(){}},
 get solarRecharge(){return 25;}
};
hero.root.position.y=.1;
const player=Object.assign(Object.create(LuxPlayer.prototype),{
 hero,grounded:true,keys:new Set(),taps:new Set(),stick:{value:{x:0,y:0}},vertical:0,yaw:0,
 roofMarker:{visible:false},carryDeck(){},clamp:v=>v,landOnDeck:()=>false,roofBelow:()=>null,sweep:()=>null,terrain:()=>0
});
hero.player=player;
const tick=(sprinting=false)=>player.solarMovement(1/60,false,sprinting);

player.keys.add('KeyR');
tick();
assert.equal(hero.solarMode,'communion');
assert.equal(calls.at(-1),true,'the clip starts with the gathering windup');
assert(hero.windup>0,'sound does not wait for actual energy gain');
tick();
assert.equal(calls.at(-1),true,'the held clip continues while recharging');

player.keys.delete('KeyR');tick();
assert.equal(hero.solarMode,null);
assert.equal(calls.at(-1),false,'releasing Recharge fades the clip');

player.keys.add('KeyR');tick();tick(true);
assert.equal(hero.solarMode,null);
assert.equal(calls.at(-1),false,'sprinting interrupts the recharge audio');

player.keys.add('KeyR');tick();player.grounded=false;hero.root.position.y=10;tick();
assert.equal(hero.solarMode,null);
assert.equal(calls.at(-1),false,'losing ground interrupts the recharge audio');

player.grounded=true;hero.root.position.y=.1;tick();
assert.equal(calls.at(-1),true);
Luxmancer.prototype.knockdown.call(hero,new T.Vector3(0,1,0));
assert.equal(calls.at(-1),false,'knockdown interrupts the recharge audio');

player.grounded=true;hero.root.position.y=.1;player.keys.add('KeyR');tick();
assert.equal(calls.at(-1),true);
Luxmancer.prototype.reset.call(hero);
assert.equal(calls.at(-1),false,'hero reset stops the recharge audio');

const file='dist/audio/sfx/luxmancer-recharge.mp3',bytes=fs.readFileSync(file);
assert(bytes.length>100000,'the supplied MP3 is present in the private runtime audio folder');
assert.equal(bytes[0],0xff);assert.equal(bytes[1]&0xe0,0xe0,'the runtime asset is an MPEG audio stream');
console.log('PASS Luxmancer recharge sound starts with Communion, loops through the channel, and stops on release, sprint, airborne, knockdown and reset');
