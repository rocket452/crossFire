// Luxmancer's Solar Blink can target a Dreadnought's upper hull and shows the normal rooftop marker there.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import * as T from '../dist/vendor/three.module.js';
registerHooks({resolve(name,context,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,context);}});
const {LuxPlayer}=await import('../dist/luxmancer.js');
const q=new T.Quaternion().setFromEuler(new T.Euler(0,.4,.05));
const deck={isPlatform:true,id:'dreadnought-deck-0',size:[20,1,40],body:{position:new T.Vector3(0,60,80),quaternion:q},isActive:()=>true};
const camera=new T.PerspectiveCamera();camera.near=.1;camera.position.set(0,2,0);
const marker={visible:false,position:new T.Vector3(),scale:{setScalar(){}},};marker.position.set=function(x,y,z){this.x=x;this.y=y;this.z=z;};
const p=Object.assign(Object.create(LuxPlayer.prototype),{camera,roofMarker:marker,anchor:null,blinkCooldown:0,getPlatforms:()=>[deck],hero:{root:{position:new T.Vector3(0,0,0)},energy:100},canStartBlink:()=>true});
const dir=new T.Vector3(0,60,80).normalize();
const hit=p.deckBlinkTarget(dir);
assert(hit,'aiming at the deck gives a landing');
assert(Math.abs(hit.landing.y-60)<3,'landing is on the deck top: '+hit.landing.y);
const away=p.deckBlinkTarget(new T.Vector3(1,0,0));assert.equal(away,null,'aiming elsewhere gives nothing');
deck.isActive=()=>false;assert.equal(p.deckBlinkTarget(dir),null,'inactive decks are ignored');
console.log('PASS Luxmancer deck blink target');
