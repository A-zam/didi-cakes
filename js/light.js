// The sun through the round window. Every surface asks the same question: looking back at the sun from here, do I see glass, a frame, a leaf or the wall?
import * as THREE from 'three';
import { ShaderChunk } from 'three';
export const WINDOW = { x: 0.35, y: 1.72, z: -2.1, r: 0.6 };
export const beam = { kBeamOn: { value: 0 }, kBeamD: { value: new THREE.Vector3(0, 0.34, -0.94) }, kLeaves: { value: null }, kNow: { value: 0 } };
const FUNC = /* glsl */`varying vec3 vKW; uniform float kBeamOn,kNow; uniform vec3 kBeamD; uniform sampler2D kLeaves;
float kBeam(vec3 p){ if(kBeamOn<.5) return 1.; float t=(${WINDOW.z.toFixed(2)}-p.z)/kBeamD.z; vec2 q=(p+kBeamD*t).xy-vec2(${WINDOW.x.toFixed(2)},${WINDOW.y.toFixed(2)}); if(t<0.) return 0.; float w=.006+t*.009, a=smoothstep(w,-w,length(q)-${WINDOW.r.toFixed(2)}); if(a<=0.) return 0.;
  a*=smoothstep(.008-w*.5,.010+w,abs(q.x))*smoothstep(.008-w*.5,.010+w,abs(q.y)); vec2 s=vec2(sin(kNow*.43)*.006,cos(kNow*.31)*.004); return a*(1.-.62*textureLod(kLeaves,q*.55+vec2(.66,.52)+s,1.6+t*.5).g)*(1.-.4*textureLod(kLeaves,q*.5+vec2(.5,.62)-s,2.).b); }`;
const DIRECT = ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=kBeam(vKW);');
if (!DIRECT.includes('kBeam')) throw new Error('three.js changed: the sun needs another look');
export function sunlit(s) {
  Object.assign(s.uniforms, beam); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKW;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 kw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nkw=instanceMatrix*kw;\n#endif\nvKW=(modelMatrix*kw).xyz; }');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FUNC}`).replace('#include <lights_fragment_begin>', DIRECT);
}
