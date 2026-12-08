// Stand-in for dist/sfx.js so QA can watch sound calls without an AudioContext.
export const calls=[];
export const sfx={play(name,opts={}){calls.push({name,at:opts.at?[+opts.at.x.toFixed(2),+opts.at.y.toFixed(2),+opts.at.z.toFixed(2)]:null,volume:opts.volume??1,priority:opts.priority??false});return true;},loop(){},stopLoop(){},unlock(){},setListener(){},update(){}};
