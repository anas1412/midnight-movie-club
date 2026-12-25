/**
 * The picture quality everything renders at. There is one level, the old Low: the house is built
 * once at this detail, so nothing here changes while the game runs. How finely it is drawn depends on
 * the screen and the graphics card (render/sharpness.ts).
 */
export interface Quality {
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
  shadowSize: 1024,
  smaa: true,
  bloom: true,
  furShells: 6,
  bodyCell: 0.03,
  mirror: 512,
};
