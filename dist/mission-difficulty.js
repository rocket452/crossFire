// Mission difficulty. Each level scales the damage the hero takes and, in return, the rewards: health-orb drop odds and how much each orb heals.
// The choice is saved in localStorage and read when a mission starts.
export const DIFFICULTIES=Object.freeze([
 {id:'recon',name:'Recon',icon:'◌',color:'#7fe3a8',damage:.6,reward:.6,blurb:'Scout the invasion. Robots hit softer, but fewer health orbs fall and they restore less.'},
 {id:'frontline',name:'Frontline',icon:'◐',color:'#58b8ff',damage:1,reward:1,blurb:'The standard fight. Damage and rewards as designed.'},
 {id:'overrun',name:'Overrun',icon:'◍',color:'#ffb347',damage:1.5,reward:1.4,blurb:'The city is swarmed. Robots hit 50% harder; orbs drop more often and heal more.'},
 {id:'zero-hour',name:'Zero Hour',icon:'●',color:'#ff4d5e',damage:2.2,reward:1.9,blurb:'Last stand. Every hit hurts twice over, but the robots shed far richer drops.'}
]);
export const DEFAULT_DIFFICULTY='frontline',STORAGE_KEY='crossfire.difficulty';
export const difficultyById=id=>DIFFICULTIES.find(entry=>entry.id===id)||DIFFICULTIES.find(entry=>entry.id===DEFAULT_DIFFICULTY);
export function getDifficulty(storage=globalThis.localStorage){let id=null;try{id=storage?.getItem(STORAGE_KEY);}catch{}return difficultyById(id);}
export function setDifficulty(id,storage=globalThis.localStorage){const entry=difficultyById(id);try{storage?.setItem(STORAGE_KEY,entry.id);}catch{}return entry;}
