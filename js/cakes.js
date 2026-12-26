import * as THREE from 'three';
import { tone } from './glsl.js';

// Her cakes: the photographs themselves, each pixel put back at its true distance from the camera.
// tools/ cuts them out of the pictures and measures the depth; here they only have to be shown.
export async function loadCakes(fetchAgain, loadTexture, ids, light) {
  const [map, bin] = await Promise.all([fetchAgain('assets/cakes.json').then((r) => r.json()), fetchAgain('assets/cakes.bin').then((r) => r.arrayBuffer())]);
  return Promise.all(ids.map(async (id) => {
    const m = map[id], tex = await loadTexture(`cake-${id}`); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.flipY = false; tex.premultiplyAlpha = false;
    const q = new Uint16Array(bin, m.at, m.verts * 3), P = new Float32Array(m.verts * 3); for (let i = 0; i < P.length; i++) { const k = i % 3; P[i] = m.lo[k] + (m.hi[k] - m.lo[k]) * q[i] / 65535; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bin, m.at + m.verts * 6, m.verts * 2), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, m.at + m.verts * 10, m.tris), 1));
    const u = { uT: { value: tex }, uHaze: { value: 0 }, uSoft: { value: 0 }, uA: { value: 1 }, ...light };
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D uT; uniform float uHaze,uSoft,uA; uniform vec3 uTint,uFog; varying vec2 vUv; ${tone}
        void main(){ vec4 t=texture2D(uT,vUv,uSoft); if(t.a<.04) discard; vec3 c=unbend(t.rgb*mix(vec3(1.),uTint,.55)); gl_FragColor=vec4(mix(c,uFog,uHaze),smoothstep(.04,.96,t.a)*uA); }` }));
    mesh.frustumCulled = false; return { mesh, u, az: m.az };
  }));
}
