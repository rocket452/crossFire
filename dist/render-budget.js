// Cap fullscreen/high-DPI buffers rather than letting pixel work grow without a bound.
export const RENDER_BUDGET=Object.freeze({maxPixels:2000000,maxPixelRatio:1.35,minPixelRatio:.75});
// performanceScore (0..1, default 1) scales the pixel-ratio ceiling down on slow devices, never below minPixelRatio; the pixel-count cap still applies.
export function viewportPixelRatio(width,height,requested=1,performanceScore=1){const area=Math.max(1,width)*Math.max(1,height),score=Math.min(1,Math.max(0,performanceScore)),ceiling=Math.max(RENDER_BUDGET.minPixelRatio,RENDER_BUDGET.maxPixelRatio*score);return Math.min(Math.max(.1,requested),ceiling,Math.sqrt(RENDER_BUDGET.maxPixels/area));}
