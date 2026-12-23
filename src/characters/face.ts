import { Bone, CanvasTexture, Color, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, SRGBColorSpace, Vector3 } from 'three';
import type { Rig } from './rig';
import type { CharacterSpec } from './spec';

function irisTexture(iris: number): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d')!;
  const col = new Color(iris), hex = (k: number): string => `#${col.clone().multiplyScalar(k).getHexString()}`;
  x.fillStyle = '#efe6d2'; x.fillRect(0, 0, 256, 128);
  // The sphere's texture seam is at the back; its centre (128, 64) faces forward.
  const g = x.createRadialGradient(128, 64, 4, 128, 64, 40);
  g.addColorStop(0, hex(1.25)); g.addColorStop(0.75, hex(0.8)); g.addColorStop(1, hex(0.3));
  x.fillStyle = g; x.beginPath(); x.ellipse(128, 64, 40, 40, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#0a0706'; x.beginPath(); x.ellipse(128, 64, 17, 19, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.ellipse(118, 52, 5, 5, 0, 0, Math.PI * 2); x.fill();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export interface Face {
  /** 0 is open, 1 is shut. */
  setBlink(amount: number): void;
  /** Turns the eyes, in radians, relative to the head. */
  setGaze(yaw: number, pitch: number): void;
}

/** Glass eyes with lids, fixed to the head bone. Balls and lids turn on small bones of their own, so they can be joined to the rest (merge.ts). */
export function buildFace(spec: CharacterSpec, rig: Rig): Face {
  const head = rig.bone('head'), origin = rig.rest('head');
  const lidMat = new MeshStandardMaterial({ color: spec.lid, roughness: 0.95 });
  const eyes: { ball: Bone; lid: Bone; yaw: number }[] = [], irises = new Map<number, MeshPhysicalMaterial>();
  for (const e of spec.eyes) {
    const socket = new Group();
    socket.position.copy(new Vector3(...e.pos).sub(origin));
    socket.rotation.y = e.yaw;
    let glass = irises.get(e.iris);
    if (!glass) irises.set(e.iris, (glass = new MeshPhysicalMaterial({ map: irisTexture(e.iris), roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 6 })));
    const eye = new Mesh(new SphereGeometry(e.radius, 24, 16), glass);
    // SphereGeometry puts the texture's centre on +X... turn it to face +Z.
    eye.geometry.rotateY(-Math.PI / 2);
    const upper = new Mesh(new SphereGeometry(e.radius * 1.1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
    // The lower lid does not move; the eye sits in it.
    const under = new Mesh(new SphereGeometry(e.radius * 1.07, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lidMat);
    under.rotation.x = 0.62;
    const ball = new Bone(), lid = new Bone();
    ball.add(eye);
    lid.add(upper);
    socket.add(ball, lid, under);
    head.add(socket);
    rig.graft(ball);
    rig.graft(lid);
    eyes.push({ ball, lid, yaw: e.yaw });
  }
  const face: Face = {
    setBlink(amount) {
      // Open: the lid sits back over the top of the eye. Shut: it rolls forward over the front.
      for (const e of eyes) e.lid.rotation.x = -0.55 + amount * 1.75;
    },
    setGaze(yaw, pitch) {
      for (const e of eyes) e.ball.rotation.set(pitch, yaw - e.yaw * 0.6, 0);
    },
  };
  return face;
}
