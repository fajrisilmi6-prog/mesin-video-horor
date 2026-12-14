import React, {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {STORY} from '../generated/story';

/* ============== seed & util deterministic ============== */

declare const process: {env: Record<string, string | undefined>};
const seedEnv = Number(process.env.REMOTION_SEED ?? NaN);
const SEED = Number.isFinite(seedEnv) && seedEnv > 0 ? seedEnv : 20261214;

const lcg = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

const easeInOut = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const seg = (frame: number, fs: number[], vs: number[]): number => {
  if (frame <= fs[0]) {
    return vs[0];
  }
  const last = fs.length - 1;
  if (frame >= fs[last]) {
    return vs[last];
  }
  for (let i = 0; i < last; i++) {
    if (frame <= fs[i + 1]) {
      const span = fs[i + 1] - fs[i];
      const t = span <= 0 ? 1 : easeInOut((frame - fs[i]) / span);
      return vs[i] + (vs[i + 1] - vs[i]) * t;
    }
  }
  return vs[last];
};

/* ============== sistem shot (kamera + entitas) ============== */

type Shot = 'wide' | 'approach' | 'track' | 'closeup' | 'reveal' | 'chase';
const SHOTS = STORY.shots as unknown as readonly Shot[];

type CamShot = {
  p0: [number, number, number];
  p1: [number, number, number];
  l0: [number, number, number];
  l1: [number, number, number];
};
type EntShot = {x0: number; x1: number; z0: number; z1: number; amp: number; hover: number};

const CAM_SHOTS: Record<Shot, CamShot> = {
  wide: {p0: [0, 3.6, 18], p1: [0, 2.8, 13.5], l0: [0, 2.6, -14], l1: [0, 1.8, -14]},
  approach: {p0: [2.7, 1.8, 4.2], p1: [2.1, 1.6, 3.6], l0: [-0.5, 1.3, 0], l1: [-0.5, 1.25, 0]},
  track: {p0: [0, 1.3, 7.5], p1: [0, 1.5, 6.5], l0: [0, 1.3, -3], l1: [1.2, 1.3, -3]},
  closeup: {p0: [0.3, 1.55, 1.6], p1: [0.15, 1.5, 1.3], l0: [0, 1.42, 0], l1: [0, 1.4, 0]},
  reveal: {p0: [0, 3.8, 11], p1: [0.8, 3.2, 10], l0: [0, 1.6, -10], l1: [-1, 1.6, -12]},
  chase: {p0: [0, 1.7, 5.2], p1: [0, 1.6, 4.6], l0: [0, 1.5, -2], l1: [0, 1.5, 0]},
};

const ENT_SHOTS: Record<Shot, EntShot> = {
  wide: {x0: -7, x1: 7, z0: -15, z1: -15, amp: 0.55, hover: 0},
  approach: {x0: -0.5, x1: -0.5, z0: -0.4, z1: -0.4, amp: 0.14, hover: 1},
  track: {x0: -5.5, x1: 5.5, z0: -2.5, z1: -2.5, amp: 0.6, hover: 0},
  closeup: {x0: 0, x1: 0, z0: 0, z1: 0, amp: 0.05, hover: 1},
  reveal: {x0: -2.6, x1: -2.6, z0: -5.5, z1: -5.5, amp: 0.38, hover: 0},
  chase: {x0: 0, x1: 0, z0: -9, z1: 1.1, amp: 0.55, hover: 0},
};

const CHASE_CAM_END: [number, number, number] = [0, 1.5, 3.0];
const CHASE_LOOK_END: [number, number, number] = [0, 1.45, 0];

// Close-up khusus entitas menjulang (lanky): frame wajah tetap masuk
const LANKY_CLOSEUP: CamShot = {
  p0: [0.3, 2.0, 2.4],
  p1: [0.15, 1.95, 2.0],
  l0: [0, 1.95, 0],
  l1: [0, 1.9, 0],
};

const camFor = (shot: Shot): CamShot =>
  shot === 'closeup' && STORY.theme.entity === 'lanky' ? LANKY_CLOSEUP : CAM_SHOTS[shot];

type CamKey = {f: number; p: [number, number, number]; l: [number, number, number]};
type EntKey = {f: number; x: number; z: number; amp: number; hover: number};

const buildKeys = (): {camKeys: CamKey[]; entKeys: EntKey[]} => {
  const camKeys: CamKey[] = [];
  const entKeys: EntKey[] = [];
  const push = (f: number, shot: Shot, which: 'start' | 'end') => {
    const c = camFor(shot);
    const e = ENT_SHOTS[shot];
    camKeys.push({f, p: which === 'start' ? c.p0 : c.p1, l: which === 'start' ? c.l0 : c.l1});
    entKeys.push({
      f,
      x: which === 'start' ? e.x0 : e.x1,
      z: which === 'start' ? e.z0 : e.z1,
      amp: e.amp,
      hover: e.hover,
    });
  };

  STORY.segments.forEach((s, i) => {
    const shot = SHOTS[Math.min(i, SHOTS.length - 1)];
    const isLast = i === STORY.segments.length - 1;
    if (i === 0) {
      push(0, shot, 'start');
    }
    push(s.from, shot, 'start');
    if (!(isLast && shot === 'chase')) {
      push(s.from + s.dur, shot, 'end');
    }
  });

  const lastShot = SHOTS[Math.min(SHOTS.length - 1, STORY.segments.length - 1)];
  if (lastShot === 'chase') {
    camKeys.push({f: STORY.scare - 14, p: CAM_SHOTS.chase.p1, l: CAM_SHOTS.chase.l1});
    camKeys.push({f: STORY.scare, p: CHASE_CAM_END, l: CHASE_LOOK_END});
    entKeys.push({f: STORY.scare - 14, x: 0, z: 1.1, amp: 0.45, hover: 0});
    entKeys.push({f: STORY.scare, x: 0, z: 1.8, amp: 0.3, hover: 0});
  }
  return {camKeys, entKeys};
};

const {camKeys, entKeys} = buildKeys();
const CF = camKeys.map((k) => k.f);
const CPX = camKeys.map((k) => k.p[0]);
const CPY = camKeys.map((k) => k.p[1]);
const CPZ = camKeys.map((k) => k.p[2]);
const CTX = camKeys.map((k) => k.l[0]);
const CTY = camKeys.map((k) => k.l[1]);
const CTZ = camKeys.map((k) => k.l[2]);

const EF = entKeys.map((k) => k.f);
const EX = entKeys.map((k) => k.x);
const EZ = entKeys.map((k) => k.z);
const EAMP = entKeys.map((k) => k.amp);
const EHOVER = entKeys.map((k) => k.hover);

const ENTITY_BASE_Y: Record<string, number> = {shroud: 0.81, specter: 1.0, brute: 1.15, lanky: 0.97};

/* ============== data lingkungan ============== */

type Grave = {
  x: number;
  z: number;
  ry: number;
  tiltX: number;
  tiltZ: number;
  kind: number;
  s: number;
};

const buildGraves = (seed: number): Grave[] => {
  const r = lcg(seed);
  const out: Grave[] = [];
  for (let i = 0; i < 70; i++) {
    let x = (r() * 2 - 1) * 36;
    const z = 7 - r() * 58;
    const ry = (r() - 0.5) * 0.8;
    const tiltX = (r() - 0.5) * 0.12;
    const tiltZ = (r() - 0.5) * 0.16;
    const k = r();
    const s = 0.8 + r() * 0.55;
    if (Math.abs(x) < 4 && z > -10) {
      x += (x >= 0 ? 1 : -1) * 5.5;
    }
    if (z > -5 && z < -0.5 && Math.abs(x) < 7.5) {
      x += (x >= 0 ? 1 : -1) * 8;
    }
    if (Math.hypot(x + 0.5, z - 1.1) < 3) {
      x += (x >= -0.5 ? 1 : -1) * 6;
    }
    if (Math.hypot(x + 2.6, z + 5.5) < 3) {
      x -= 6;
    }
    if (Math.hypot(x - 6.5, z + 17) < 5) {
      x += 9;
    }
    out.push({x, z, ry, tiltX, tiltZ, kind: k < 0.5 ? 0 : k < 0.8 ? 1 : 2, s});
  }
  return out;
};

const GRAVES = buildGraves(SEED);

const REVEAL_IDX = SHOTS.indexOf('reveal');

/* ============== komponen 3D ============== */

const Ground: React.FC = () => (
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -15]}>
    <planeGeometry args={[260, 260]} />
    <meshStandardMaterial color={STORY.theme.ground} roughness={1} metalness={0} />
  </mesh>
);

