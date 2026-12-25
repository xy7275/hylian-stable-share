import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addBox, addGlowSprite, createRng, makeCyl, makeStrut, makeTube } from '../../mathHelpers';
import type { MaterialBank } from '../../materials';
import { waterNoise, type WaterClock } from './cascades';
import { CAVE, FRONT } from './layout';
import type { Scree } from './scree';

const RIVER = -1.339;
const LAMP = new THREE.Vector3(.34, -.843, -.37);
const { sin, cos } = Math;

function river(clock: WaterClock) {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...clock, uLantern: { value: LAMP } },
    side: THREE.DoubleSide,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec3 vP;
      varying vec3 vEye;
      void main() {
        vP = position;
        vEye = vec3(modelViewMatrix[0].z, modelViewMatrix[1].z, modelViewMatrix[2].z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uNight, uLamp;
      uniform vec3 uLantern;
      varying vec3 vP;
      varying vec3 vEye;
      ${waterNoise}
      void main() {
        float depth = -vP.z;
        vec2 p = vP.xz;
        // Bend the drifting highlights with the stream around the back wall.
        p.x += 1.14*smoothstep(.34,3.4,depth);
        p.y -= uTime * .29;
        float broad = noise(p * vec2(2.,6.));
        float wave = noise(p * vec2(8., 31.) + vec2(broad*2.,uTime*1.4));
        float fine = noise(p * vec2(17.,74.) - vec2(uTime,.0));
        float caustic = pow(1.-abs(2.*broad-1.), 8.) * smoothstep(.2,.63,wave);
        float shine = pow(.53*wave+.47*fine, 4.);
        float channel = 1. - smoothstep(.04,1.78,abs(p.x+.4 + .28*broad));
        vec3 river = mix(vec3(.002,.012,.024),vec3(.004,.25,.265),channel*(.26 + .48*broad));
        river += vec3(.053,.43,.47) * (shine + .37*caustic) * channel;
        river *= (1.-smoothstep(.42,2.98,depth)) * (1.-.36*uNight);
        river *= .68 + .32*smoothstep(.48,1.4, depth + 1.15 - p.x);
        // Rough reflection of the lantern broken up by travelling ripples.
        float dx = vP.x - uLantern.x - (vP.z - uLantern.z) * vEye.x / max(.26,vEye.z);
        float d = abs(dx + .32*(wave-.5) + .14*(fine-.5));
        float halo = exp(-d * 4.1);
        float streak = exp(-d * 18.) * smoothstep(.28,.8,wave+.24*fine);
        vec3 amber = vec3(1.,.39,.079) * (.57*halo + 2.2 * streak);
        river += amber * uLamp * (1.-smoothstep(.13,.93,depth)) * (.42+fine);
        river *= 1. - .86 * smoothstep(0.,.074,${RIVER.toFixed(3)} - vP.y);
        gl_FragColor = vec4(river,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const geo = new THREE.PlaneGeometry(1, 1, 46, 30);
  for (let j = 0; j <= 30; j++) {
    const depth = Math.max(0, j - 1) * .124;
    const bend = THREE.MathUtils.smoothstep(depth, .4, 3.4);
    for (let i = 0; i <= 46; i++) {
      const s = i / 23 - 1;
      const x = s * (1.95 - bend * .94) - bend * 1.13;
      const z = .016 - depth + .029 * sin(7 * x);
      geo.attributes.position.setXYZ(j * 47 + i, x, j === 0 ? CAVE.floor - .04 : RIVER, z);
    }
  }
  const surface = new THREE.Mesh(geo, material);
  surface.name = 'Underground river';
  return surface;
}

function formations(group: THREE.Group, stone: THREE.MeshStandardMaterial) {
  // Irregular fluted deposits grow downwards from wet ceiling joints.
  const rand = createRng(192);
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], faces: number[] = [];
  for (const [cx, cz, y, radius] of [
    [-1.35, -.42, -.82, .17], [-1.08, -.49, -.73, .09], [-.92, -.48, -.55, .14],
    [-.56, -.76, -.62, .075], [-.49, -.78, -.47, .074], [-.25, -1.02, -.51, .17],
    [.97, -1.57, -.85, .14], [1.33, -.22, -.72, .15],
    [-1.44, -1.67, -1.14, .19], [-1.06, -1.63, -.91, .15], [-.76, -1.75, -.85, .09],
  ]) {
    const slices = 9;
    const start = positions.length / 3;
    for (let j = 0; j < 6; j++) {
      const t = j / 5;
      for (let i = 0; i < slices; i++) {
        const a = i * 2 * Math.PI / slices;
        const r = radius * (.64 + rand() * .61) * (.084 + .55 * t + 1.27 * t ** 3);
        const yy = THREE.MathUtils.lerp(y, -.073, t);
        positions.push(cx + r * cos(a) + .047 * t, yy, cz + r * sin(a) + .021 * sin(t * 11));
        const color = new THREE.Color(0x897665).multiplyScalar((.71 - .54 * t) * (.58 + .44 * rand()) / (1 + cz * cz));
        colors.push(color.r, color.g, color.b);
        uvs.push(cx + r * cos(a), yy * .39);
        if (j === 5) continue;
        const n = start + j * slices + i, next = start + j * slices + (i + 1) % slices;
        faces.push(n, n + slices, next, next, n + slices, next + slices);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const tips = new THREE.Mesh(geometry, stone);
  tips.name = 'Limestone dripstones';
  tips.receiveShadow = true;
  group.add(tips);
}

// Boards, pegs, lashings and cage bars are static. Batch each finish once.
function joinParts(group: THREE.Group) {
  group.updateMatrixWorld(true);
  const toLocal = group.matrixWorld.clone().invert();
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  group.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    const batch = parts.get(obj.material) ?? [];
    batch.push(obj.geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toLocal, obj.matrixWorld)));
    parts.set(obj.material, batch);
  });
  group.clear();
  for (const [material, batch] of parts) {
    const mesh = new THREE.Mesh(mergeGeometries(batch), material);
    mesh.receiveShadow = mesh.castShadow = true;
    group.add(mesh);
  }
}

// Keep the landing to one side, with the dark bend visible beyond it.
function landing(group: THREE.Group, M: MaterialBank) {
  const rng = createRng(6240);
  const planks = new THREE.Group();
  const twine = M.rope.clone();
  twine.color.setHex(0x896037);
  planks.position.set(.931, RIVER + .129, -.09);
  planks.rotation.y = .12;
  for (const x of [-.292, .292]) addBox(planks, .068, .088, 1.46, M.woodDark, x, -.056, -.63);
  for (let i = 0; i < 10; i++) {
    const board = addBox(planks, .73 + rng() * .072, .051, .123, i % 3 ? M.woodWarm : M.woodMid,
      .037 * (rng() - .5), .012 * rng(), -.138 * i);
    board.rotation.y = (rng() - .5) * .082;
    board.rotation.z = (rng() - .5) * .048;
    for (const x of [-.272, .272]) {
      board.add(makeCyl(.008, .01, .006, M.iron, 6, x, .026, 0));
    }
  }
  for (const [x, z, h] of [[-.32, 0, .35], [.32, 0, .39], [-.32, -1.19, .42], [.32, -1.19, .39]]) {
    planks.add(makeCyl(.035, .046, h + .31, M.woodDark, 9, x, (h - .31) / 2, z));
    for (let j = 0; j < 3; j++) planks.add(makeCyl(.039, .041, .012, twine, 9, x, h - .062 + j * .013, z));
  }
  const rope = makeTube([
    new THREE.Vector3(-.32, .297, 0), new THREE.Vector3(-.34, .186, -.58), new THREE.Vector3(-.32, .36, -1.19),
  ], .012, twine, { segments: 12, radial: 5 });
  planks.add(rope);
  // Loose end of a coiled mooring line on the worn boards.
  const loops = Array.from({ length: 74 }, (_, i) => {
    const r = .053 + i * .00137, a = i * .312;
    return new THREE.Vector3(-.137 + r * cos(a), .053 + .003 * sin(a * 2), -.37 + r * sin(a));
  });
  loops.push(new THREE.Vector3(-.313, .054, -.459), new THREE.Vector3(-.394, .04, -.403),
    new THREE.Vector3(-.426, -.045, -.317));
  planks.add(makeTube(loops, .0116, twine, { segments: 92, radial: 6 }));
  group.add(planks);
  const postX = .992;
  addBox(group, .079, .953, .087, M.woodDark, postX, -.84, LAMP.z);
  addBox(group, .88, .067, .085, M.woodMid, postX - .309, -.459, LAMP.z);
  group.add(makeStrut(new THREE.Vector3(postX, -.73, LAMP.z), new THREE.Vector3(.69, -.46, LAMP.z), .031, M.woodDark, 7));
  for (const x of [.337, .961]) {
    const band = makeCyl(.063, .063, .04, twine, 9, x, -.46, LAMP.z);
    band.rotation.z = Math.PI / 2;
    group.add(band);
  }
  joinParts(group);
}

function keroseneLamp(clock: WaterClock, M: MaterialBank) {
  const group = new THREE.Group();
  group.name = 'Explorer’s kerosene lantern';
  group.position.copy(LAMP);
  const metal = M.iron;
  group.add(
    makeCyl(.081, .097, .047, metal, 16, 0, -.119),
    makeCyl(.077, .085, .013, M.brassBright, 16, 0, -.09),
    makeCyl(.052, .098, .047, metal, 16, 0, .116),
    makeCyl(.059, .052, .042, M.brass, 12, 0, .156),
    makeCyl(.049, .066, .014, metal, 16, 0, .183),
  );
  for (const sign of [-1, 1]) {
    group.add(makeTube([new THREE.Vector3(sign * .069, -.121, 0), new THREE.Vector3(sign * .104, .003, 0),
      new THREE.Vector3(sign * .072, .133, 0)], .009, metal, { segments: 9, radial: 5 }));
  }
  group.add(makeTube([
    new THREE.Vector3(-.072, .135, 0), new THREE.Vector3(-.094, .219, 0),
    new THREE.Vector3(0, .297, 0), new THREE.Vector3(.094, .219, 0), new THREE.Vector3(.072, .135, 0),
  ], .0075, metal, { segments: 18, radial: 6 }));
  group.add(makeCyl(.01, .01, .092, metal, 7, 0, .34));
  group.add(makeCyl(.016, .032, .032, M.brass, 12, 0, -.072));
  joinParts(group);

  const glass = new THREE.MeshBasicMaterial({ color: 0xffa328, transparent: true, opacity: .57, depthWrite: false });
  const chimney = new THREE.Mesh(new THREE.LatheGeometry([
    [.062, -.09], [.081, -.06], [.084, -.023], [.069, .043], [.059, .093],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 18), glass);
  chimney.renderOrder = 3;
  const flame = new THREE.Mesh(new THREE.LatheGeometry([
    [0, 0], [.022, .008], [.034, .035], [.027, .072], [.009, .108], [.001, .143],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 12),
    new THREE.MeshBasicMaterial({ color: 0xfff9ce, toneMapped: false }));
  flame.position.y = -.066;
  const light = new THREE.PointLight(0xff972d, 1.46, 1.87, 1.55);
  light.position.set(0, .017, .036);
  const halo = addGlowSprite(group, new THREE.Vector3(0, 0, .064), .85, 0xffad46, .69);
  group.add(chimney, flame, light);
  const update = (time: number) => {
    const power = 1 + .056 * sin(time * 6.31) + .033 * sin(time * 14.8 + .58) + .026 * sin(time * 23.6);
    light.intensity = 1.46 * power;
    flame.scale.y = 1 + 1.46 * (power - 1);
    flame.rotation.z = .089 * sin(time * 8.6);
    halo.material.opacity = .68 * power;
    clock.uLamp.value = power;
  };
  return { group, update };
}

export function addGrotto(parent: THREE.Group, M: MaterialBank, stone: THREE.MeshStandardMaterial,
  rocks: Scree, clock: WaterClock) {
  const group = new THREE.Group();
  group.name = 'Underground river landing';
  group.position.set(CAVE.x, 0, FRONT);
  parent.add(group);
  group.add(river(clock));
  formations(group, stone);
  const dock = new THREE.Group();
  dock.name = 'Old timber landing';
  landing(dock, M);
  group.add(dock);
  const lamp = keroseneLamp(clock, M);
  group.add(lamp.group);

  const rand = createRng(934);
  function rock(x: number, h: number, z: number, size: number, color: number) {
    const pt = new THREE.Vector3(CAVE.x + x, h, FRONT + z);
    rocks.add(pt, size * 1.21, size * (.57 + .49 * rand()), size * .95, color, rand() * Math.PI, .77);
  }
  for (let i = 0; i < 58; i++) {
    const side = i % 2 ? -1 : 1;
    const depth = rand() * 2.62;
    const x = side * (1.43 - .27 * depth - .33 * rand()) - depth * .238;
    const size = .061 + rand() ** 2 * .249;
    if (side > 0 && depth < 1.68 && x < 1.31 + size) continue;
    rock(x, RIVER - .023, -depth, size, depth > 1 ? 0x212431 : 0x414044);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const x = side * (.84 + rand() * .88);
      rock(x, RIVER - .048, -.022, (.055 + rand() * .086) * Math.abs(x), i % 2 ? 0x63594f : 0x524d48);
    }
  }
  for (const x of [-.84, -.72, -.63, .18, .29]) rock(x, RIVER - .023, -.29 - rand() * .37, .06 + rand() * .065, 0x3b4e50);
  return lamp.update;
}
