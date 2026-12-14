import React from 'react';
import {AbsoluteFill, Audio, Sequence, interpolate, staticFile} from 'remotion';
import {GraveyardScene} from './three/Scene';
import {STORY} from './generated/story';
import {Black, Caption, EndingCard, Flash, Grain, Title, Vignette, Watermark} from './overlays';

export const PocongVideo: React.FC = () => {
  const total = STORY.total;
  const ambienceVol = (f: number) =>
    interpolate(f, [0, 45, total - 70, total - 5], [0, 0.5, 0.5, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

  return (
    <AbsoluteFill style={{backgroundColor: STORY.theme.fog}}>
      <GraveyardScene />
      <Vignette />
      <Grain />
      <Watermark />
      <Title />
      {STORY.segments.map((s, i) =>
        s.caption ? <Caption key={i} from={s.from} to={s.from + s.dur} text={s.caption} /> : null
      )}
      <Black />
      <Flash />
      <EndingCard />

      <Audio src={staticFile('audio/fx/ambience.mp3')} volume={ambienceVol} />
      {STORY.segments.map((s, i) => (
        <Sequence key={i} from={s.from} durationInFrames={s.dur + 30}>
          <Audio src={staticFile(`audio/story/${STORY.id}/${s.audio}`)} />
        </Sequence>
      ))}
      <Sequence from={STORY.scare}>
        <Audio src={staticFile('audio/fx/stinger.mp3')} />
      </Sequence>
    </AbsoluteFill>
  );
};
