// Heroes cannot walk through enemies (dist/hero-enemy-contact.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {HeroEnemyContact,HERO_ENEMY_CONTACT as C,pushFromShape} from '../dist/hero-enemy-contact.js';

const box=(x,y,z,hx,hy,hz,yaw=0)=>({center:new THREE.Vector3(x,y,z),half:{x:hx,y:hy,z:hz},rotation:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw)});
const enemy=(id,shapes,extra={})=>({id,kind:'robot',alive:true,shapes,entity:{root:{visible:true}},...extra});
const hero={root:{position:new THREE.Vector3()}};
const walk=(contact,units,from,dir,speed=10,seconds=3)=>{const body={p:{...from},v:{x:dir.x*speed,y:0,z:dir.z*speed}};let pushes=0;
 for(let t=0;t<seconds;t+=1/60){body.v.x=dir.x*speed;body.v.z=dir.z*speed;body.p.x+=body.v.x/60;body.p.z+=body.v.z/60;if(contact.update(hero,units,body).contacts)pushes++;}return{body,pushes};};

// A Bruiser-sized box: walking straight at it stops at its surface (half + hero radius), never inside.
{const c=new HeroEnemyContact(),bruiser=enemy('bruiser',[box(0,1.5,10,1.2,1.5,1.2)]);let deepest=Infinity;
 const body={p:{x:0,y:0,z:0},v:{x:0,y:0,z:10}};for(let t=0;t<3;t+=1/60){body.v.z=10;body.p.z+=10/60;c.update(hero,[bruiser],body);deepest=Math.min(deepest,10-body.p.z);}
 assert(Math.abs(body.p.z-(10-1.2*C.shrink-C.radius))<.02,'stops at the surface: '+body.p.z.toFixed(3));assert(deepest>=1.2*C.shrink+C.radius-.02,'never inside');
 assert.equal(body.v.z,0,'velocity into the enemy removed');}
// Approaching at an angle: slides along the side instead of stopping dead.
{const c=new HeroEnemyContact(),wall=enemy('boss',[box(0,4,10,6,4,1.5)]),d=new THREE.Vector3(.5,0,1).normalize(),body={p:{x:-1,y:0,z:0},v:{x:0,y:0,z:0}};let inside=0,slid=0;
 for(let t=0;t<2;t+=1/60){body.p.x+=d.x*10/60;body.p.z+=d.z*10/60;c.update(hero,[wall],body);
  if(Math.abs(body.p.x)<6*C.shrink&&Math.abs(body.p.z-10)<1.5*C.shrink+C.radius-.02)inside++;if(Math.abs(body.p.z-(10-1.5*C.shrink-C.radius))<.02)slid++;}
 assert.equal(inside,0,'never inside the boss');assert(slid>20,'slides along its side ('+slid+' frames)');assert(body.p.x>5.4,'and around it: x='+body.p.x.toFixed(2));}
// A turned box (yaw 45°): the push follows its faces.
{const s=box(0,1,0,2,1,.5,Math.PI/4),p={x:.2,y:0,z:-.2},push=pushFromShape(p,s);assert(push,'inside the turned box');
 const n=new THREE.Vector3(0,0,1).applyAxisAngle(new THREE.Vector3(0,1,0),Math.PI/4),dir=new THREE.Vector3(push.x,0,push.z).normalize();
 assert(Math.abs(Math.abs(dir.dot(n))-1)<1e-6,'pushed along the box\'s short axis');}
// Standing on top, or under a flying drone: no push.
{const s=box(0,1,0,1,1,1);assert.equal(pushFromShape({x:0,y:1.9,z:0},s),null,'on top');assert.equal(pushFromShape({x:0,y:-2,z:0},box(0,3.5,0,1,.5,1)),null,'under a drone');}
// Mini-boss with several boxes (legs, torso): blocked by the nearest one.
{const c=new HeroEnemyContact(),ronin=enemy('ronin',[box(-.6,1,20,.4,1,.4),box(.6,1,20,.4,1,.4),box(0,3,20,1,1,.6)]);const {body}=walk(c,[ronin],{x:0,y:0,z:0},new THREE.Vector3(0,0,1),12,3);
 assert(body.p.z<20-.4*C.shrink-.2,'blocked between its legs (gap narrower than the hero): z='+body.p.z.toFixed(2));}
