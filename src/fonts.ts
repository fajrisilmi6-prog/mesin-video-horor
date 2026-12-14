import {continueRender, delayRender, staticFile} from 'remotion';

let started = false;

export const loadFonts = (): void => {
  if (started) {
    return;
  }
  started = true;
  const handle = delayRender('Memuat font horor');
  const defs: Array<[string, string]> = [
    ['Creepster', 'fonts/Creepster.woff2'],
    ['Special Elite', 'fonts/SpecialElite.woff2'],
  ];
  const fontSet = document.fonts as unknown as {add: (f: FontFace) => unknown};
  Promise.all(
    defs.map(([family, path]) => {
      const face = new FontFace(family, `url(${staticFile(path)}) format('woff2')`);
      return face.load().then((loaded) => fontSet.add(loaded));
    })
  )
    .then(() => continueRender(handle))
    .catch(() => continueRender(handle));
};
