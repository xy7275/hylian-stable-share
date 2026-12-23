import * as THREE from 'three';
import { addGlowSprite, createRng, makeEllipsoid, makeTaperedRod } from '../mathHelpers';
import type { MaterialBank } from '../materials';
import { makeCanvasTex } from '../textures';

export interface Campfire {
  update: (dt: number, time: number, lit: boolean, cooking: boolean, night: number) => void;
}

// Linear filtering of a tiny repeating 3D field provides continuous turbulence
// in every viewing direction without evaluating procedural noise per sample.
function flameVolume() {
  const random = createRng(583);
  const size = 32;
  const noise = new THREE.Data3DTexture(Uint8Array.from({ length: size ** 3 }, () => random() * 255), size, size, size);
  noise.format = THREE.RedFormat;
  noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping;
  noise.magFilter = noise.minFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  const uniforms = {
    uNoise: { value: noise },
    uTime: { value: 0 },
    uHeat: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec3 vStart, vRay;
      void main() {
        vStart = position;
        // Orthographic view rays are parallel, including at maximum zoom.
        vRay = -vec3(modelViewMatrix[0].z, modelViewMatrix[1].z, modelViewMatrix[2].z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform highp sampler3D uNoise;
      uniform float uTime, uHeat;
      varying vec3 vStart, vRay;
      float noiseAt(vec3 p) { return texture(uNoise, p / 32.).r - .5; }
      void main() {
        vec3 ray = normalize(vRay);
        vec3 bounds = vec3(.37, .34, .37);
        vec3 exitDist = (bounds - sign(ray) * vStart) / max(abs(ray), vec3(.0001));
        float stepSize = min(exitDist.x, min(exitDist.y, exitDist.z)) / 28.;
        vec3 p = vStart + ray * (.5 * stepSize);
        p.y += .34;
        float density = 0., hottest = 0.;
        for (int i = 0; i < 28; i++) {
          float h = p.y / (.518 * uHeat + .016);
          if (h < 1.24) {
            vec3 q = p * vec3(14., 6., 14.) - vec3(.58, 5.7, .45) * uTime;
            float f = noiseAt(q) + .43 * noiseAt(q * 2.3 + vec3(0., uTime, 3.));
            vec2 flame = p.xz - vec2(.027, -.013) * h;
            flame.x += h * (.056 * sin(h * 6. - uTime * 4.) + .08 * f);
            flame.y += h * .045 * cos(8. * h - uTime * 4.3 + f);
            float core = .14 - length(flame) - .142 * h;
            float split = max(.048, .146 - .08 * h);
            float left = .098 - length(flame + vec2(split, .031)) - (.145 + .026 * sin(uTime * 9.)) * h;
            float right = .095 - length(flame - vec2(split, .054)) - (.132 + .028 * cos(uTime * 7.)) * h;
            float field = max(core, max(left, right)) + (.076 + .071 * h) * f;
            float cutoff = (1. - smoothstep(.82, 1.2, h)) * smoothstep(.0, .21, h);
            float volume = smoothstep(-.017, .043, field) * cutoff;
            density += volume * stepSize;
            hottest = max(hottest, field * cutoff);
          }
          p += ray * stepSize;
        }
        float alpha = (1. - exp(-density * 18.)) * smoothstep(.015, .62, uHeat);
        if (alpha < .008) discard;
        float hot = smoothstep(.004, .111, hottest + density * .125);
        vec3 glow = mix(vec3(1., .033, .001), vec3(1., .53, .023), hot);
        glow = mix(glow, vec3(1., .97, .57), smoothstep(.69, 1., hot));
        gl_FragColor = vec4(glow, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(.74, .68, .74), mat);
  mesh.name = 'Rising wood flames';
  mesh.position.y = .408;
  mesh.renderOrder = 8;
  return { mesh, uniforms };
}

// Steam is released above the broth. Its soft wisps thin and drift as they rise.
function steamTexture() {
  const rng = createRng(852);
  return makeCanvasTex(128, 128, (ctx) => {
    for (let i = 0; i < 24; i++) {
      const x = 64 + (rng() - .5) * 60, y = 64 + (rng() - .5) * 60;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 18 + rng() * 16);
      g.addColorStop(0, 'rgba(255,248,239,.46)');
      g.addColorStop(1, 'rgba(255,248,239,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
  });
}

export function buildCampfire(fire: THREE.Group, M: MaterialBank): Campfire {
  const rng = createRng(320);
  const ash = new THREE.MeshStandardMaterial({ color: 0x271711, roughness: .96 });
  const coal = new THREE.MeshStandardMaterial({ color: 0x321911, emissive: 0xff4003, emissiveIntensity: 0, roughness: .92 });
  const bed = makeEllipsoid(ash, new THREE.Vector3(0, .004, 0), .37, .024, .36, 22);
  fire.add(bed);

  // Two crossed pairs of logs rest directly on the ash and one another.
  for (const side of [-1, 1]) {
    const s = side * .117;
    const bottom = makeTaperedRod(new THREE.Vector3(-.284, .069, s), new THREE.Vector3(.264, .073, s + .02), .057, .051, M.barkDark, 9);
    const top = makeTaperedRod(new THREE.Vector3(s - .035, .17, -.25), new THREE.Vector3(s + .043, .166, .26), .049, .055, M.bark, 9);
    fire.add(bottom, top);
  }
  const coals = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), coal, 38);
  const tmp = new THREE.Object3D();
  for (let i = 0; i < coals.count; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * .262;
    tmp.position.set(Math.cos(a) * d, .046 + .034 * rng(), Math.sin(a) * d);
    tmp.scale.set(.02 + rng() * .048, .017 + rng() * .024, .025 + rng() * .032);
    tmp.rotation.set(0, a, rng());
    tmp.updateMatrix();
    coals.setMatrixAt(i, tmp.matrix);
  }
  coals.receiveShadow = true;
  fire.add(coals);

  const light = new THREE.PointLight(0xff8029, 0, 2.75, 2);
  light.name = 'Local firelight';
  light.position.set(0, .38, 0);
  fire.add(light);
  const fx = new THREE.Group();
  fx.name = 'Campfire effects';
  fx.visible = false;
  const { mesh, uniforms } = flameVolume();
  fx.add(mesh);
  fire.add(fx);
  const glow = addGlowSprite(fx, new THREE.Vector3(0, .27, 0), 1.28, 0xff9837, 0);
  const texture = steamTexture();
  const steam = Array.from({ length: 7 }, (_, i) => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture, depthWrite: false, transparent: true, toneMapped: false,
    }));
    puff.renderOrder = 10;
    fx.add(puff);
    return { puff, phase: i / 7, drift: .052 + rng() * .075 };
  });

  const sparkGeo = new THREE.BufferGeometry();
  const sparks = Array.from({ length: 18 }, () => ({
    seed: rng(), angle: rng() * Math.PI * 2, speed: .67 + rng() * .89, lift: .27 + rng() * .76,
  }));
  const pos = new THREE.BufferAttribute(new Float32Array(sparks.length * 3), 3);
  const colors = new THREE.BufferAttribute(new Float32Array(sparks.length * 3), 3);
  sparkGeo.setAttribute('position', pos);
  sparkGeo.setAttribute('color', colors);
  const flecks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
    size: 5.0, map: texture, vertexColors: true, toneMapped: false,
    depthWrite: false, transparent: true, blending: THREE.AdditiveBlending,
  }));
  flecks.frustumCulled = false;
  flecks.renderOrder = 12;
  fx.add(flecks);
  // Do not let a spark, invisible steam or glow steal a nearby horse tap.
  fx.children.forEach((node) => {
    if (node !== mesh) node.raycast = () => {};
  });

  let heat = 0, embers = 0, vapour = 0;
  return {
    update(dt, time, lit, cooking, night) {
      if (!lit && !fx.visible) return;
      heat = THREE.MathUtils.damp(heat, lit ? (cooking ? 1.11 : 1) : 0, lit ? 4.8 : 6.8, dt);
      embers = THREE.MathUtils.damp(embers, lit ? 1 : 0, lit ? 8 : 2.9, dt);
      vapour = THREE.MathUtils.damp(vapour, lit ? (cooking ? 1 : .62) : 0, lit ? 1.2 : 2.1, dt);
      fx.visible = lit || Math.max(embers, vapour) > .012;
      const flicker = 1 + .09 * Math.sin(time * 8.3) + .056 * Math.sin(time * 16.5 + .8)
        + .048 * Math.cos(time * 22.7) + .1 * Math.sin(time * 4.38);
      const power = fx.visible ? heat * flicker : 0;
      light.intensity = power * (2.05 + night * .62);
      light.position.x = Math.sin(time * 5.6) * .028;
      light.position.y = .32 + .077 * power;
      coal.emissiveIntensity = fx.visible ? .32 * embers * flicker : 0;
      glow.material.opacity = .36 * power;
      uniforms.uTime.value = time;
      uniforms.uHeat.value = heat * (.64 + .36 * flicker);
      mesh.visible = heat > .04;

      for (const { puff, phase, drift } of steam) {
        const u = (time * .43 + phase) % 1;
        const a = phase * 19 + u * 6.2;
        puff.position.set(Math.cos(a) * drift + .13 * u * u, .84 + u * .88, Math.sin(a) * drift);
        puff.scale.set(.17 + .42 * u, .25 + .55 * u, 1);
        puff.material.opacity = .4 * vapour * Math.sin(Math.PI * Math.sqrt(u)) ** 2;
        puff.material.rotation = a * .29;
      }
      for (let i = 0; i < sparks.length; i++) {
        const { seed, angle, speed, lift } = sparks[i];
        const t = time * speed + seed;
        const u = t % 1;
        const a = angle + Math.floor(t) * 2.4 + u * 1.25;
        const r = .1 + .225 * Math.sin(u * 2.05);
        pos.setXYZ(i, Math.cos(a) * r + .11 * u, .19 + lift * u * (1.42 - u * .42), Math.sin(a) * r);
        const energy = (Math.sin(Math.floor(t) * 9.63 + angle) > -.12 ? 1 : 0) * heat * (1 - u) ** 1.25;
        colors.setXYZ(i, energy, energy * (.64 - u * .5), energy * .04);
      }
      pos.needsUpdate = colors.needsUpdate = true;
    },
  };
}