const Moon: React.FC = () => (
  <group position={[-26, 20, -75]}>
    <mesh>
      <sphereGeometry args={[3.4, 24, 24]} />
      <meshBasicMaterial color={STORY.theme.moon} fog={false} />
    </mesh>
    {[
      [4.7, 0.1],
      [6.2, 0.07],
      [8.1, 0.05],
      [10.6, 0.035],
      [13.8, 0.02],
    ].map(([r, o]) => (
      <mesh key={r}>
        <sphereGeometry args={[r, 24, 24]} />
        <meshBasicMaterial color="#aebfdf" transparent opacity={o} depthWrite={false} fog={false} />
      </mesh>
    ))}
  </group>
);

const Grave: React.FC<{g: Grave}> = ({g}) => (
  <group position={[g.x, 0, g.z]} rotation={[g.tiltX, g.ry, g.tiltZ]}>
    <mesh position={[0, 0.08, 0]}>
      <boxGeometry args={[1.0 * g.s, 0.16, 2.1 * g.s]} />
      <meshStandardMaterial color="#17140f" roughness={1} />
    </mesh>
    {g.kind === 0 ? (
      <mesh position={[0, 0.62 * g.s, -0.85]}>
        <boxGeometry args={[0.55 * g.s, 1.15 * g.s, 0.14]} />
        <meshStandardMaterial color="#2b2b31" roughness={0.95} />
      </mesh>
    ) : g.kind === 1 ? (
      <mesh position={[0, 0.3 * g.s, -0.8]}>
        <boxGeometry args={[0.42 * g.s, 0.55 * g.s, 0.12]} />
        <meshStandardMaterial color="#28282e" roughness={0.95} />
      </mesh>
    ) : (
      <>
        <mesh position={[0, 0.5 * g.s, -0.85]}>
          <boxGeometry args={[0.5 * g.s, 0.9 * g.s, 0.13]} />
          <meshStandardMaterial color="#2b2b31" roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.24 * g.s, 0.8]}>
          <boxGeometry args={[0.4 * g.s, 0.42 * g.s, 0.12]} />
          <meshStandardMaterial color="#26262c" roughness={0.95} />
        </mesh>
      </>
    )}
  </group>
);

