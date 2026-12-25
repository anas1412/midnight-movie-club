/** The smaller build of hls.js comes without types of its own: they are the same as the whole one's. */
declare module 'hls.js/light' {
  export * from 'hls.js';
  export { default } from 'hls.js';
}
