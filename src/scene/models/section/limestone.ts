import * as THREE from 'three';
import { createRng } from '../../mathHelpers';
import { makeCanvasTex } from '../../textures';
import { BED, CAVE, FRONT, POOL, spillDistance } from './layout';

const { lerp, smoothstep } = THREE.MathUtils;
const { abs, sin, cos, floor } = Math;
type Point = { pos: THREE.Vector3; color: THREE.Color; u: number; v: number; cut: number };

// Linear noise gives chipped planes. At longer wavelengths this becomes the
// tilt of a bed. Nothing depends on the number of vertices around a corner.
function noise(x: number, y: number) {
  const i = floor(x), j = floor(y);
  const hash = (a: number, b: number) => {
    const h = Math.imul(a, 501125321) ^ Math.imul(b, 1136930381);
    return Math.imul(h ^ (h >>> 13), 1597334677) / 2147483648;
  };
  return lerp(lerp(hash(i, j), hash(i + 1, j), x - i),
              lerp(hash(i, j + 1), hash(i + 1, j + 1), x - i), y - j);
}

// Fine lines of sediment, mineral flecks and branching hairline fractures.
// Larger faults and bedding ledges belong to the geometry below.
function limestoneGrain() {
  const rand = createRng(687);
  return makeCanvasTex(1536, 512, (ctx, w, h) => {
    ctx.fillStyle = '#ebe7e2';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const x = rand() * w, y = rand() * h, len = 4 + rand() ** 2 * 190;
      ctx.strokeStyle = rand() > .52 ? 'rgba(75,53,44,.087)' : 'rgba(255,255,250,.44)';
      ctx.lineWidth = .45 + rand() ** 5 * 3.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 1; j < 8; j++) {
        const a = x + j * len / 8;
        ctx.lineTo(a, y + 2 * sin(a * .05 + y) + rand() * 1.5);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 143; i++) {
      let x = rand() * w, y = rand() * h;
      const lean = (rand() - .5) * 1.55;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 7; j++) {
        const dy = 3 + rand() * 11;
        x += lean * dy + (rand() - .5) * 12;
        y += dy;
        ctx.lineTo(x, y);
        if (rand() < .2) {
          ctx.lineTo(x - lean * 24, y + 10);
          ctx.moveTo(x, y);
        }
      }
      ctx.strokeStyle = 'rgba(42,33,34,.42)';
      ctx.lineWidth = .58 + rand() * 1.24;
      ctx.stroke();
      ctx.translate(1.4, -.45);
      ctx.strokeStyle = 'rgba(255,255,255,.54)';
      ctx.stroke();
      ctx.translate(-1.4, .45);
    }
    for (let i = 0; i < 84000; i++) {
      const size = .3 + rand() ** 6 * 3;
      ctx.fillStyle = rand() < .58 ? 'rgba(57,40,32,.115)' : 'rgba(255,255,255,.64)';
      ctx.fillRect(rand() * w, rand() * h, size * 1.6, size);
    }
  }, { repeat: true, aniso: 4 });
}

class RockSurface {
  private positions: number[] = [];
  private colors: number[] = [];
  private uvs: number[] = [];
  private triangles: number[] = [];

  add(p: Point) {
    this.positions.push(p.pos.x, p.pos.y, p.pos.z);
    this.colors.push(p.color.r, p.color.g, p.color.b);
    this.uvs.push(p.u, p.v);
    return this.positions.length / 3 - 1;
  }

  tri(a: number, b: number, c: number) {
    this.triangles.push(a, b, c);
  }

  mesh(material: THREE.Material, name: string) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setIndex(this.triangles);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    return mesh;
  }
}

// Signed distance-like field for the cave mouth. A long joint makes the
// lintel lopsided, and the lower limit forms a sill below the stream.
function opening(p: THREE.Vector3) {
  if (p.z < FRONT - .32 || abs(p.x - CAVE.x) > CAVE.rx + .36) return 1;
  const x = (p.x - CAVE.x) / CAVE.rx;
  const y = (p.y - CAVE.y + x * .075) / CAVE.ry;
  const weathering = .24 * noise(x * 4.5 + 1, y * 2) + .105 * noise(x * 12, y * 5);
  return Math.max(abs(x) ** 2.35 + abs(y) ** 2.5 - 1 + weathering, (CAVE.floor - p.y) * 4);
}

