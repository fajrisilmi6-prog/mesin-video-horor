import React from 'react';
import {Composition} from 'remotion';
import {PocongVideo} from './PocongVideo';
import {loadFonts} from './fonts';
import {STORY} from './generated/story';

export const RemotionRoot: React.FC = () => {
  loadFonts();
  return (
    <Composition
      id="Horror"
      component={PocongVideo}
      durationInFrames={STORY.total}
      fps={STORY.fps}
      width={1280}
      height={720}
    />
  );
};
