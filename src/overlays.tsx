import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {STORY} from './generated/story';

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// Kedipan lampu neon rusak — deterministik per frame
const flick = (f: number, seed: number): number => {
  const n = Math.sin(f * 12.9898 + seed * 78.233) * 43758.5453;
  const rnd = n - Math.floor(n);
  const base = 0.8 + 0.2 * Math.sin(f * 0.27 + seed * 2.1);
  return rnd < 0.05 ? base * 0.3 : base;
};

export const Title: React.FC = () => {
  const frame = useCurrentFrame();
  const s0 = STORY.segments[0];
  const env = interpolate(
    frame,
    [s0.from + 24, s0.from + 74, s0.from + s0.dur - 58, s0.from + s0.dur],
    [0, 1, 1, 0],
    clamp
  );
  if (env <= 0) {
    return null;
  }
  return (
    <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
      <div
        style={{
          opacity: env * flick(frame, 1),
          fontFamily: "'Creepster', cursive",
          fontSize: Math.min(168, 1100 / Math.max(6, STORY.title.length) * 1.6),
          color: '#ddd9ce',
          letterSpacing: '0.14em',
          lineHeight: 1,
          textShadow: '0 0 34px rgba(130,10,10,0.55), 0 0 8px rgba(0,0,0,0.9)',
        }}
      >
        {STORY.title}
      </div>
      <div
        style={{
          opacity: env * flick(frame, 3) * 0.85,
          fontFamily: "'Special Elite', monospace",
          fontSize: 23,
          color: '#98a2b4',
          letterSpacing: '0.55em',
          marginTop: 26,
        }}
      >
        {STORY.subtitle}
      </div>
    </AbsoluteFill>
  );
};

export const Caption: React.FC<{from: number; to: number; text: string}> = ({from, to, text}) => {
  const frame = useCurrentFrame();
  const env = interpolate(frame, [from + 24, from + 60, to - 34, to - 6], [0, 1, 1, 0], clamp);
  if (env <= 0) {
    return null;
  }
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 84}}>
      <div
        style={{
          opacity: env,
          fontFamily: "'Special Elite', monospace",
          fontSize: 30,
          color: '#d3d8e2',
          letterSpacing: '0.16em',
          textAlign: 'center',
          textShadow: '0 2px 14px rgba(0,0,0,0.95)',
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};

export const Watermark: React.FC = () => {
  const frame = useCurrentFrame();
  const env = interpolate(
    frame,
    [60, 110, STORY.scare - 44, STORY.scare - 10],
    [0, 0.5, 0.5, 0],
    clamp
  );
  if (env <= 0) {
    return null;
  }
  return (
    <div
      style={{
        position: 'absolute',
        top: 26,
        left: 34,
        opacity: env,
        fontFamily: "'Special Elite', monospace",
        fontSize: 15,
        letterSpacing: '0.42em',
        color: '#aab2c2',
      }}
    >
      {STORY.watermark}
    </div>
  );
};

const GRAIN_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="240" height="240" filter="url(#n)" opacity="0.55"/></svg>`
  );

export const Grain: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        backgroundImage: `url("${GRAIN_SVG}")`,
        backgroundRepeat: 'repeat',
        backgroundPosition: `${(frame * 37) % 240}px ${(frame * 53) % 240}px`,
        opacity: 0.09,
        mixBlendMode: 'overlay',
        pointerEvents: 'none',
      }}
    />
  );
};

export const Vignette: React.FC = () => (
  <AbsoluteFill
    style={{
      background:
        'radial-gradient(ellipse at center, rgba(0,0,0,0) 42%, rgba(0,0,0,0.62) 100%)',
      pointerEvents: 'none',
    }}
  />
);

export const Flash: React.FC = () => {
  const frame = useCurrentFrame();
  const scare = STORY.scare;
  if (frame < scare || frame > scare + 10) {
    return null;
  }
  const o = interpolate(frame, [scare, scare + 2, scare + 5, scare + 10], [1, 0.85, 0.4, 0], clamp);
  const red = frame >= scare + 3;
  return <AbsoluteFill style={{backgroundColor: red ? '#a00a0a' : '#f5f2ea', opacity: o}} />;
};

export const Black: React.FC = () => {
  const frame = useCurrentFrame();
  if (frame < STORY.scare + 8) {
    return null;
  }
  return <AbsoluteFill style={{backgroundColor: '#000000'}} />;
};

export const EndingCard: React.FC = () => {
  const frame = useCurrentFrame();
  const start = STORY.scare + 24;
  if (frame < start) {
    return null;
  }
  const env = interpolate(
    frame,
    [start, start + 30, STORY.total - 40, STORY.total - 8],
    [0, 1, 1, 0],
    clamp
  );
  return (
    <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
      <div
        style={{
          opacity: env * flick(frame, 5),
          fontFamily: "'Creepster', cursive",
          fontSize: Math.min(74, 1000 / Math.max(10, STORY.endingText.length) * 1.7),
          color: '#d8d4c9',
          letterSpacing: '0.1em',
          textAlign: 'center',
          textShadow: '0 0 26px rgba(140,0,0,0.6)',
        }}
      >
        {STORY.endingText}
      </div>
      <div
        style={{
          opacity: env * 0.7,
          fontFamily: "'Special Elite', monospace",
          fontSize: 20,
          letterSpacing: '0.6em',
          color: '#8b93a5',
          marginTop: 24,
        }}
      >
        — {STORY.title.split('').join(' ')} —
      </div>
    </AbsoluteFill>
  );
};