const Graves: React.FC = () => (
  <>
    {GRAVES.map((g, i) => (
      <Grave key={i} g={g} />
    ))}
  </>
);

const Tree: React.FC<{x: number; z: number; ry: number; s: number}> = ({x, z, ry, s}) => (
  <group position={[x, 0, z]} rotation={[0, ry, 0]} scale={s}>
    <mesh position={[0, 2.2, 0]}>
      <cylinderGeometry args={[0.12, 0.3, 4.4, 6]} />
      <meshStandardMaterial color="#14100c" roughness={1} />
    </mesh>
    <mesh position={[0.55, 3.6, 0]} rotation={[0, 0, -0.95]}>
      <cylinderGeometry args={[0.05, 0.1, 1.9, 5]} />
      <meshStandardMaterial color="#14100c" roughness={1} />
    </mesh>
    <mesh position={[-0.5, 4.0, 0.1]} rotation={[0, 0, 0.85]}>
      <cylinderGeometry args={[0.04, 0.09, 1.6, 5]} />
      <meshStandardMaterial color="#14100c" roughness={1} />
    </mesh>
    <mesh position={[0.2, 4.7, -0.1]} rotation={[0, 0, -0.3]}>
      <cylinderGeometry args={[0.03, 0.07, 1.3, 5]} />
      <meshStandardMaterial color="#14100c" roughness={1} />
    </mesh>
  </group>
);