// Intersect just the aperture, not the tens of thousands of cliff triangles
// on every mouse move. Reject rays from behind and from above the meadow.
export function cavePicker(section: THREE.Group) {
  const inverse = new THREE.Matrix4();
  const ray = new THREE.Ray();
  const p = new THREE.Vector3();
  return (worldRay: THREE.Ray) => {
    ray.copy(worldRay).applyMatrix4(inverse.copy(section.matrixWorld).invert());
    if (ray.direction.z > -.2) return false;
    const t = (FRONT + .14 - ray.origin.z) / ray.direction.z;
    return t > 0 && opening(ray.at(t, p)) < 0;
  };
}

function crossPoint(a: Point, b: Point): Point {
  const t = a.cut / (a.cut - b.cut);
  return {
    pos: a.pos.clone().lerp(b.pos, t), color: a.color.clone().lerp(b.color, t),
    u: lerp(a.u, b.u, t), v: lerp(a.v, b.v, t), cut: 0,
  };
}

// Depth, opening scale and brightness along the bend in the underground river.
const tunnelProfile = [
  [0, 1, .84], [.12, .95, .62], [.32, .91, .42], [.58, .98, .33],
  [.94, .93, .23], [1.28, .81, .16], [1.72, .84, .13],
  [2.1, .73, .09], [2.45, .57, .05], [2.93, .54, .02], [3.35, .42, .008],
];

// Continue each actual cut edge into successively darker limestone chambers.
// The bend hides the far end of the tunnel when viewed from the front.
function tunnelPoint(edge: Point, layer: number): Point {
  const [depth, size, shade] = tunnelProfile[layer];
  const { x, y, z } = edge.pos;
  const bend = smoothstep(depth, .4, 3.4);
  const rough = layer === 0 ? 0 : .095 * noise(x * 4 + layer * 5, y * 5 - layer * 2);
  const p = new THREE.Vector3(
    CAVE.x + (x - CAVE.x) * (size + rough) - bend * 1.13,
    CAVE.y + (y - CAVE.y) * (size + rough * 1.13) - bend * .38,
    lerp(z, FRONT + rough, smoothstep(depth, 0, .65)) - depth
  );
  const c = edge.color.clone().lerp(new THREE.Color(0x506170), .46 + .54 * bend);
  c.multiplyScalar(shade * (1 + 2.6 * rough));
  return { pos: p, color: c, u: edge.u + depth * .13, v: edge.v + depth * .26, cut: 0 };
}

function carve(cliff: RockSurface, cave: RockSurface, points: Point[]) {
  const end = cave.add({
    pos: new THREE.Vector3(CAVE.x - 1.35, -1.36, FRONT - 3.9),
    color: new THREE.Color(0x010407), u: 0, v: 0, cut: 0,
  });
  const shared = new Map<number, { vertex: number; ring: number[] }>();
  function intersect(a: number, b: number) {
    const key = Math.min(a, b) * points.length + Math.max(a, b);
    const prior = shared.get(key);
    if (prior) return prior;
    const edge = crossPoint(points[a], points[b]);
    const ring = tunnelProfile.map((_, layer) => cave.add(tunnelPoint(edge, layer)));
    ring.push(end);
    const result = { vertex: cliff.add(edge), ring };
    shared.set(key, result);
    return result;
  }

  return function triangle(a: number, b: number, c: number) {
    const count = +(points[a].cut < 0) + +(points[b].cut < 0) + +(points[c].cut < 0);
    if (!count) return cliff.tri(a, b, c);
    if (count === 3) return;
    // Rotate so that a is the isolated vertex. The two intersections are
    // shared with the neighbouring triangles and with the cave lining.
    if ((points[b].cut < 0) === (count === 1)) [a, b, c] = [b, c, a];
    else if ((points[c].cut < 0) === (count === 1)) [a, b, c] = [c, a, b];
    const ab = intersect(a, b), ac = intersect(a, c);
    if (count === 1) {
      cliff.tri(ab.vertex, b, c);
      cliff.tri(ab.vertex, c, ac.vertex);
    } else cliff.tri(a, ab.vertex, ac.vertex);
    const [l, r] = count === 1 ? [ab.ring, ac.ring] : [ac.ring, ab.ring];
    for (let j = 0; j < l.length - 1; j++) {
      cave.tri(l[j], r[j], l[j + 1]);
      if (j < l.length - 2) cave.tri(r[j], r[j + 1], l[j + 1]);
    }
  };
}

