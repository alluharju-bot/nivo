import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { DenoiseGuides } from './traceGuides';
import { screenVertex } from './traceDenoise';

/** Joint-bilateral upsampler for scaled path-tracing. Upsamples demodulated
 * diffuse illumination and specular radiance from the internal trace grid using
 * full-resolution albedo/normal/depth guides so wood grain, painted seams and
 * geometric edges stay sharp at native output resolution (Full HD–4K). */
export function traceUpsample() {
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      diffuseMap: { value: null },
      specularMap: { value: null },
      lowAlbedo: { value: null },
      lowNormal: { value: null },
      highAlbedo: { value: null },
      highNormal: { value: null },
      projectionInverse: { value: new THREE.Matrix4() },
    },
    vertexShader: screenVertex,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D diffuseMap, specularMap, lowAlbedo, lowNormal, highAlbedo, highNormal;
      uniform mat4 projectionInverse;

      vec3 viewPos(vec2 uv, float depth) {
        vec2 xy = uv * 2.0 - 1.0;
        vec4 a = projectionInverse * vec4(xy, -1.0, 1.0);
        vec4 b = projectionInverse * vec4(xy, 0.0, 1.0);
        vec3 nearPoint = a.xyz / a.w * 0.001;
        vec3 ray = b.xyz / b.w * 0.001 - nearPoint;
        return nearPoint + ray * ((-depth - nearPoint.z) / ray.z);
      }

      vec3 reflectance(vec3 c) { return max(c, vec3(0.0001)); }

      vec4 bilinearBeauty(vec2 lowSize, vec2 lowPixel) {
        vec2 p = vUv * lowSize - 0.5;
        vec2 base = floor(p), f = fract(p);
        vec4 sum = vec4(0.0);
        for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
          vec2 uv = clamp((base + vec2(float(x), float(y)) + 0.5) * lowPixel, lowPixel * 0.5, 1.0 - lowPixel * 0.5);
          vec2 w = mix(1.0 - f, f, vec2(float(x), float(y)));
          vec4 d = textureLod(diffuseMap, uv, 0.0);
          vec4 s = textureLod(specularMap, uv, 0.0);
          sum += (w.x * w.y) * vec4(d.rgb + s.rgb, d.a);
        }
        return sum;
      }

      void main() {
        vec2 lowSize = vec2(textureSize(diffuseMap, 0));
        vec2 lowPixel = 1.0 / lowSize;
        vec4 ha = textureLod(highAlbedo, vUv, 0.0);
        vec4 hn = textureLod(highNormal, vUv, 0.0);

        // Background and glass/transmission fall back to clean bilinear beauty.
        if (hn.a <= 0.0 || ha.a < 0.14) {
          gl_FragColor = bilinearBeauty(lowSize, lowPixel);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }

        vec3 highN = normalize(hn.rgb * 2.0 - 1.0);
        vec3 highP = viewPos(vUv, hn.a);
        vec2 p = vUv * lowSize - 0.5;
        vec2 base = floor(p), f = fract(p);

        vec3 lightSum = vec3(0.0), specSum = vec3(0.0);
        float wSum = 0.0, alphaSum = 0.0;
        float planeTol = max(0.002, hn.a * 0.015);

        for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
          vec2 uv = clamp((base + vec2(float(x), float(y)) + 0.5) * lowPixel, lowPixel * 0.5, 1.0 - lowPixel * 0.5);
          vec4 la = textureLod(lowAlbedo, uv, 0.0);
          vec4 ln = textureLod(lowNormal, uv, 0.0);
          if (ln.a <= 0.0 || la.a < 0.14) continue;
          vec3 lowN = normalize(ln.rgb * 2.0 - 1.0);
          float ndot = dot(lowN, highN);
          if (ndot < 0.8) continue;
          vec3 lowP = viewPos(uv, ln.a);
          float planeDist = abs(dot(lowP - highP, highN)) / planeTol;
          vec2 bw = mix(1.0 - f, f, vec2(float(x), float(y)));
          float w = (bw.x * bw.y) * pow(ndot, 8.0) * exp(-planeDist * planeDist);
          vec4 ld = textureLod(diffuseMap, uv, 0.0);
          vec4 ls = textureLod(specularMap, uv, 0.0);
          lightSum += w * (ld.rgb / reflectance(la.rgb));
          specSum += w * ls.rgb;
          alphaSum += w * ld.a;
          wSum += w;
        }

        if (wSum > 1e-4) {
          vec3 diffuseFull = (lightSum / wSum) * reflectance(ha.rgb);
          vec3 specFull = specSum / wSum;
          gl_FragColor = vec4(diffuseFull + specFull, alphaSum / wSum);
        } else {
          gl_FragColor = bilinearBeauty(lowSize, lowPixel);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const quad = new FullScreenQuad(material);
  return {
    draw(
      renderer: THREE.WebGLRenderer,
      diffuse: THREE.Texture,
      specular: THREE.Texture,
      lowGuides: DenoiseGuides,
      highGuides: DenoiseGuides,
      output: THREE.WebGLRenderTarget | null = null,
    ) {
      const u = material.uniforms;
      u.diffuseMap.value = diffuse;
      u.specularMap.value = specular;
      u.lowAlbedo.value = lowGuides.albedo;
      u.lowNormal.value = lowGuides.normal;
      u.highAlbedo.value = highGuides.albedo;
      u.highNormal.value = highGuides.normal;
      u.projectionInverse.value.copy(highGuides.projectionInverse);
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(output);
        quad.render(renderer);
      } finally {
        renderer.setRenderTarget(previous);
      }
    },
    dispose() {
      quad.dispose();
      material.dispose();
    },
  };
}
