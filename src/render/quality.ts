/**
 * The picture quality everything renders at. There is one level, the old Low: the house is built
 * once at this detail, so nothing here changes while the game runs.
 */
export interface Quality {
  pixelRatio: number;
  shadowSize: number;
  /** Smooth the stair-steps on edges (SMAA, render/post.ts). */
  smaa: boolean;
  bloom: boolean;
  furShells: number;
  bodyCell: number;
  /** Height in pixels of the picture the dressing mirror reflects. */
  mirror: number;
}

export const quality: Quality = {
  pixelRatio: 1,
  shadowSize: 1024,
  smaa: true,
  bloom: true,
  furShells: 6,
  bodyCell: 0.03,
  mirror: 512,
};
