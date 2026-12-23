import * as THREE from 'three';
import {
  cloneRepeatTex,
  makeAwningTex,
  makeBannerTex,
  makeClothWeaveTex,
  makeDirtPathTex,
  makeEarthySoilStrataTex,
  makeMeadowTex,
  makeNoticeBoardTex,
  makePaperWindowTex,
  makePlankTex,
  makePlaqueTex,
  makePlasterTex,
  makeRoofTileTex,
  makeRosetteTex,
  makeShrineGlowTex,
  makeStableSignTex,
  makeStoneTex,
  makeStrawTex,
  makeValanceTex,
  makeWaterRimTex,
  makeWalnutTex,
  makeWoodTex,
} from './textures';

export interface MaterialBank {
  [key: string]: any;
  padMats: THREE.MeshStandardMaterial[];
  lanternPaper: THREE.MeshStandardMaterial;
  paperWindow: THREE.MeshStandardMaterial;
  saddleCloth: THREE.MeshStandardMaterial;
  saddleClothDark: THREE.MeshStandardMaterial;
  horseCoat: THREE.MeshStandardMaterial;
  meadowTop: THREE.MeshStandardMaterial;
  dirtPath: THREE.MeshStandardMaterial;
}

export function createMaterials(): MaterialBank {
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  const basic = (p: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial(p);

  const woodDarkTex = makeWoodTex(4335648, 4, 0.18);
  const woodWarmTex = makeWoodTex(8015156, 8, 0.22);
  const woodLightTex = makeWoodTex(10710086, 13, 0.2);
  const stoneTex = makeStoneTex(12);
  const roofTex = makeRoofTileTex(4);
  const plasterTex = makePlasterTex(8);
  const plankTex = makePlankTex(9);
  const strawTex = makeStrawTex(14);
  const earthSoilTex = makeEarthySoilStrataTex(67);
  const waterRimTex = makeWaterRimTex(21);
  const paperWinTex = makePaperWindowTex(4);

  const plaqueTex = makePlaqueTex();
  const bannerTex = makeBannerTex();
  const shrineTex = makeShrineGlowTex();

  const M: MaterialBank = {
    woodPlinth: std({ map: makeWalnutTex(), color: 0xd8d0c9, roughness: 0.42, metalness: 0.035, vertexColors: true }),
    inlaidBrass: std({ color: 0xe0b373, roughness: 0.32, metalness: 0.62, emissive: 0x6b3d15, emissiveIntensity: 0.16 }),
    brass: std({ color: 10385224, roughness: 0.32, metalness: 0.78 }),
    brassBright: std({ color: 14923374, roughness: 0.24, metalness: 0.84 }),
    gold: std({ color: 13014868, roughness: 0.28, metalness: 0.78 }),
    iron: std({ color: 2435371, roughness: 0.44, metalness: 0.66 }),
    woodDark: std({ map: cloneRepeatTex(woodDarkTex, 1.6, 0.45), color: 6243127, roughness: 0.68, metalness: 0.02 }),
    woodMid: std({ map: cloneRepeatTex(makeWoodTex(5648934, 7, 0.22), 1.5, 0.5), color: 15917008, roughness: 0.64 }),
    woodWarm: std({ map: cloneRepeatTex(woodWarmTex, 1.2, 0.6), color: 12754049, roughness: 0.62 }),
    woodLight: std({ map: cloneRepeatTex(woodLightTex, 1.1, 0.55), color: 14862764, roughness: 0.67 }),
    woodPlank: std({ map: cloneRepeatTex(plankTex, 1.3, 1.2), color: 10123880, roughness: 0.67 }),
    woodPlankWarm: std({ map: cloneRepeatTex(plankTex, 1.25, 1.15), color: 14070167, roughness: 0.64 }),
    woodDoor: std({ map: cloneRepeatTex(woodDarkTex, 0.8, 1.2), color: 9198665, roughness: 0.6 }),
    planks: std({ map: cloneRepeatTex(plankTex, 1, 1), color: 14731184, roughness: 0.66 }),
    plaster: std({ map: cloneRepeatTex(plasterTex, 1.35, 1.02), color: 16773337, roughness: 0.86 }),
    plasterLight: std({ map: cloneRepeatTex(plasterTex, 1.25, 1), color: 16774887, roughness: 0.86 }),
    roofMat: std({ map: cloneRepeatTex(roofTex, 1, 1), color: 16777215, roughness: 0.64, metalness: 0.08, side: THREE.DoubleSide }),
    roofRidge: std({ color: 3230790, roughness: 0.48, metalness: 0.24 }),
    roofEdge: std({ color: 2506041, roughness: 0.55, metalness: 0.16 }),
    roof: std({ color: 3164228, roughness: 0.55, metalness: 0.18 }),
    stone: std({ map: cloneRepeatTex(stoneTex, 1.35, 1.05), color: 16773332, roughness: 0.93 }),
    stoneDark: std({ map: cloneRepeatTex(stoneTex, 1.2, 1.1), color: 10259838, roughness: 0.94 }),
    stoneLight: std({ map: cloneRepeatTex(stoneTex, 1.15, 0.62), color: 16772822, roughness: 0.9 }),
    stoneStep: std({ map: cloneRepeatTex(stoneTex, 0.8, 0.45), color: 14271397, roughness: 0.92 }),
    stoneStair: std({ map: cloneRepeatTex(stoneTex, 0.85, 0.6), color: 15192498, roughness: 0.9 }),
    terraceStoneWall: std({ map: cloneRepeatTex(earthSoilTex, 0.24, 1.35), color: 0xdecbb3, roughness: 0.98, metalness: 0 }),
    bridgeStone: std({ map: cloneRepeatTex(stoneTex, 0.56, 0.66), color: 15325117, roughness: 0.93 }),
    stoneTop: std({ map: cloneRepeatTex(stoneTex, 0.23, 0.23), color: 16048066, roughness: 0.9 }),
    waterRim: std({ map: cloneRepeatTex(waterRimTex, 2.5, 1.2), color: 16777215, roughness: 0.24, metalness: 0.16, transparent: true, opacity: 0.96 }),
    waterRimFascia: std({ map: cloneRepeatTex(waterRimTex, 2, 0.75), color: 16777215, roughness: 0.22, metalness: 0.18, side: THREE.DoubleSide }),
    waterDeep: std({ color: 1075554, roughness: 0.15, metalness: 0.25 }),
    paperWindow: std({ map: cloneRepeatTex(paperWinTex, 1.4, 1.4), emissiveMap: cloneRepeatTex(paperWinTex, 1.4, 1.4), emissive: new THREE.Color(16757082), emissiveIntensity: 0.92, color: 16771258, roughness: 0.74, metalness: 0, side: THREE.DoubleSide }),
    darkGlass: std({ color: 2112574, roughness: 0.22, metalness: 0.3 }),
    lanternPaper: std({ color: 16768926, emissive: new THREE.Color(16755280), emissiveIntensity: 2.25, roughness: 0.65 }),
    tassel: std({ color: 10433581, roughness: 0.8 }),
    paper: std({ color: 16768944, roughness: 0.8 }),
    leaf: std({ color: 6258232, roughness: 0.8 }),
    leafGold: std({ color: 11050064, roughness: 0.8 }),
    leafMuted: std({ color: 6718053, roughness: 0.86 }),
    moss: std({ color: 6452792, roughness: 0.93 }),
    vine: std({ color: 5466935, roughness: 0.92 }),
    vineLeaf: std({ color: 6258494, roughness: 0.9 }),
    reed: std({ color: 5732674, roughness: 0.85 }),
    reedGold: std({ color: 10656600, roughness: 0.86 }),
    reedsHead: std({ color: 5850674, roughness: 0.95 }),
    bloom: std({ color: 15839913, roughness: 0.66 }),
    terracotta: std({ color: 10773060, roughness: 0.78 }),
    bark: std({ map: cloneRepeatTex(makeWoodTex(5847595, 41, 0.33), 1, 2.6), color: 10914942, roughness: 0.95 }),
    barkDark: std({ map: cloneRepeatTex(makeWoodTex(4140324, 44, 0.26), 1, 2.2), color: 9336683, roughness: 0.95 }),
    bamboo: std({ color: 9345112, roughness: 0.62, metalness: 0.02 }),
    bambooNode: std({ color: 12761209, roughness: 0.64 }),
    boatHull: std({ map: cloneRepeatTex(woodLightTex, 1.8, 0.7), color: 13216397, roughness: 0.7, side: THREE.DoubleSide }),
    straw: std({ map: cloneRepeatTex(strawTex, 1.5, 1), color: 16769979, roughness: 0.88, side: THREE.DoubleSide }),
    blanket: std({ color: 8295257, roughness: 0.9 }),
    rope: std({ color: 12099191, roughness: 0.95 }),
    hay: std({ color: 12100198, roughness: 0.92 }),
    saddleCloth: std({ color: 1992031, roughness: 0.83, side: THREE.DoubleSide }),
    saddleClothDark: std({ color: 1261117, roughness: 0.8 }),
    horseCoat: std({ color: 9391660, roughness: 0.68, metalness: 0.02 }),
    horseMane: std({ color: 15851449, roughness: 0.88 }),
    horseMuzzle: std({ color: 14399892, roughness: 0.82 }),
    horseMuzzleDark: std({ color: 3942175, roughness: 0.8 }),
    horseEarInner: std({ color: 14260355, roughness: 0.8 }),
    eye: std({ color: 1970700, roughness: 0.18, metalness: 0.1 }),
    eyeGlint: basic({ color: 16774354 }),
    hoof: std({ color: 3417889, roughness: 0.6 }),
    leather: std({ color: 5255714, roughness: 0.62 }),
    petalPink: std({ color: 14512517, roughness: 0.6, side: THREE.DoubleSide, emissive: 5182749, emissiveIntensity: 0.12 }),
    petalLight: std({ color: 15768488, roughness: 0.58, side: THREE.DoubleSide, emissive: 5906473, emissiveIntensity: 0.14 }),
    petalPale: std({ color: 16765138, roughness: 0.56, side: THREE.DoubleSide, emissive: 6698298, emissiveIntensity: 0.1 }),
    stamen: std({ color: 15844183, roughness: 0.62, emissive: 7162646, emissiveIntensity: 0.2 }),
    padMat: std({ color: 5209160, roughness: 0.6 }),
    padMats: ['#4d7946', '#5f894a', '#6e9552', '#456e41', '#7c9054'].map((c) => std({ color: new THREE.Color(c), roughness: 0.6, metalness: 0 })),
    mossCap: std({ color: 6452792, roughness: 0.93 }),
    rock: std({ color: 9008489, roughness: 0.94 }),
    rockDark: std({ color: 6180934, roughness: 0.95 }),
    rockWarm: std({ color: 10586227, roughness: 0.93 }),
    grassTop: std({ color: 6786637, roughness: 0.94 }),
    grassBlade: std({ color: 6986840, roughness: 0.9 }),
    grassBladeGold: std({ color: 12037481, roughness: 0.9 }),
    blossomSolid: std({ color: 15972280, roughness: 0.65 }),
    blossomSolidDark: std({ color: 14388630, roughness: 0.66 }),
    silentPrincess: std({ color: 16315626, roughness: 0.55, emissive: 9614781, emissiveIntensity: 0.23 }),
    tealGlow: std({ color: 7264719, roughness: 0.3, emissive: 3720889, emissiveIntensity: 1.3 }),
    emissiveTeal: basic({ color: 7798768, toneMapped: false }),
    horsePlaque: std({ color: 1921357, roughness: 0.48, metalness: 0.24 }),
    shrineGlow: basic({ map: shrineTex, toneMapped: false }),
    plaque: basic({ map: plaqueTex, toneMapped: false }),
    banner: std({ map: bannerTex, roughness: 0.72, metalness: 0.03, side: THREE.DoubleSide, color: 16777215 }),
    meadowTop: null as any,
    dirtPath: null as any,
  };

  M.plasterDouble = M.plaster.clone();
  M.plasterDouble.side = THREE.DoubleSide;

  // Tent & stable woven cloth materials
  const weaveTex = makeClothWeaveTex(7);
  const cloth = (hex: number, rx = 1.5, ry = 1.5) =>
    std({ map: cloneRepeatTex(weaveTex, rx, ry), color: new THREE.Color(hex), roughness: 0.93, metalness: 0, side: THREE.DoubleSide });

  M.clothCream = cloth(15917504, 1.65, 1.5);
  M.clothCreamBright = cloth(16773333, 1.5, 1.5);
  M.clothCreamWarm = cloth(14863783, 1.5, 1.5);
  M.clothTan = cloth(14072204, 1.5, 1.5);
  M.clothTeal = cloth(5013624, 1.6, 1.5);
  M.clothDeepTeal = cloth(2644826, 1.6, 1.5);
  M.clothRed = cloth(12212813, 1.5, 1.5);
  M.clothPink = cloth(13209245, 1.5, 1.5);
  M.clothGold = cloth(14198109, 1.5, 1.5);
  M.clothRose = cloth(10907025, 1.5, 1.5);
  M.clothMauve = cloth(7755652, 1.5, 1.5);
  M.clothOchre = cloth(12158297, 1.5, 1.5);
  M.clothStripeRed = cloth(10636349, 1.25, 1.6);
  M.clothStripeTeal = cloth(3042918, 1.25, 1.6);
  M.clothInteriorDark = std({ color: 2758421, roughness: 0.95, side: THREE.DoubleSide });
  M.clothInteriorWine = std({ map: cloneRepeatTex(weaveTex, 1.5, 1.5), color: 8207426, roughness: 0.94, side: THREE.DoubleSide, emissive: 1968137, emissiveIntensity: 0.3 });
  M.valanceCloth = std({ map: makeValanceTex(), roughness: 0.93, side: THREE.DoubleSide, color: 16777215 });
  M.awningCloth = std({ map: makeAwningTex(), roughness: 0.94, side: THREE.DoubleSide, color: 16777215 });
  M.canvasCover = cloth(14337955, 2, 1.5);
  M.rosetteCloth = std({ map: makeRosetteTex(), roughness: 0.86, side: THREE.DoubleSide });
  M.hornWood = std({ color: 8942674, roughness: 0.74, metalness: 0.03, map: cloneRepeatTex(weaveTex, 1.2, 2.6) });
  M.hornLight = std({ color: 11706230, roughness: 0.74, metalness: 0.02 });
  M.hornDark = std({ color: 7824452, roughness: 0.76 });
  M.stableSign = basic({ map: makeStableSignTex(), toneMapped: false });
  M.noticeBoard = basic({ map: makeNoticeBoardTex(), toneMapped: false });
  M.stableGreenWood = std({ color: 6389871, roughness: 0.72, metalness: 0.03 });
  M.stablePaleWood = std({ color: 13480573, roughness: 0.74, metalness: 0.02 });
  M.daisJoint = std({ color: 5983293, roughness: 0.92 });
  M.daisStone = std({ map: cloneRepeatTex(M.stoneTop.map, 2.4, 2.4), color: 11641743, roughness: 0.91 });
  M.hSculptTan = std({ map: cloneRepeatTex(weaveTex, 1.8, 1.6), color: 12950626, roughness: 0.82 });
  M.hSculptGold = std({ map: cloneRepeatTex(weaveTex, 1.8, 1.6), color: 14199648, roughness: 0.8 });
  M.hSculptCream = std({ map: cloneRepeatTex(weaveTex, 1.6, 1.6), color: 15653034, roughness: 0.8 });
  M.hSculptWhite = std({ color: 16773583, roughness: 0.7 });
  M.hSculptTeal = std({ map: cloneRepeatTex(weaveTex, 1.5, 1.5), color: 4815469, roughness: 0.82 });
  M.hSculptRed = std({ map: cloneRepeatTex(weaveTex, 1.5, 1.5), color: 12542030, roughness: 0.82 });
  M.hSculptPink = std({ color: 14193030, roughness: 0.82 });
  M.hSculptOrange = std({ color: 13600075, roughness: 0.82 });
  M.hSculptDark = std({ color: 2826267, roughness: 0.72 });
  M.hSculptStraw = std({ color: 14864284, roughness: 0.92 });
  M.hSculptEye = basic({ color: 16774101, toneMapped: false });
  M.hSculptPupil = basic({ color: 1644310, toneMapped: false });
  M.ironDark = std({ color: 2435114, roughness: 0.48, metalness: 0.62 });
  M.brothMat = std({ color: 6308135, roughness: 0.25, metalness: 0.15 });
  M.paperNote = std({ color: 15127722, roughness: 0.95, side: THREE.DoubleSide });
  M.ink = std({ color: 2300696, roughness: 0.8 });
  M.flowerWhite = std({ color: 16314584, roughness: 0.7, emissive: 3815970, emissiveIntensity: 0.13 });
  M.flowerBlue = std({ color: 9746136, roughness: 0.7 });
  M.flowerYellow = std({ color: 15846759, roughness: 0.7, emissive: 4863250, emissiveIntensity: 0.12 });
  M.flowerPink = std({ color: 15181220, roughness: 0.7 });
  M.wildFlowerStem = std({ color: 6191684, roughness: 0.9 });

  const meadowMap = makeMeadowTex();
  meadowMap.wrapS = meadowMap.wrapT = THREE.RepeatWrapping;
  meadowMap.repeat.set(0.11, 0.11);
  M.meadowTop = std({ map: meadowMap, color: 16777215, roughness: 0.98, metalness: 0 });

  const dirtMap = makeDirtPathTex();
  dirtMap.wrapS = dirtMap.wrapT = THREE.RepeatWrapping;
  M.dirtPath = std({ map: dirtMap, color: 16777215, roughness: 0.97, metalness: 0 });

  // Add subtle bump mapping to wood/plaster/stone/bark/roof/meadow
  for (const [key, mat] of Object.entries(M)) {
    if (mat?.isMeshStandardMaterial && mat.map && /(wood|plaster|stone|bark|roofMat|meadowTop|earth)/i.test(key)) {
      mat.bumpMap = mat.map;
      mat.bumpScale = /(earth)/i.test(key) ? 0.055 : /(plaster|stone)/i.test(key) ? 0.042 : 0.022;
      mat.needsUpdate = true;
    }
  }

  return M;
}
