import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});

class Element{
 constructor(tag='div'){this.tagName=tag;this.children=[];this.parent=null;this.attrs={};this.classes=new Set();this.classList={add:x=>this.classes.add(x),contains:x=>this.classes.has(x)};this.nodes={b:{},p:{}};this.style={};this.removed=false;}
 set className(value){this._className=value;for(const c of value.split(/\s+/))if(c)this.classes.add(c);}get className(){return this._className||'';}
 set innerHTML(value){this._html=value;}setAttribute(k,v){this.attrs[k]=v;}
 append(el){el.parent=this;this.children.push(el);}remove(){this.removed=true;if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
 querySelector(name){return this.nodes[name]|| (this.nodes[name]={style:{}});}
 addEventListener(name,fn){(this.listeners||=new Map()).set(name,fn);}removeEventListener(name){this.listeners?.delete(name);}focus(){}
}
const host=new Element('host');globalThis.document={createElement:t=>new Element(t),getElementById:id=>id==='viewport'?host:null,addEventListener(){},body:host};
const windowListeners=new Map();globalThis.window={addEventListener:(name,fn)=>windowListeners.set(name,fn),removeEventListener:name=>windowListeners.delete(name)};
const {MissionDialogue}=await import('../dist/mission-dialogue.js');
const dialogue=new MissionDialogue({host});
dialogue.play([{speaker:'UNIT 0417',text:'first',delay:0},{speaker:'SUPERVISOR',text:'second',delay:2},{speaker:'UNIT 0262',text:'third',delay:2}]);
assert.deepEqual(dialogue.history.map(x=>x.text),['first']);assert.equal(host.children.length,1);
dialogue.update(2);assert.deepEqual(dialogue.history.map(x=>x.text),['first','second']);assert.equal(host.children.length,1,'the new line replaces the current line');
dialogue.update(2);assert.deepEqual(dialogue.history.map(x=>x.text),['first','second','third']);assert.equal(host.children.length,1,'dialogue lines never overlap');
dialogue.play([{speaker:'UNIT 0417',text:'queued',delay:4}]);dialogue.clear();dialogue.update(5);assert.equal(host.children.length,0);assert.equal(dialogue.queue.length,0,'clear cancels visible and queued lines');
const portraits=new Map();
for(const speaker of ['UNIT 0417','UNIT 0262','SUPERVISOR','PYROCLAST']){
 dialogue.show({speaker,text:'portrait check'});portraits.set(speaker,dialogue.element._html);
 assert(portraits.get(speaker).includes('mission-portrait--'+speaker.toLowerCase().replaceAll(' ','-')),'each speaker has a labeled portrait: '+speaker);
}
assert.equal(new Set(portraits.values()).size,4,'each speaking NPC has a distinct profile picture');
const {GAME_TITLE,showMissionTitleCard}=await import('../dist/mission-title-card.js');let titleDone=0;const titleCard=showMissionTitleCard({host,seconds:60,onDone:()=>titleDone++});assert.equal(titleCard.element.querySelector('b').textContent,GAME_TITLE);assert(titleCard.element._html.includes('Session still open.'));titleCard.skip();assert.equal(titleDone,1,'title card is skippable and continues once');

const [{Mission1Battle}, {MISSION4,Mission4Battle}]=await Promise.all([import('../dist/mission1-battle.js'),import('../dist/mission4-battle.js')]);
let reports=0;const m1=Object.assign(Object.create(Mission1Battle.prototype),{
 options:{viewer:host,onMissionComplete(){},onMissionReport(){reports++;}},onEvent(){},dialogue:new MissionDialogue({host}),
 music:{stop(){}},bastionMusic:{stop(){}},result:null,container(){return host;},showBanner(){},
 bruisers:{reset(){},members:[]},reinforcements:{reset(){},members:[]},reinforcementDrones:[],flightDrones:[],alerts:[],beamIn:{clear(){}},ronin:{reset(){}},skitters:[],flow:{reset(){}}
});
m1.complete();assert.equal(reports,0,'Mission 1 does not report at the banner');
for(let i=0;i<45;i++){m1.stepDialogue(1/30);m1.updatePostRoll(1/30);}assert(m1.postRollOverlay.classes.has('is-fading'),'the viewport fades after the banner holds');
for(let i=45;i<434;i++){m1.stepDialogue(1/30);m1.updatePostRoll(1/30);}assert.equal(reports,0,'the report waits for the last post-roll line');
m1.stepDialogue(1/30);m1.updatePostRoll(1/30);assert.equal(reports,1,'the report follows the full fade dialogue');
m1.dialogue.play([{speaker:'SUPERVISOR',text:'queued',delay:10}]);const oldOverlay=new Element();host.append(oldOverlay);m1.postRollOverlay=oldOverlay;m1.reset();assert(oldOverlay.removed);assert.equal(m1.postRollOverlay,null);assert.equal(m1.dialogue.queue.length,0,'Mission 1 reset clears overlay and dialogue queue');

let result=null;const m4=Object.assign(Object.create(Mission4Battle.prototype),{
 phase:'fight',clock:0,stage:'fight',relay:{alive:true},titans:[{spawned:true,dead:true,update(){}}],victoryRemaining:null,
 dialogue:new MissionDialogue(),pool:[],energy:{update(){}},beamIn:{update(){}},options:{status(){},finish(won){result=won;}}
});
assert(MISSION4.victoryDelay>=8.5,'Mission 4 gives its closing dialogue time to finish');
const step=(sec)=>{for(let i=0;i<Math.round(sec*30);i++)m4.update(1/30,i/30);};
step(.03);step(3);assert.equal(result,null);assert.deepEqual(m4.dialogue.history.map(x=>x.text),['Cleanup incomplete. Retrying.','That voice again... "objects." Is that what we are? Who made us?']);
step(5.4);assert.equal(result,null,'Mission 4 has not finished while the last line is on screen');step(.7);assert.equal(result,true,'victory waits until both closing lines have played');
console.log('PASS mission dialogue: ordered one-at-a-time lines, clear/reset, Mission 1 post-roll, Mission 4 closing wait');
