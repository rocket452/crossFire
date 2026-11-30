// Astra Ronin looks: ASTRA MK-II ('vanguard', the purpose-built low-poly samurai on the VANGUARD-07 rig) is the
// default; VANGUARD-07 (the CC0 FORGE real-robot body it grew from), the original sword-and-shield armour and the
// licensed Shogun (private asset) are opt-in alternates.
// A new key so an earlier saved preference does not keep overriding the new default.
const KEY='crossfire.ronin.model.v3',LOOKS=['vanguard','vanguard-07','original','shogun'];
export function readRoninModel(storage){try{const v=(storage??globalThis.localStorage)?.getItem(KEY);return LOOKS.includes(v)?v:'vanguard';}catch{return 'vanguard';}}
export function saveRoninModel(value,storage){try{(storage??globalThis.localStorage)?.setItem(KEY,LOOKS.includes(value)?value:'vanguard');}catch{}}
export function setupRoninModelChoice(select,getRonin){const saved=readRoninModel();select.value=[...select.options].some(o=>o.value===saved)?saved:select.options[0]?.value;select.addEventListener('change',()=>{saveRoninModel(select.value);getRonin()?.setModelVariant(select.value);});}
