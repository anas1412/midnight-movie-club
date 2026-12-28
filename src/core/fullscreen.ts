export function isFullscreen(): boolean {
  return document.fullscreenElement !== null;
}

export async function toggleFullscreen(el: HTMLElement = document.documentElement): Promise<boolean> {
  try {
    if (isFullscreen()) await document.exitFullscreen();
    else await el.requestFullscreen({ navigationUI: 'hide' });
  } catch {
  }
  return isFullscreen();
}
