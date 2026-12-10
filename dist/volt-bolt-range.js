// Lightning Bolts' distance surcharge: full damage at the normal cost up close, then a long shot ramps the charge cost up and the
// damage down until the 71.5 m limit. Distant targets stay reachable, just inefficient. Speed is never part of it.
export const BOLT_RANGE=Object.freeze({near:20,far:71.5,costMax:2.5,damageMin:.6});
export function boltRangeFactor(distance,c=BOLT_RANGE){
 const t=Math.min(1,Math.max(0,(distance-c.near)/(c.far-c.near)));
 return{cost:1+(c.costMax-1)*t,damage:1-(1-c.damageMin)*t,t};
}
