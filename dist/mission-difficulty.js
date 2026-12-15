// Mission difficulty. Each level scales the damage the hero takes and, on Overrun and Zero Hour, how many Bruisers and
// Combat Drones a mission fields (`enemies`, a count multiplier). Health orbs drop and heal the same on every level.
// The choice is saved in localStorage and read when a mission starts.
export const DIFFICULTIES=Object.freeze([
 {id:'easy',name:'Easy',icon:'◌',color:'#7fe3a8',damage:.4,enemies:1,blurb:'A relaxed run. Robots hit 60% softer. Health orbs work as normal.'},
 {id:'normal',name:'Normal',icon:'◐',color:'#58b8ff',damage:.6,enemies:1,blurb:'The standard fight. Robots hit 40% softer than on Hard. Health orbs work as normal.'},
 {id:'hard',name:'Hard',icon:'◍',color:'#ffb347',damage:1,enemies:1,blurb:'The original challenge. Robots hit at full strength. Health orbs work as normal.'},
 {id:'zero-hour',name:'Zero Hour',icon:'●',color:'#ff4d5e',damage:2.2,enemies:1.5,blurb:'Last stand: half again as many Bruisers and Drones, and robots hit more than twice as hard. Health orbs work as normal.'}
]);
export const DEFAULT_DIFFICULTY='normal',STORAGE_KEY='crossfire.difficulty';
export const difficultyById=id=>DIFFICULTIES.find(entry=>entry.id===id)||DIFFICULTIES.find(entry=>entry.id===DEFAULT_DIFFICULTY);
export function getDifficulty(storage=globalThis.localStorage){let id=null;try{id=storage?.getItem(STORAGE_KEY);}catch{}return difficultyById(id);}
export function setDifficulty(id,storage=globalThis.localStorage){const entry=difficultyById(id);try{storage?.setItem(STORAGE_KEY,entry.id);}catch{}return entry;}

// Enemy count for a mission group at this difficulty (never fewer than the designed count). Squads are built once when the mission loads.
export const scaledCount=(n,level=getDifficulty())=>n<=0?n:Math.max(n,Math.round(n*(level?.enemies||1)));
