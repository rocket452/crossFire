// Astra Ronin paint scheme matched to the SIEGE WALKER: gunmetal armour plates, dark slate undersuit and hot orange
// trim and lights in place of the white, navy and gold samurai lacquer. The textured body's painted map is recoloured
// in its shader (one material, no new texture): each texel is classed as plate (neutral), trim (warm gold), cloth
// (blue), jewel (red) or neon line (cyan / magenta) and repainted, keeping its own shading. `classifyRoninTexel` is the
// same rule in JavaScript so the tests can check it without WebGL.
export const RONIN_WALKER_PALETTE=Object.freeze({
 plateDark:'#3a4146',plateLight:'#8c949a', // the Walker's steel and jacket greys
 trim:'#e8902a',                           // its gold-orange panel trim
 cloth:'#22272c',                          // dark slate undersuit
 glow:'#ff6b17'                            // its idle reactor/visor orange: jewels, eyes and painted neon lines
});
// sRGB 0..1 in, class name out (mirrors the GLSL below).
export function classifyRoninTexel(r,g,b){
 const hi=Math.max(r,g,b),lo=Math.min(r,g,b),sat=hi-lo;
 if(sat<.16||hi<.08)return 'plate';
 if(r>g*1.9&&r>b*1.9)return 'jewel';
 if(b>r*1.25&&g>r*1.25&&hi>.45||r>g*1.4&&b>g*1.4&&hi>.45)return 'neon';
 if(r>b*1.35&&g>b*1.05)return 'trim';
 if(b>=r)return 'cloth';
 return 'plate';
}
const lin=hex=>{const n=parseInt(hex.slice(1),16);return [n>>16&255,n>>8&255,n&255].map(v=>Math.pow(v/255,2.2).toFixed(4)).join(',');};
// Recolours a cloned textured material in place (its map is sampled in linear space; class tests run in sRGB).
export function applyRoninWalkerPalette(material){
 const P=RONIN_WALKER_PALETTE;
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 vec3 rwEmit=vec3(0.);
 {
  vec3 s=pow(max(diffuseColor.rgb,vec3(0.)),vec3(1./2.2));float hi=max(s.r,max(s.g,s.b)),lo=min(s.r,min(s.g,s.b)),sat=hi-lo,l=dot(s,vec3(.299,.587,.114));
  vec3 plate=mix(vec3(${lin(P.plateDark)}),vec3(${lin(P.plateLight)}),smoothstep(.12,.95,l));
  vec3 outc=plate;
  if(!(sat<.16||hi<.08)){
   if(s.r>s.g*1.9&&s.r>s.b*1.9){outc=vec3(${lin(P.glow)});rwEmit=outc*2.2;}
   else if(s.b>s.r*1.25&&s.g>s.r*1.25&&hi>.45||s.r>s.g*1.4&&s.b>s.g*1.4&&hi>.45){outc=vec3(${lin(P.glow)});rwEmit=outc*2.6;}
   else if(s.r>s.b*1.35&&s.g>s.b*1.05){outc=vec3(${lin(P.trim)})*(.55+.6*l);rwEmit=outc*.25;}
   else if(s.b>=s.r)outc=vec3(${lin(P.cloth)})*(.7+.6*l);
  }
  diffuseColor.rgb=outc;
 }`).replace('#include <emissivemap_fragment>',`// Damage flash: the hit feedback paints a red emissive colour; keep it across the whole body instead of only the glowing texels.
 float rwFlash=max(0.,totalEmissiveRadiance.r-max(totalEmissiveRadiance.g,totalEmissiveRadiance.b));
 totalEmissiveRadiance*=rwEmit;totalEmissiveRadiance+=vec3(1.,.14,.24)*rwFlash*.75;`);
 };
 material.customProgramCacheKey=()=>'ronin-walker-palette-flash';
 material.needsUpdate=true;
 return material;
}
