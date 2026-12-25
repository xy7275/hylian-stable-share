import * as THREE from 'three';
import { frameViewport, type SceneViewport } from '../../config/camera';
import { createRng } from '../mathHelpers';
import type { MaterialBank } from '../materials';
import { makeCanvasTex } from '../textures';
import { createGlobeSnow } from '../effects/globeSnow';

// Elevations are relative to the landscape, independent of the depth of the
// normal diorama. The turned foot meets the glass just below the snow line.
const RADIUS = 10.88;
const CENTRE_Y = 3.98;
const SOCKET_Y = -1.54;
const FOOT_Y = SOCKET_Y - 2.22;
const SOCKET_R = Math.sqrt(RADIUS ** 2 - (SOCKET_Y - CENTRE_Y) ** 2);

function glassShell() {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: { uFade: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorldNormal;
      void main() {
        vNormal = normalMatrix * normal;
        vWorldNormal = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorldNormal;
      uniform float uFade;
      // The highlights are reflections on a curved surface. A small angular
      // lobe produces a foreshortened highlight near the silhouette.
      float reflection(vec3 n, vec3 axis, vec2 spread) {
        vec3 center = normalize(axis);
        vec3 tangent = normalize(vec3(-center.y, center.x, 0.));
        vec3 delta = n - center;
        vec2 d = vec2(dot(delta, tangent), dot(delta, cross(tangent, center))) / spread;
        return exp(-dot(d, d)) * smoothstep(.65, .94, dot(n, center));
      }
      void main() {
        vec3 n = normalize(vNormal);
        float z = max(0., n.z);
        float fresnel = pow(1. - z, 3.);
        float facing = clamp(.54 + .46 * dot(n, normalize(vec3(-.52, .76, .37))), 0., 1.);
        float ring = exp(-pow(abs(z - .235) * 41., 2.));
        float deep = exp(-pow(abs(z - .36) * 12., 2.));
        float sky = smoothstep(.28, .92, vWorldNormal.y);
        float soft = reflection(n, vec3(-.48, .65, .56), vec2(.42, .19));
        float streak = reflection(n, vec3(-.61, .61, .5), vec2(.26, .051));
        float spec = reflection(n, vec3(-.44, .63, .64), vec2(.092, .06));
        float strip = reflection(n, vec3(.88, .22, .42), vec2(.36, .048));
        float bounce = reflection(n, vec3(-.89, -.11, .44), vec2(.29, .042));
        float light = .25 * soft + .64 * streak + .81 * spec + .42 * strip + .27 * bounce;
        float edge = fresnel * (.49 + .43 * facing) + ring * (.12 + .26 * facing) + .16 * deep;
        float veil = .014 + sky * .09 + .09 * pow(1. - z, 1.4);
        vec3 tint = mix(vec3(.22, .42, .67), vec3(.67, .87, 1.), facing);
        vec3 color = mix(tint, vec3(.98, .99, 1.), clamp(light * 1.4 + fresnel * .4, 0., 1.));
        gl_FragColor = vec4(color, uFade * min(.96, light + edge + veil));
        #include <colorspace_fragment>
      }
    `,
  });
  const cut = Math.acos((SOCKET_Y - CENTRE_Y) / RADIUS);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 128, 88, 0, Math.PI * 2, 0, cut), material);
  shell.name = 'Blown crystal shell';
  shell.position.y = CENTRE_Y;
  shell.renderOrder = 40;
  return shell;
}

// Enamel insert between the two turned brass beads of the pedestal.
function snowflakeBand() {
  const tex = makeCanvasTex(1024, 128, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#4b0c1a');
    bg.addColorStop(.4, '#9b2830');
    bg.addColorStop(1, '#540f23');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffe397';
    ctx.fillStyle = '#ffce78';
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.translate((i + .5) * w / 8, h / 2);
      if (i % 2 === 0) {
        for (let arm = 0; arm < 6; arm++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(0, 0); ctx.lineTo(0, 39);
          ctx.moveTo(-10, 30); ctx.lineTo(0, 20); ctx.lineTo(10, 30);
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          ctx.rotate(Math.PI / 2);
          ctx.lineTo(-6, 6); ctx.lineTo(0, 22);
        }
        ctx.closePath();
        ctx.fill();
      }
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(53 * s, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }, { repeat: true });
  tex.repeat.x = 6;
  return new THREE.MeshStandardMaterial({
    map: tex, roughness: .34, metalness: .22, emissive: 0xffd7b8, emissiveMap: tex, emissiveIntensity: .5,
  });
}

function snowDrift() {
  // Follow the inside of the glass, then round over onto windblown banks.
  const profile = [
    [SOCKET_R - .06, SOCKET_Y - .04], [9.56, -1.14], [9.86, -.57],
    [10.02, -.18], [10.1, .12], [10.08, .31], [10.01, .46], [9.87, .56],
  ];
  for (let i = 48; i >= 0; i--) profile.push([9.7 * i / 48, .6]);
  const geom = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 160);
  const p = geom.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
    const a = Math.atan2(x, z);
    const drift = .44 * Math.sin(7 * a) + .31 * Math.cos(11 * a - 2.2) + .25 * Math.cos(19 * a);
    const ridge = Math.sin(x * 1.65 + z * .55) * Math.cos(z * 1.52 - .4 * x);
    const edge = Math.max(Math.abs(x) - 7.6, Math.abs(z) - 5.05);
    const bank = THREE.MathUtils.smoothstep(edge + .42 * drift + .25 * ridge, -1.6, .31);
    // Always bury the straight channels, even in the troughs of the drifts.
    const cover = THREE.MathUtils.smoothstep(edge, -1.1, -.1);
    const roll = THREE.MathUtils.smoothstep(y, -.75, .6);
    const height = y + roll * (Math.max(.35 * cover, bank * (.385 + .25 * drift + .115 * ridge)) - .31);
    const tint = THREE.MathUtils.smoothstep(height, SOCKET_Y, .57);
    const occlusion = .22 * (1 - bank);
    colors.push(.34 + .62 * tint - occlusion, .55 + .43 * tint - occlusion, .81 + .19 * tint - occlusion);
    p.setY(i, height);
    const uvScale = (.88 + .12 * roll) / 21;
    geom.getAttribute('uv').setXY(i, .5 + x * uvScale, .5 + z * uvScale);
  }
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

export function buildSnowGlobe(scene: THREE.Scene, stable: THREE.Group, M: MaterialBank, cutaway: THREE.Group) {
  const root = new THREE.Group();
  root.name = 'Christmas snow globe';
  root.position.copy(stable.localToWorld(new THREE.Vector3(0, 0, -.5)));
  root.position.y = 0;
  root.rotation.y = stable.rotation.y;
  root.visible = false;
  scene.add(root);
  const center = root.position.clone();
  center.y += CENTRE_Y;
  const bounds = new THREE.Sphere(center, RADIUS);
  const shell = glassShell();
  const powder = createGlobeSnow(RADIUS, CENTRE_Y);
  root.add(shell, powder.flakes);

  const wood = M.woodPlinth.clone() as THREE.MeshStandardMaterial;
  wood.vertexColors = false;
  wood.map = wood.map!.clone();
  wood.map.repeat.set(6, 1);
  wood.bumpMap = wood.map;
  wood.emissive.set(0x511e0c);
  wood.emissiveIntensity = .28;
  const gold = M.inlaidBrass.clone() as THREE.MeshStandardMaterial;
  gold.emissive.set(0xd18a39);
  gold.emissiveIntensity = .47;
  const enamel = snowflakeBand();
  const crust = makeCanvasTex(768, 768, (ctx, w, h) => {
    const rng = createRng(400);
    ctx.fillStyle = '#f3f9ff';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 18000; i++) {
      ctx.fillStyle = rng() < .48 ? 'rgba(82,126,185,.18)' : 'rgba(255,255,255,.72)';
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1 + rng() * 2);
    }
  });
  const snow = new THREE.MeshStandardMaterial({
    map: crust, bumpMap: crust, bumpScale: .025,
    vertexColors: true, roughness: .89, emissive: 0x6488b7, emissiveIntensity: .25,
  });
  const materials = [wood, gold, enamel, snow];
  for (const mat of materials) mat.transparent = true;
  const mound = new THREE.Mesh(snowDrift(), snow);
  mound.name = 'Soft snow cradle';
  mound.receiveShadow = true;
  mound.renderOrder = -2;
  const base = new THREE.Group();
  root.add(base);
  base.add(mound);
  const turn = (mat: THREE.Material, points: [number, number][]) => {
    const shape = points.map(([offset, y]) => new THREE.Vector2(SOCKET_R + offset, FOOT_Y + y));
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(shape, 128), mat);
    base.add(mesh);
  };
  turn(wood, [
    [-SOCKET_R, 0], [.65, 0], [.89, .13], [.91, .34],
    [.78, .48], [.53, .59], [.42, .74], [.4, 1.72],
    [.56, 1.81], [.59, 2.04], [.48, 2.19], [-.25, 2.22], [-SOCKET_R, 2.22],
  ]);
  turn(enamel, [[.46, .71], [.46, 1.7]]);
  for (const [x, y, width] of [[.45, .74, .08], [.44, 1.68, .078], [.78, .46, .05], [.24, 2.21, .12]]) {
    const trim = new THREE.Mesh(new THREE.TorusGeometry(SOCKET_R + x, width, 8, 128), gold);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = FOOT_Y + y;
    base.add(trim);
  }

  const shadowTex = makeCanvasTex(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, '#0d0a1c');
    g.addColorStop(.54, 'rgba(10,9,22,.74)');
    g.addColorStop(1, 'rgba(10,9,22,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(26, 24),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.position.y = FOOT_Y - .04;
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = -3;
  base.add(shadow);

  const cameraSpace = new THREE.Vector3();
  let amount = 0;
  let enclosed = false;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let tilt = 0, velocity = 0;

  function shake(camera: THREE.OrthographicCamera, dx: number, dy: number, strength: number) {
    if (!enclosed || amount < .52) return;
    // Resolve hand motion in the globe's coordinates, even from the back.
    const m = camera.matrixWorld.elements;
    const yaw = Math.atan2(m[8], m[10]) - root.rotation.y;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const sign = Math.sign(Math.abs(dx) > .2 ? dx : dy);
    powder.shake(-dx * c - dy * s, dx * s - dy * c, strength, sign);
    if (!reduceMotion.matches) velocity = THREE.MathUtils.clamp(velocity + sign * strength * 1.28, -1.65, 1.65);
  }

  function frame(camera: THREE.OrthographicCamera, view: SceneViewport, enabled: boolean, dt: number) {
    // A small dead band keeps trackpads from toggling the shell repeatedly.
    // Settle fully in either view, even when zooming stops between wheel ticks.
    enclosed = enabled && camera.zoom < (enclosed ? .936 : .895);
    const target = enclosed ? 1 : 0;
    if (!amount && !target) {
      frameViewport(camera, view);
      return 0;
    }
    amount = enabled ? THREE.MathUtils.damp(amount, target, 8.8, dt) : 0;
    if (Math.abs(amount - target) < .001) amount = target;
    const reveal = THREE.MathUtils.smoothstep(amount, .36, .9);
    const cover = THREE.MathUtils.smoothstep(amount, .12, .79);
    root.visible = cover > 0;
    base.position.y = -2.56 * (1 - cover);
    cutaway.visible = cover < 1;
    shell.material.uniforms.uFade.value = reveal;
    for (const mat of materials) mat.opacity = Math.min(1, cover * 1.55);
    shadow.material.opacity = .65 * cover;

    // Damped rocking about the foot. OrbitControls restores the unrolled view
    // each frame, keeping the interaction target independent of the wobble.
    if (!reveal || reduceMotion.matches) tilt = velocity = 0;
    if (tilt || velocity) {
      const t = Math.min(dt, .05);
      const decay = Math.exp(-4.1 * t);
      const c = Math.cos(19 * t), s = Math.sin(19 * t);
      const next = decay * (tilt * c + velocity * s / 19);
      velocity = decay * (velocity * c - 19 * tilt * s);
      tilt = next;
      if (Math.abs(tilt) + Math.abs(velocity) / 19 < .0001) tilt = velocity = 0;
      camera.rotateZ(tilt * reveal);
      camera.updateMatrixWorld();
    }

    // Shift only the orthographic window, keeping camera intent and the
    // raycaster in sync. Zooming in restores the exact original frustum.
    cameraSpace.copy(center).applyMatrix4(camera.matrixWorldInverse);
    // The lowest visible point moves from the foot of the stand to the
    // sphere when the camera passes overhead. Reserve space for both.
    const m = camera.matrixWorldInverse.elements;
    const below = Math.max(m[5] * RADIUS <= CENTRE_Y - SOCKET_Y ? RADIUS : 0,
      (CENTRE_Y - FOOT_Y) * m[5] + (SOCKET_R + .91) * Math.abs(m[6]));
    const fit = Math.min(
      view.width * (.97 - view.left) / (2 * RADIUS),
      view.height * (view.bottom - view.top) / (RADIUS + below)
    );
    const displayZoom = Math.min(camera.zoom, fit * (.805 + .5 * (camera.zoom - .55)));
    const scale = THREE.MathUtils.lerp(1, camera.zoom / displayZoom, amount);
    const rightShift = Math.max(0, (view.left - .5) * view.width / displayZoom + RADIUS);
    const downShift = (view.top + view.bottom - 1) * .5 * view.height / displayZoom;
    const rock = (CENTRE_Y - FOOT_Y) * m[5] * Math.sin(tilt * reveal);
    frameViewport(camera, view, amount, cameraSpace.x - rightShift - rock,
      cameraSpace.y + (RADIUS - below) * .5 + downShift, scale);
    const pixels = window.innerHeight * camera.zoom * Math.min(2, window.devicePixelRatio) / (camera.top - camera.bottom);
    powder.step(Math.min(dt, .05), pixels, reveal);
    return amount;
  }
  return { bounds, frame, shake };
}
