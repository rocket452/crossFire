// Mission difficulty. Each level scales the damage the hero takes and, on Overrun and Zero Hour, how many Bruisers and
// Combat Drones a mission fields (`enemies`, a count multiplier). Health orbs drop and heal the same on every level.
// The choice is saved in localStorage and read when a mission starts.
export const DIFFICULTIES=Object.freeze([
 {id:'recon',name:'Recon',icon:'◌',color:'#7fe3a8',damage:.6,enemies:1,blurb:'Scout the invasion. Robots hit 40% softer. Health orbs work as normal.'},
 {id:'frontline',name:'Frontline',icon:'◐',color:'#58b8ff',damage:1,enemies:1,blurb:'The standard fight. Damage taken as designed.'},
 {id:'overrun',name:'Overrun',icon:'◍',color:'#ffb347',damage:1.5,enemies:1.25,blurb:'The city is swarmed: a quarter more Bruisers and Drones, and robots hit 50% harder. Health orbs work as normal.'},
 {id:'zero-hour',name:'Zero Hour',icon:'●',color:'#ff4d5e',damage:2.2,enemies:1.5,blurb:'Last stand: half again as many Bruisers and Drones, and robots hit more than twice as hard. Health orbs work as normal.'}
]);
export const DEFAULT_DIFFICULTY='frontline',STORAGE_KEY='crossfire.difficulty';
export const difficultyById=id=>DIFFICULTIES.find(entry=>entry.id===id)||DIFFICULTIES.find(entry=>entry.id===DEFAULT_DIFFICULTY);
export function getDifficulty(storage=globalThis.localStorage){let id=null;try{id=storage?.getItem(STORAGE_KEY);}catch{}return difficultyById(id);}
export function setDifficulty(id,storage=globalThis.localStorage){const entry=difficultyById(id);try{storage?.setItem(STORAGE_KEY,entry.id);}catch{}return entry;}

// Enemy count for a mission group at this difficulty (never fewer than the designed count). Squads are built once when the mission loads.
export const scaledCount=(n,level=getDifficulty())=>n<=0?n:Math.max(n,Math.round(n*(level?.enemies||1)));
