import * as THREE from 'three';
import { createRng } from '../scene/mathHelpers';
import type { GameStore } from './state';

export interface KorokDef {
  id: string;
  title: string;
  clue: string;
  foundMsg: string;
}

export const KOROK_DEFS: KorokDef[] = [
  {
    id: 'windmill',
    title: '背面木塔小风车',
    clue: '转到驿站「背面回望」，在木塔后的草地上找一架旋转的小风车。',
    foundMsg: '呀哈哈！风吹得小风车转个不停！',
  },
  {
    id: 'bell-triple',
    title: '铜铃三连响',
    clue: '连续点击 STABLE 门头或柜台铜铃 3 次，唤醒藏在门檐下的家伙。',
    foundMsg: '呀哈哈！叮铃叮铃，听见你回来啦！',
  },
  {
    id: 'lotus-ripple',
    title: '莲池涟漪',
    clue: '轻轻点击莲池里的睡莲或水面，看锦鲤游动时就会现身。',
    foundMsg: '呀哈哈！水花把我的叶子溅湿啦！',
  },
  {
    id: 'horse-apple',
    title: '旅马的苹果礼',
    clue: '打开旅马卡片，亲手给爱马喂一颗海拉鲁苹果。',
    foundMsg: '呀哈哈！我也想分一口脆苹果！',
  },
  {
    id: 'winter-fire',
    title: '雪地里的暖炉',
    clue: '在冬季（或雪天）把篝火点燃，融化炉边的小雪堆。',
    foundMsg: '呀哈哈！终于等到火苗把我烘暖啦！',
  },
  {
    id: 'night-fireflies',
    title: '星夜萤火簇',
    clue: '把天色滑到「星夜」，点中庭院边那簇散发青金光的流萤。',
    foundMsg: '呀哈哈！在黑夜里也能被你找到！',
  },
  {
    id: 'roof-leaf',
    title: '屋檐下的嫩叶',
    clue: '留意圆帐高处的彩旗旁，有一片摇摇晃晃的小金叶。',
    foundMsg: '呀哈哈！这里的风最凉快了！',
  },
];

export interface KorokSystem {
  discover: (id: string, worldPos?: THREE.Vector3) => boolean;
  update: (elapsed: number, nightFactor: number, isWinterOrSnow: boolean, fireLit: boolean) => void;
  getInteractiveObjects: () => THREE.Object3D[];
}