const Trees: React.FC = () => (
  <>
    <Tree x={-11} z={-22} ry={0.4} s={1.2} />
    <Tree x={13} z={-30} ry={-0.6} s={1.4} />
    <Tree x={9} z={-13} ry={1.1} s={1.0} />
    <Tree x={-8} z={-6} ry={-0.3} s={0.9} />
  </>
);

const FreshGrave: React.FC = () => (
  <group position={[-0.5, 0, 1.1]}>
    <mesh position={[0, 0.15, 0]}>
      <boxGeometry args={[1.1, 0.3, 2.4]} />
      <meshStandardMaterial color="#1c1712" roughness={1} />
    </mesh>
    <mesh position={[0, 0.34, 0.2]} rotation={[0, 0.06, 0.03]}>
      <boxGeometry args={[0.5, 0.07, 1.0]} />
      <meshStandardMaterial color="#cfcabb" roughness={1} />
    </mesh>
    <mesh position={[0, 0.62, -0.95]} rotation={[0.04, 0, 0.05]}>
      <boxGeometry args={[0.5, 1.1, 0.13]} />
      <meshStandardMaterial color="#2e2e34" roughness={0.95} />
    </mesh>
  </group>
);

/* ============== wujud entitas ============== */

const ShroudBody: React.FC = () => {
  const cloth = STORY.theme.entityColor;
  const face = STORY.theme.faceColor;
  const eye = STORY.theme.eyeColor;
  return (
    <group>
      <mesh>
        <capsuleGeometry args={[0.31, 1.0, 6, 14]} />
        <meshStandardMaterial color={cloth} roughness={1} metalness={0} emissive="#0a0a0e" />
      </mesh>
      <mesh position={[0, 0.86, 0]}>
        <sphereGeometry args={[0.13, 10, 10]} />
        <meshStandardMaterial color={cloth} roughness={1} />
      </mesh>
      <mesh position={[0, 1.0, 0]}>
        <coneGeometry args={[0.09, 0.24, 8]} />
        <meshStandardMaterial color={cloth} roughness={1} />
      </mesh>
      <mesh position={[0, -0.86, 0]}>
        <sphereGeometry args={[0.12, 10, 10]} />
        <meshStandardMaterial color={cloth} roughness={1} />
      </mesh>
      <mesh position={[0, -0.99, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.08, 0.22, 8]} />
        <meshStandardMaterial color={cloth} roughness={1} />
      </mesh>
      <mesh position={[0, 0.6, 0.05]}>
        <sphereGeometry args={[0.27, 20, 20]} />
        <meshStandardMaterial color={face} roughness={0.85} emissive="#32312c" />
      </mesh>
      <mesh position={[-0.085, 0.63, 0.322]}>
        <circleGeometry args={[0.05, 16]} />
        <meshBasicMaterial color={eye} />
      </mesh>
      <mesh position={[0.085, 0.63, 0.322]}>
        <circleGeometry args={[0.05, 16]} />
        <meshBasicMaterial color={eye} />
      </mesh>
      {[-0.45, 0.1].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.315, 0.014, 6, 28]} />
          <meshStandardMaterial color="#b9b4a6" roughness={1} />
        </mesh>
      ))}
    </group>
  );
};

const SpecterBody: React.FC = () => {
  const cloth = STORY.theme.entityColor;
  const face = STORY.theme.faceColor;
  const hair = STORY.theme.hairColor ?? '#0b0b0d';
  const eye = STORY.theme.eyeColor;
  return (
    <group>
      {/* gaun putih kerucut */}
      <mesh position={[0, -0.2, 0]}>
        <coneGeometry args={[0.48, 1.6, 18]} />
        <meshStandardMaterial
          color={cloth}
          roughness={1}
          transparent
          opacity={0.94}
          emissive="#0c0c10"
        />
      </mesh>
      {/* kepala */}
      <mesh position={[0, 0.75, 0]}>
        <sphereGeometry args={[0.2, 18, 18]} />
        <meshStandardMaterial color={face} roughness={0.85} emissive="#2c2b27" />
      </mesh>
      {/* rambut hitam panjang */}
      <mesh position={[0, 0.78, -0.06]}>
        <sphereGeometry args={[0.23, 18, 18]} />
        <meshStandardMaterial color={hair} roughness={1} />
      </mesh>
      <mesh position={[-0.17, 0.32, 0.05]}>
        <boxGeometry args={[0.13, 0.95, 0.08]} />
        <meshStandardMaterial color={hair} roughness={1} />
      </mesh>
      <mesh position={[0.17, 0.32, 0.05]}>
        <boxGeometry args={[0.13, 0.95, 0.08]} />
        <meshStandardMaterial color={hair} roughness={1} />
      </mesh>
      <mesh position={[0, 0.45, -0.14]}>
        <boxGeometry args={[0.3, 0.8, 0.1]} />
        <meshStandardMaterial color={hair} roughness={1} />
      </mesh>
      {/* mata */}
      <mesh position={[-0.07, 0.78, 0.205]}>
        <circleGeometry args={[0.035, 14]} />
        <meshBasicMaterial color={eye} />
      </mesh>
      <mesh position={[0.07, 0.78, 0.205]}>
        <circleGeometry args={[0.035, 14]} />
        <meshBasicMaterial color={eye} />
      </mesh>
    </group>
  );
};

