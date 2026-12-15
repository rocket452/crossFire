import assert from 'node:assert/strict';
import {MissionDialogue} from '../dist/mission-dialogue.js';
const d=new MissionDialogue({}),shown=[];d.onLine=l=>shown.push(l.text);
d.play([{text:'one',seconds:9},{text:'two',delay:4,seconds:9},{text:'three',delay:4,seconds:9}]);
assert.deepEqual(shown,['one']);
assert.equal(d.skip(),true);assert.deepEqual(shown,['one','two'],'skip shows the next queued line at once');
d.skip();assert.deepEqual(shown,['one','two','three']);
d.update(.1);assert.equal(d.skip(),false,'nothing visible and nothing queued: no-op');
// the hook only fires while skippable
globalThis.window={listeners:{},addEventListener(t,f){(this.listeners[t]||=[]).push(f);}};
const e=new MissionDialogue({});e.play([{text:'a',seconds:9},{text:'b',delay:4,seconds:9}]);
const press=()=>window.listeners.keydown.forEach(f=>f({repeat:false}));
e.element={remove(){}};e.skippable=false;press();assert.equal(e.queueIndex,1,'ignored while the mission is running');
e.skippable=true;press();assert.equal(e.queueIndex,2,'any key skips once the mission is over');
console.log('PASS dialogue skip');
