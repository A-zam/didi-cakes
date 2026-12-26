import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// One clean lens: streaks outward when you move, stays out of the way when you do not.
export function makePost(renderer, scene, camera) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt), render = new RenderPass(scene, camera);
  const lens = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uWarp: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime,uWarp,uAspect;
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      vec3 bend(vec3 x){ return mix(x,.7+.6*(1.-exp(-(x-.7)/.6)),step(.7,x)); }
      void main(){
        vec2 c=vUv-.5; float r=length(c*vec2(uAspect,1.)), j=h(gl_FragCoord.xy+fract(uTime)*60.)-.5; vec3 s;
        if(uWarp<.01) s=texture2D(tDiffuse,vUv).rgb;
        else { s=vec3(0.); for(int i=0;i<12;i++){ float t=(float(i)+j)/12.-.35, z=1.-t*uWarp*.2*smoothstep(.12,.8,r); float ca=.006*uWarp*r;
          s+=vec3(texture2D(tDiffuse,.5+c*z*(1.+ca)).r,texture2D(tDiffuse,.5+c*z).g,texture2D(tDiffuse,.5+c*z*(1.-ca)).b); } s/=12.; }
        s=bend(max(s,0.)); s=mix(s*12.92,1.055*pow(max(s,1e-5),vec3(1./2.4))-.055,step(.0031308,s));
        gl_FragColor=vec4(s+j*.012,1.);
      }`,
  }));
  composer.addPass(render); composer.addPass(lens);
  return { composer, render, u: lens.uniforms };
}