// A tall walker whose leg boxes stop 1.5 m above the street (Astra Ronin): its lowest boxes reach down to its feet.
{const c=new HeroEnemyContact(),legs=[box(-1.5,4.5,30,1,2.6,1.8),box(1.4,3.4,30,1,2.6,1.8),box(0,8,30,1.9,1.75,1.35)],ronin=enemy('ronin',legs,{entity:{root:{visible:true,position:new THREE.Vector3(0,.1,30)}}});
 const body={p:{x:1.4,y:.1,z:30.2},v:null};assert(c.update(hero,[ronin],body).contacts>0,'its shin is solid down to the street');assert(Math.abs(body.p.z-30)>=1.8*C.shrink+C.radius-1e-6||Math.abs(body.p.x-1.4)>=1*C.shrink+C.radius-1e-6,'pushed out of the leg');
 const torsoOnly=enemy('t',[box(0,8,40,1.9,1.75,1.35),box(0,4,40,1,1,1)],{entity:{root:{visible:true,position:new THREE.Vector3(0,.1,40)}}});assert.equal(c.update(hero,[torsoOnly],{p:{x:0,y:.1,z:40},v:null}).contacts>0,true,'lowest box reaches down');
 const drone=enemy('d',[box(0,15.5,50,1.3,.7,1.3)],{entity:{root:{visible:true,position:new THREE.Vector3(0,16,50)}}});assert.equal(c.update(hero,[drone],{p:{x:0,y:.1,z:50},v:null}).contacts,0,'a flying drone does not reach down');}
// Skipped: dashing/phased (skip flag), dead or hidden enemies, walkable-section bosses, heroes.
{const c=new HeroEnemyContact(),s=[box(0,1,0,1,1,1)],p={x:.1,y:0,z:.1};
 assert.equal(c.update(hero,[enemy('a',s)],{p:{...p},v:null},{skip:true}).contacts,0,'dash/phase passes through');
 assert.equal(c.update(hero,[enemy('a',s,{alive:false})],{p:{...p},v:null}).contacts,0,'dead');
 assert.equal(c.update(hero,[enemy('a',s,{entity:{sections:[],root:{visible:true}}})],{p:{...p},v:null}).contacts,0,'Bastion (sections)');
 assert.equal(c.update(hero,[enemy('a',s,{entity:{walkableDecks(){},root:{visible:true}}})],{p:{...p},v:null}).contacts,0,'DREADNOUGHT deck');
 assert.ok(c.update(hero,[enemy('a',s,{entity:{walkableDecks(){},solidBody:true,root:{visible:true}}})],{p:{...p},v:null}).contacts>0,'Siege Walker body is solid');
 assert.equal(c.update(hero,[enemy('a',s,{kind:'hero'})],{p:{...p},v:null}).contacts,0,'allies');
 assert.equal(c.update(hero,[enemy('a',s,{entity:{root:{visible:false}}})],{p:{...p},v:null}).contacts,0,'hidden');
 const body={p:{...p},v:null};assert(c.update(hero,[enemy('a',s)],body).contacts>0&&Math.max(Math.abs(body.p.x),Math.abs(body.p.z))>=1*C.shrink+C.radius-1e-6,'pushed out');}
// Wired into the battle loop for the controlled hero, skipping dashes, phasing and ragdolls.
{const src=fs.readFileSync('dist/battle.js','utf8');for(const k of ['new HeroEnemyContact()','resolveHeroEnemyContacts();','h.dash?.active','m?.active','unit?.dashPhased','h.ragdoll?.active'])assert(src.includes(k),k);}
console.log('PASS hero-enemy contact: stops at the surface, slides along, turned boxes, top/under, multi-box mini-boss, skips dashes/dead/walkable bosses/allies');
