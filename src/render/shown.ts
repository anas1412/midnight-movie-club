import type { Object3D } from 'three';

const hasLight = (o: Object3D): boolean => {
  let found = false;
  o.traverse((c) => { if ((c as { isLight?: boolean }).isLight) found = true; });
  return found;
};

export function shower(root: Object3D): (shown: boolean) => void {
  const parts: Object3D[] = [];
  const visit = (o: Object3D): void => {
    if (!hasLight(o)) { parts.push(o); return; }
    for (const c of o.children) if (!(c as { isLight?: boolean }).isLight) visit(c);
  };
  for (const c of root.children) if (!(c as { isLight?: boolean }).isLight) visit(c);
  let now = true;
  return (shown) => {
    if (shown === now) return;
    now = shown;
    for (const p of parts) p.visible = shown;
  };
}
