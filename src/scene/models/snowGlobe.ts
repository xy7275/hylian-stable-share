import * as THREE from 'three';
import { VIEW_OFFSET_X, VIEW_OFFSET_Y } from '../../config/camera';
import { createRng } from '../mathHelpers';
import type { MaterialBank } from '../materials';
import { makeCanvasTex } from '../textures';

// Frustum dimensions in world units, usable edges in viewport fractions.
interface GlobeViewport {
  width: number;
  height: number;
  left: number;
  top: number;
  bottom: number;
}

// The tray is centred half a unit behind the tent. Its furthest bottom
// corner is 10.61 units from the centre of the glass, before rounding.
const RADIUS = 11.05;
const CENTRE_Y = 2.75;
const SOCKET_Y = -4.8;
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
  const r = SOCKET_R;
  const profile = [
    [r - .06, SOCKET_Y - .05], [r + .25, -4.31], [r + .94, -3.41],
    [r + 1.44, -2.43], [r + 1.91, -1.48], [10.26, -.92],
    [10.27, -.48], [10.11, -.21], [9.72, -.14], [9, -.10], [7.9, -.12],
    [6, -.08], [3, -.16], [0, -.16],
  ];
  const geom = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 128);
  const p = geom.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
    const a = Math.atan2(x, z);
    const wave = .5 * Math.sin(a * 8) + .32 * Math.cos(a * 13 - 2.2) + .18 * Math.cos(a * 22);
    const rise = .26 * wave * THREE.MathUtils.smoothstep(y, -1.94, -.4) * THREE.MathUtils.smoothstep(Math.hypot(x, z), 6.9, 9.8);
    const tint = THREE.MathUtils.smoothstep(y, SOCKET_Y, -.35);
    colors.push(.37 + .58 * tint, .57 + .4 * tint, .85 + .15 * tint);
    p.setY(i, y + rise);
    geom.getAttribute('uv').setXY(i, .5 + x / 21, .5 + z / 21);
  }
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

export function buildSnowGlobe(scene: THREE.Scene, stable: THREE.Group, M: MaterialBank) {
  const root = new THREE.Group();
  root.name = 'Christmas snow globe';
  root.position.copy(stable.localToWorld(new THREE.Vector3(0, 0, -.5)));
  root.position.y = 0;
  root.rotation.y = stable.rotation.y;
  root.visible = false;
  scene.add(root);
  const center = root.position.clone();
  center.y = CENTRE_Y;
  const bounds = new THREE.Sphere(center, RADIUS);
  const shell = glassShell();
  root.add(shell);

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
  // Planar contact shadow follows the tray as the globe rotates.
  const crust = makeCanvasTex(768, 768, (ctx, w, h) => {
    const rng = createRng(400);
    ctx.fillStyle = '#f3f9ff';
    ctx.fillRect(0, 0, w, h);
    ctx.shadowColor = '#274267';
    ctx.shadowBlur = 29;
    ctx.fillStyle = '#53637b';
    ctx.beginPath();
    ctx.roundRect(84, 178, 600, 412, 19);
    ctx.fill();
    ctx.shadowBlur = 0;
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
  root.add(mound);
  const turn = (mat: THREE.Material, points: [number, number][]) => {
    const shape = points.map(([offset, y]) => new THREE.Vector2(SOCKET_R + offset, y));
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(shape, 128), mat);
    root.add(mesh);
  };
  turn(wood, [
    [-SOCKET_R, -7.02], [.65, -7.02], [.89, -6.89], [.91, -6.68],
    [.78, -6.54], [.53, -6.43], [.42, -6.28], [.4, -5.3],
    [.56, -5.21], [.59, -4.98], [.48, -4.83], [-.25, -4.8], [-SOCKET_R, -4.8],
  ]);
  turn(enamel, [[.46, -6.31], [.46, -5.32]]);
  for (const [x, y, width] of [[.45, -6.28, .08], [.44, -5.34, .078], [.78, -6.56, .05], [.24, -4.81, .12]]) {
    const trim = new THREE.Mesh(new THREE.TorusGeometry(SOCKET_R + x, width, 8, 128), gold);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = y;
    root.add(trim);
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
  shadow.position.y = -7.06;
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = -3;
  root.add(shadow);

  const cameraSpace = new THREE.Vector3();
  let amount = 0;
  let enclosed = false;

  function frame(camera: THREE.OrthographicCamera, view: GlobeViewport, enabled: boolean, dt: number) {
    // A small dead band keeps trackpads from toggling the shell repeatedly.
    // Settle fully in either view, even when zooming stops between wheel ticks.
    enclosed = enabled && camera.zoom < (enclosed ? .936 : .895);
    const target = enclosed ? 1 : 0;
    if (!amount && !target) return 0;
    amount = enabled ? THREE.MathUtils.damp(amount, target, 8.8, dt) : 0;
    if (Math.abs(amount - target) < .001) amount = target;
    const reveal = THREE.MathUtils.smoothstep(amount, .36, .9);
    root.visible = reveal > 0;
    shell.material.uniforms.uFade.value = reveal;
    for (const mat of materials) mat.opacity = reveal;
    shadow.material.opacity = .65 * reveal;

    // Shift only the orthographic window, keeping camera intent and the
    // raycaster in sync. Zooming in restores the exact original frustum.
    cameraSpace.copy(center).applyMatrix4(camera.matrixWorldInverse);
    // The lowest visible point moves from the foot of the stand to the
    // sphere when the camera passes overhead. Reserve space for both.
    const m = camera.matrixWorldInverse.elements;
    const below = Math.max(RADIUS, (CENTRE_Y + 7.02) * m[5] + (SOCKET_R + .91) * Math.abs(m[6]));
    const fit = Math.min(
      view.width * (.97 - view.left) / (2 * RADIUS),
      view.height * (view.bottom - view.top) / (RADIUS + below)
    );
    const displayZoom = Math.min(camera.zoom, fit * (.805 + .5 * (camera.zoom - .55)));
    const scale = THREE.MathUtils.lerp(1, camera.zoom / displayZoom, amount);
    const rightShift = Math.max(0, (view.left - .5) * view.width / displayZoom + RADIUS);
    const downShift = (view.top + view.bottom - 1) * .5 * view.height / displayZoom;
    const x = THREE.MathUtils.lerp(VIEW_OFFSET_X, cameraSpace.x - rightShift, amount);
    const y = THREE.MathUtils.lerp(VIEW_OFFSET_Y, cameraSpace.y + (RADIUS - below) * .5 + downShift, amount);
    camera.left = x - view.width * scale / 2;
    camera.right = x + view.width * scale / 2;
    camera.top = y + view.height * scale / 2;
    camera.bottom = y - view.height * scale / 2;
    camera.updateProjectionMatrix();
    return amount;
  }
  return { bounds, frame };
}