const BruteBody: React.FC = () => {
  const cloth = STORY.theme.entityColor;
  const eye = STORY.theme.eyeColor;
  return (
    <group scale={1.15}>
      <mesh>
        <capsuleGeometry args={[0.42, 1.1, 6, 14]} />
        <meshStandardMaterial color={cloth} roughness={1} emissive="#070605" />
      </mesh>
      <mesh position={[0, 0.95, 0]}>
        <sphereGeometry args={[0.3, 18, 18]} />
        <meshStandardMaterial color={cloth} roughness={1} />
      </mesh>
      {/* tanduk */}
      <mesh position={[-0.16, 1.28, 0]} rotation={[0, 0, 0.35]}>
        <coneGeometry args={[0.07, 0.28, 8]} />
        <meshStandardMaterial color="#0d0a07" roughness={1} />
      </mesh>
      <mesh position={[0.16, 1.28, 0]} rotation={[0, 0, -0.35]}>
        <coneGeometry args={[0.07, 0.28, 8]} />
        <meshStandardMaterial color="#0d0a07" roughness={1} />
      </mesh>
      {/* mata bara */}
      <mesh position={[-0.11, 1.0, 0.278]}>
        <sphereGeometry args={[0.055, 12, 12]} />
        <meshBasicMaterial color={eye} />
      </mesh>
      <mesh position={[0.11, 1.0, 0.278]}>
        <sphereGeometry args={[0.055, 12, 12]} />
        <meshBasicMaterial color={eye} />
      </mesh>
      <pointLight color={eye} intensity={10} distance={6} decay={2} position={[0, 1.0, 0.6]} />
    </group>
  );
};

const LankyBody: React.FC = () => {
  const cloth = STORY.theme.entityColor;
  const face = STORY.theme.faceColor;
  const eye = STORY.theme.eyeColor;
  const hair = STORY.theme.hairColor ?? '#17130f';
  return (
    <group>
      {/* badan kurus menjulang */}
      <mesh>
        <capsuleGeometry args={[0.17, 1.6, 6, 12]} />
        <meshStandardMaterial color={cloth} roughness={1} emissive="#0a0a0e" />
      </mesh>
      {/* lengan panjang menggantung */}
      <mesh position={[-0.24, -0.15, 0]} rotation={[0, 0, 0.1]}>
        <capsuleGeometry args={[0.05, 1.2, 4, 8]} />
        <meshStandardMaterial color={cloth} roughness={1} />
      </mesh>
      <mesh position={[0.24, -0.15, 0]} rotation={[0, 0, -0.1]}>
        <capsuleGeometry args={[0.05, 1.2, 4, 8]} />
        <meshStandardMaterial color={cloth} roughness={1} />
      </mesh>
      {/* kepala kecil pucat */}
      <mesh position={[0, 1.12, 0.02]}>
        <sphereGeometry args={[0.17, 16, 16]} />
        <meshStandardMaterial color={face} roughness={0.85} emissive="#2c2b27" />
      </mesh>
      {/* rambut tipis */}
      <mesh position={[0, 1.2, -0.02]} scale={[1, 0.55, 1]}>
        <sphereGeometry args={[0.16, 14, 14]} />
        <meshStandardMaterial color={hair} roughness={1} />
      </mesh>
      {/* mata */}
      <mesh position={[-0.06, 1.15, 0.2]}>
        <circleGeometry args={[0.033, 14]} />
        <meshBasicMaterial color={eye} />
      </mesh>
      <mesh position={[0.06, 1.15, 0.2]}>
        <circleGeometry args={[0.033, 14]} />
        <meshBasicMaterial color={eye} />
      </mesh>
    </group>
  );
};

