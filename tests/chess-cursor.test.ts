import { InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { follow, pack, squareOf } from '../src/play/chess';
import { ChessView, NOTHING, placeOf } from '../src/play/chessview';
import { CHESS } from '../src/world/props/chess-table';

const game = (moves: string) => follow(moves.split(' ').filter(Boolean).map((m) => pack({ from: squareOf(m.slice(0, 2)), to: squareOf(m.slice(2)), into: null })));

describe('the square you point at', () => {
  const plain = new MeshBasicMaterial(), mats = new Proxy({}, { get: (_, k) => (['wood', 'glow', 'felt', 'leather'].includes(String(k)) ? () => plain : plain) }) as never;
  const ink: object = new Proxy(() => ink, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : ink), set: () => true, apply: () => ink });
  beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) }); });
  afterAll(() => vi.unstubAllGlobals());
  const make = (moves = ''): ChessView => { const v = new ChessView(mats); v.show(game(moves), 0); return v; };
  const ringOn = (v: ChessView, square: string): number => {
    const rings = v.group.children.find((m): m is InstancedMesh => m instanceof InstancedMesh && m.geometry instanceof RingGeometry)!, m = new Matrix4(), size = new Vector3();
    rings.getMatrixAt(squareOf(square), m); return size.setFromMatrixScale(m).x;
  };
  it('has a gold frame with a dark edge on both sides of it, so it shows on pale and dark squares alike', () => {
    const [edge, gold] = make().cursor.children as Mesh<RingGeometry, MeshBasicMaterial>[], bright = (m: typeof gold): number => m.material.color.getHSL({ h: 0, s: 0, l: 0 }).l, { innerRadius: a, outerRadius: b } = edge.geometry.parameters, { innerRadius: c, outerRadius: d } = gold.geometry.parameters;
    expect(a).toBeLessThan(c); expect(d).toBeLessThan(b); expect(gold.renderOrder).toBeGreaterThan(edge.renderOrder); expect(bright(gold)).toBeGreaterThan(bright(edge) + 0.3); expect(b * Math.SQRT2).toBeLessThan(CHESS.square * 1.1);
  });
  it('is framed along its own edges, flat on the board, under the pieces and over the other marks', () => {
    const v = make(), marks = v.group.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh && m.material instanceof MeshBasicMaterial).map((m) => m.renderOrder);
    expect(v.cursor.parent).toBe(v.group);
    for (const m of v.cursor.children as Mesh<RingGeometry, MeshBasicMaterial>[]) {
      m.geometry.computeBoundingBox(); const size = m.geometry.boundingBox!.getSize(new Vector3());
      expect(size.x / CHESS.square).toBeGreaterThan(1); expect(size.x / CHESS.square).toBeLessThan(1.08); expect(size.z).toBeCloseTo(size.x); expect(size.y).toBeCloseTo(0);
      expect(m.renderOrder).toBeGreaterThan(Math.max(...marks)); expect(m.castShadow).toBe(false); expect(m.material).toMatchObject({ transparent: true, depthTest: true, depthWrite: false, toneMapped: false });
    }
  });
  it('is framed wherever you point, and nothing is framed when you point at nothing or wait for the other', () => {
    const v = make(); expect(v.cursor.visible).toBe(false); v.update(0.02); expect(v.cursor.visible).toBe(false);
    for (const s of ['h3', 'g5', 'a1']) { v.mark({ ...NOTHING, cursor: squareOf(s) }); v.update(0.02); const { x, z } = placeOf(squareOf(s), 0); expect(v.cursor.visible).toBe(true); expect(v.cursor.position.x).toBeCloseTo(x); expect(v.cursor.position.z).toBeCloseTo(z); expect(ringOn(v, s)).toBe(0); }
    v.mark(NOTHING); v.update(0.02); expect(v.cursor.visible).toBe(false);
  });
  it('keeps the red ring of a piece you can take whole inside the frame', () => {
    const v = make('e2e4 d7d5'), can = [squareOf('d5'), squareOf('e5')], inside = (v.cursor.children[0] as Mesh<RingGeometry>).geometry.parameters.innerRadius * Math.SQRT1_2;
    v.mark({ ...NOTHING, picked: squareOf('e4'), can }); v.update(0.02); expect(ringOn(v, 'd5')).toBe(1); expect(ringOn(v, 'e5')).toBe(0);
    v.mark({ ...NOTHING, picked: squareOf('e4'), can, cursor: squareOf('d5') }); v.update(0.02); expect(ringOn(v, 'd5')).toBeGreaterThan(0.5); expect(ringOn(v, 'd5') * CHESS.square * 0.47).toBeLessThan(inside);
  });
});