// Depositional layers from the water's edge down to the wood. Each row sets
// the nominal elevation, face relief, mineral colour and shadow at its foot.
const beds = [
  [.48, .17, 0x798044, .62],
  [.30, .25, 0x867958, .74],
  [.11, .161, 0x9a8268, .57],
  [.015, .20, 0x7c6754, .94],
  [-.31, .204, 0x998064, .51],
  [-.49, .129, 0x866e5b, .87],
  [-.86, .235, 0x807368, .66],
  [-.94, .139, 0xa78f74, .77],
  [-1.23, .207, 0x776961, .81],
  [-1.52, .16, 0x645c58, .58],
  [BED - .035, .12, 0x544c4b, .55],
] as const;

export function buildRockSection(
  parent: THREE.Group,
  edge: THREE.Vector2[],
  normals: THREE.Vector2[],
) {
  const cliff = new RockSurface();
  const cave = new RockSurface();
  const points: Point[] = [];
  const grain = limestoneGrain();
  const stone = new THREE.MeshStandardMaterial({
    map: grain, roughness: .95, vertexColors: true,
    bumpMap: grain, bumpScale: .008, flatShading: true,
  });

  const distance = [0];
  for (let i = 0; i < edge.length; i++) {
    distance.push(distance[i] + edge[i].distanceTo(edge[(i + 1) % edge.length]));
  }

  function column(p: THREE.Vector2, n: THREE.Vector2, s: number) {
    const x = p.x, z = p.y;
    const a = x + z * .713, b = z - x * .31;
    const gap = spillDistance(x, z);
    const chute = 1 - smoothstep(gap, .78, 1.2);
    const wet = 1 - smoothstep(gap, .81, 1.54);
    const lip = noise(a * 3.4, b * 3.4);
    const inlet = 1 - smoothstep(gap + .11 * lip, .94, 1.18);
    const crest = lerp(.491 + .053 * lip + .027 * noise(a * 9, b * 9), .351, inlet);
    const u = s / distance[edge.length] * 8;
    const point = (y: number, d: number, color: THREE.Color, v: number) => {
      const pos = new THREE.Vector3(x + n.x * d, y, z + n.y * d);
      const item = { pos, u, v, color, cut: opening(pos) };
      points.push(item);
      cliff.add(item);
    };

    const moss = new THREE.Color(0x728043).lerp(new THREE.Color(0xa59066),
      smoothstep(noise(a * 1.83, b * 2.03) + wet, -.46, .5));
    moss.lerp(new THREE.Color(0x235955), inlet);
    point(.315, -.03, moss.clone().multiplyScalar(.42), 1.12);
    point(crest - .018, -.021, moss.clone().multiplyScalar(.77), 1.084);
    point(crest + .015 * lip, .063 + .026 * lip, moss.clone().multiplyScalar(1.12), 1.045);

    const tilt = .153 * sin(a * .88 + b * .52) + .123 * noise(a * .59, b * .81);
    const joint = (h: number) => sin(1.76 * a - .59 * b + h * .91 + .41 * cos(b * 2.2 + a * 2.8 - h));
    const offsets = beds.map(([h], i) => {
      if (!i) return crest - .018;
      const erosion = .076 * noise(a * 1.6 + .47 * h, b * 1.67 + h) + .027 * noise(a * 7, b * 7);
      const shift = .111 * Math.tanh(joint(h) * 15) + .069 * cos(b * 2.34 + h * 3.1);
      const envelope = smoothstep(h, BED, -1.15) * (1 - smoothstep(h, -.34, .47));
      return h + (tilt + shift + erosion) * envelope;
    });
    // Keep even the thinnest part of a slipped bed from folding inside out.
    for (let i = 1; i < offsets.length; i++) {
      offsets[i] = THREE.MathUtils.clamp(offsets[i], BED + .032 * (beds.length - i - 1), offsets[i - 1] - .032);
    }

    for (let i = 0; i < beds.length - 1; i++) {
      const [h, relief, color, shade] = beds[i];
      const splits = Math.ceil((h - beds[i + 1][0]) / .095) + 2;
      const loss = .1 + .9 * smoothstep(noise(a * .84 + i * 3, b * .75), -.43, .46);
      const earth = new THREE.Color(color);
      const stain = noise(a * .92 + .2 * h, b * .85 + h * .39);
      earth.lerp(new THREE.Color(0x606065), smoothstep(stain, -.32, .68) * .62);
      const veining = .91 + .24 * noise(a * 1.39 + i, b * 1.35 - i);
      for (let j = 0; j < splits; j++) {
        const t = j / splits;
        const y = lerp(offsets[i], offsets[i + 1], t);
        const seam = (j === 0 || j === splits - 1) ? loss : 0;
        const fracture = 1 - smoothstep(abs(joint(y)), .034, .22);
        const split = 1 - smoothstep(abs(noise(a * 1.4 + y * .93, b * 1.5 - y * .53)), .045, .15);
        const ridge = noise(a * 1.9 - .6 * y, b * 2.2 + y * 2.6);
        const chips = noise(a * 6.32 + y * 1.9, b * 5.28 + y * 9.06);
        const ledge = .137 * ridge + .051 * chips + .05 * noise(a * 4 - y, b * 4 + y);
        const distance = relief + ledge - .072 * seam - .115 * fracture - .033 * split;
        // Recess the cliff beneath each spill. The crown lies below the
        // water plane in the notch, with a scooped wet wall further down.
        // Retain a lip outside the submerged basin even at a deep fissure.
        const d = Math.max(lerp(-.125, .026, smoothstep(y, .17, .29)),
          lerp(distance, -.036 + .054 * ridge + .023 * chips, chute));
        const tint = veining * (1 + .15 * chips + .186 * ridge) * (1 - .58 * fracture - .23 * split)
          * (1 - .36 * wet) * (1 - (1 - shade) * seam) * (1 - .28 * (1 - smoothstep(y, BED, BED + .12)));
        const c = earth.clone().lerp(new THREE.Color(0x536569), wet * .65);
        if (i < 3) c.lerp(moss, (1 - i / 3) * smoothstep(lip + .2 * chips, -.46, .67) * .9);
        if (y < POOL) c.lerp(new THREE.Color(0x454247), .38);
        point(y, d, c.multiplyScalar(tint), (lerp(h, beds[i + 1][0], t) - BED) / 2.2);
      }
    }
    point(BED - .027, .125, new THREE.Color(0x312830), 0);
  }

  for (let i = 0; i < edge.length; i++) {
    const next = (i + 1) % edge.length;
    const count = Math.ceil((distance[i + 1] - distance[i]) / .092);
    for (let j = 0; j < count; j++) {
      const t = j / count;
      column(edge[i].clone().lerp(edge[next], t), normals[i].clone().lerp(normals[next], t).normalize(),
        lerp(distance[i], distance[i + 1], t));
    }
  }
  const stride = points.length;
  column(edge[0], normals[0], distance[edge.length]);
  const rows = points.length - stride;
  const triangle = carve(cliff, cave, points);
  for (let k = 0; k < stride; k++) {
    if (k % rows === rows - 1) continue;
    const a = k, b = k + rows;
    if ((a + Math.floor(k / rows)) % 2) {
      triangle(a, b, a + 1);
      triangle(b, b + 1, a + 1);
    } else {
      triangle(a, b, b + 1);
      triangle(a, b + 1, a + 1);
    }
  }

  const face = cliff.mesh(stone, 'Faulted limestone and shale');
  face.castShadow = true;
  const lining = cave.mesh(stone, 'Weathered limestone grotto');
  lining.castShadow = true;
  parent.add(face, lining);
  return stone;
}