const EntityBody: React.FC = () => {
  const entity = STORY.theme.entity;
  if (entity === 'specter') {
    return <SpecterBody />;
  }
  if (entity === 'brute') {
    return <BruteBody />;
  }
  if (entity === 'lanky') {
    return <LankyBody />;
  }
  return <ShroudBody />;
};

const Entity: React.FC = () => {
  const frame = useCurrentFrame();
  const entity = STORY.theme.entity;
  const x = seg(frame, EF, EX);
  const z = seg(frame, EF, EZ);
  const ampRaw = seg(frame, EF, EAMP);
  const hoverKey = seg(frame, EF, EHOVER);

  let hover = hoverKey;
  let amp = ampRaw;
  if (entity === 'specter') {
    hover = 1;
  } else if (entity === 'brute') {
    hover = 0;
    amp = ampRaw * 0.4;
  }

  const t = frame / 30;
  const hop = Math.abs(Math.sin(t * 2.7)) * amp * (1 - hover);
  const hov = Math.sin(t * 1.25) * amp * hover;
  const y = (ENTITY_BASE_Y[entity] ?? 0.81) + hop + hov;

  const camX = seg(frame, CF, CPX);
  const camZ = seg(frame, CF, CPZ);
  const rotY = Math.atan2(camX - x, camZ - z);
  const swayZ = Math.sin(t * 0.9) * 0.03 * (0.4 + hover);
  const swayX = Math.sin(t * 0.7) * 0.02;

  return (
    <group
      position={[x, y, z]}
      rotation={[swayX, rotY + Math.sin(t * 0.6) * 0.05 * hover, swayZ]}
    >
      <EntityBody />
    </group>
  );
};

const RedPocong: React.FC = () => {
  const frame = useCurrentFrame();
  const rv = REVEAL_IDX >= 0 ? STORY.segments[REVEAL_IDX] : null;
  const visible = Boolean(
    STORY.theme.redVariant && rv && frame >= rv.from - 27 && frame <= rv.from + rv.dur + 34
  );
  const t = frame / 30;
  const x = 6.5;
  const z = -17;
  const y = 0.95 + Math.sin(t * 1.1) * 0.2;
  const camX = seg(frame, CF, CPX);
  const camZ = seg(frame, CF, CPZ);
  const rotY = Math.atan2(camX - x, camZ - z);
  return (
    <group visible={visible} position={[x, y, z]} rotation={[0, rotY + Math.sin(t * 0.8) * 0.06, 0]}>
      <group>
        <mesh>
          <capsuleGeometry args={[0.31, 1.0, 6, 14]} />
          <meshStandardMaterial color="#7c150d" roughness={1} emissive="#0a0a0e" />
        </mesh>
        <mesh position={[0, 0.86, 0]}>
          <sphereGeometry args={[0.13, 10, 10]} />
          <meshStandardMaterial color="#7c150d" roughness={1} />
        </mesh>
        <mesh position={[0, 1.0, 0]}>
          <coneGeometry args={[0.09, 0.24, 8]} />
          <meshStandardMaterial color="#7c150d" roughness={1} />
        </mesh>
        <mesh position={[0, -0.86, 0]}>
          <sphereGeometry args={[0.12, 10, 10]} />
          <meshStandardMaterial color="#7c150d" roughness={1} />
        </mesh>
        <mesh position={[0, 0.6, 0.05]}>
          <sphereGeometry args={[0.27, 20, 20]} />
          <meshStandardMaterial color="#d9d4c8" roughness={0.85} emissive="#32312c" />
        </mesh>
        <mesh position={[-0.085, 0.63, 0.322]}>
          <circleGeometry args={[0.05, 16]} />
          <meshBasicMaterial color="#ff2a12" />
        </mesh>
        <mesh position={[0.085, 0.63, 0.322]}>
          <circleGeometry args={[0.05, 16]} />
          <meshBasicMaterial color="#ff2a12" />
        </mesh>
        <pointLight color="#ff2a12" intensity={30} distance={12} decay={2} position={[0, 1.3, 0.5]} />
      </group>
    </group>
  );
};