export function createKorokSystem(opts: {
  scene: THREE.Scene;
  stableGroup: THREE.Group;
  groundY: number;
  store: GameStore;
  onDiscover: (def: KorokDef, worldPos: THREE.Vector3) => void;
}): KorokSystem {
  const { scene, stableGroup, groundY, store, onDiscover } = opts;
  const root = new THREE.Group();
  root.name = 'Korok hide-and-seek props';
  scene.add(root);

  const worldOf = (lx: number, ly: number, lz: number) => stableGroup.localToWorld(new THREE.Vector3(lx, ly, lz));
  const interactive: THREE.Object3D[] = [];
  const markProp = (obj: THREE.Object3D, id: string) => {
    obj.traverse((c) => {
      c.userData.korokId = id;
    });
    interactive.push(obj);
  };

  // 1. Backside miniature pinwheel (Korok: windmill)
  const pinwheel = new THREE.Group();
  const pwPos = worldOf(-0.85, 0, -4.15);
  pwPos.y = groundY;
  pinwheel.position.copy(pwPos);
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.04, 1.05, 6),
    new THREE.MeshStandardMaterial({ color: 0x6f4a2b, roughness: 0.8 })
  );
  stick.position.y = 0.52;
  pinwheel.add(stick);
  const blades = new THREE.Group();
  blades.position.set(0, 1.0, 0.05);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xffd56e, emissive: 0x6e4a10, emissiveIntensity: 0.35, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 3), bladeMat);
    b.rotation.z = (i * Math.PI) / 2;
    b.position.set(Math.cos((i * Math.PI) / 2 + Math.PI / 2) * 0.16, Math.sin((i * Math.PI) / 2 + Math.PI / 2) * 0.16, 0);
    blades.add(b);
  }
  pinwheel.add(blades);
  markProp(pinwheel, 'windmill');
  root.add(pinwheel);

  // 2. Roof leaf (Korok: roof-leaf)
  const roofLeaf = new THREE.Group();
  roofLeaf.position.copy(worldOf(0.85, 4.95, 1.25));
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xb7f268,
    emissive: 0x5c9b18,
    emissiveIntensity: 0.55,
    roughness: 0.55,
  });
  const leafMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), leafMat);
  leafMesh.scale.set(0.7, 1.25, 0.25);
  roofLeaf.add(leafMesh);
  markProp(roofLeaf, 'roof-leaf');
  root.add(roofLeaf);

  // 3. Night firefly cluster (Korok: night-fireflies)
  const nightCluster = new THREE.Group();
  const nfPos = worldOf(-5.2, 0.95, -0.2);
  nightCluster.position.copy(nfPos);
  const rng = createRng(771);
  const orbs: THREE.Mesh[] = [];
  const orbMat = new THREE.MeshBasicMaterial({ color: 0x99ffe6, toneMapped: false, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 6; i++) {
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), orbMat);
    o.userData = { a: rng() * 6.28, r: 0.18 + rng() * 0.26, y: (rng() - 0.5) * 0.45, sp: 1 + rng() * 1.2 };
    nightCluster.add(o);
    orbs.push(o);
  }
  nightCluster.visible = false;
  markProp(nightCluster, 'night-fireflies');
  root.add(nightCluster);

  // 4. Winter snow mound next to campfire (auto-discovered when lighting fire in winter/snow)
  const snowMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.92, emissive: 0x6286a8, emissiveIntensity: 0.18 })
  );
  const smPos = worldOf(2.85, 0, 3.6);
  smPos.y = groundY + 0.05;
  snowMound.position.copy(smPos);
  snowMound.scale.set(1.2, 0.55, 1.0);
  snowMound.visible = false;
  root.add(snowMound);

  const anchors: Record<string, THREE.Vector3> = {
    windmill: pwPos.clone().add(new THREE.Vector3(0, 1.0, 0)),
    'roof-leaf': roofLeaf.position.clone(),
    'night-fireflies': nfPos.clone(),
    'winter-fire': smPos.clone(),
  };

  function discover(id: string, worldPos?: THREE.Vector3): boolean {
    const def = KOROK_DEFS.find((k) => k.id === id);
    if (!def) return false;
    const isNew = store.markKorok(id);
    if (!isNew) return false;
    const p = worldPos || anchors[id] || worldOf(0, 2.5, 0);
    onDiscover(def, p);
    return true;
  }

  function update(elapsed: number, nightFactor: number, isWinterOrSnow: boolean, fireLit: boolean) {
    // Windmill spin
    blades.rotation.z = elapsed * 2.4;
    pinwheel.visible = !store.state.foundKoroks.includes('windmill');

    // Roof leaf bob
    roofLeaf.rotation.z = Math.sin(elapsed * 2.8) * 0.25;
    roofLeaf.rotation.y = elapsed * 0.9;
    roofLeaf.visible = !store.state.foundKoroks.includes('roof-leaf');

    // Night fireflies appear only at night
    const showNight = nightFactor > 0.55 && !store.state.foundKoroks.includes('night-fireflies');
    nightCluster.visible = showNight;
    if (showNight) {
      for (const o of orbs) {
        const d = o.userData;
        o.position.set(
          Math.cos(elapsed * d.sp + d.a) * d.r,
          d.y + Math.sin(elapsed * 1.9 + d.a) * 0.16,
          Math.sin(elapsed * d.sp + d.a) * d.r
        );
      }
    }

    // Snow mound near fire melts when fire is lit in winter/snow
    const snowFound = store.state.foundKoroks.includes('winter-fire');
    snowMound.visible = isWinterOrSnow && !snowFound;
    if (isWinterOrSnow && fireLit && !snowFound) {
      discover('winter-fire', smPos);
    }
  }

  return {
    discover,
    update,
    getInteractiveObjects: () => interactive,
  };
}
