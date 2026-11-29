// Astra Ronin looks: VANGUARD-07 (the CC0 FORGE real-robot rebuilt as an ultra-low-poly cyberpunk mech) is the
// default; the original sword-and-shield armour and the licensed Shogun (private asset) are opt-in alternates.
// A new key so an earlier saved preference does not keep overriding the new default.
const KEY='crossfire.ronin.model.v3',LOOKS=['vanguard','original','shogun'];
export function readRoninModel(storage){try{const v=(storage??globalThis.localStorage)?.getItem(KEY);return LOOKS.includes(v)?v:'vanguard';}catch{return 'vanguard';}}
export function saveRoninModel(value,storage){try{(storage??globalThis.localStorage)?.setItem(KEY,LOOKS.includes(value)?value:'vanguard');}catch{}}
export function setupRoninModelChoice(select,getRonin){const saved=readRoninModel();select.value=[...select.options].some(o=>o.value===saved)?saved:select.options[0]?.value;select.addEventListener('change',()=>{saveRoninModel(select.value);getRonin()?.setModelVariant(select.value);});}