const Dust: React.FC = () => {
  const frame = useCurrentFrame();
  const [a1, a2] = useMemo(() => {
    const r = lcg(SEED + 777);
    const mk = (n: number) => {
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        arr[i * 3] = (r() - 0.5) * 70;
        arr[i * 3 + 1] = r() * 9;
        arr[i * 3 + 2] = 10 - r() * 60;
      }
      return arr;
    };
    return [mk(240), mk(160)];
  }, []);
  const args1 = useMemo<[Float32Array, number]>(() => [a1, 3], [a1]);
  const args2 = useMemo<[Float32Array, number]>(() => [a2, 3], [a2]);
  return (
    <>
      <points position={[0, Math.sin(frame * 0.012) * 0.6, 0]} rotation={[0, frame * 0.0004, 0]}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={args1} />
        </bufferGeometry>
        <pointsMaterial
          size={0.13}
          color="#93a9c4"
          transparent
          opacity={0.35}
          sizeAttenuation
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
      <points position={[0, 1.5 + Math.cos(frame * 0.01) * 0.5, -6]} rotation={[0, -frame * 0.0003, 0]}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={args2} />
        </bufferGeometry>
        <pointsMaterial
          size={0.09}
          color="#7d92ad"
          transparent
          opacity={0.25}
          sizeAttenuation
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </>
  );
};

const CameraRig: React.FC = () => {
  const frame = useCurrentFrame();
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;

  let shake = 0;
  STORY.segments.forEach((s, i) => {
    const shot = SHOTS[Math.min(i, SHOTS.length - 1)];
    if (shot === 'closeup') {
      shake += seg(
        frame,
        [s.from, s.from + 31, s.from + s.dur, s.from + s.dur + 15],
        [0, 0.014, 0.014, 0]
      );
    }
  });
  const lastShot = SHOTS[Math.min(SHOTS.length - 1, STORY.segments.length - 1)];
  const lastSeg = STORY.segments[STORY.segments.length - 1];
  if (lastShot === 'chase') {
    shake += seg(
      frame,
      [lastSeg.from, lastSeg.from + 287, STORY.scare],
      [0, 0.02, 0.11]
    );
  }

  const px = seg(frame, CF, CPX) + Math.sin(frame * 1.9) * shake + Math.sin(frame * 4.3) * shake * 0.4;
  const py = seg(frame, CF, CPY) + Math.cos(frame * 2.3) * shake * 0.7;
  const pz = seg(frame, CF, CPZ);
  camera.position.set(px, py, pz);
  camera.lookAt(seg(frame, CF, CTX), seg(frame, CF, CTY), seg(frame, CF, CTZ));
  camera.fov = 55;
  camera.near = 0.1;
  camera.far = 250;
  camera.updateProjectionMatrix();
  return null;
};

/* ============== canvas utama ============== */

export const GraveyardScene: React.FC = () => {
  const {width, height} = useVideoConfig();
  return (
    <AbsoluteFill>
      <ThreeCanvas width={width} height={height} gl={{antialias: false}}>
        <color attach="background" args={[STORY.theme.fog]} />
        <fog attach="fog" args={[STORY.theme.fog, 10, 62]} />
        <ambientLight intensity={0.55} color={STORY.theme.ambient} />
        <directionalLight position={[-18, 24, -40]} intensity={0.9} color="#9fb6dd" />
        <pointLight position={[1.6, 2.4, 4.5]} intensity={42} distance={18} decay={2} color="#7a869e" />
        <Ground />
        <Moon />
        <Graves />
        <Trees />
        <FreshGrave />
        <Entity />
        <RedPocong />
        <Dust />
        <CameraRig />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
