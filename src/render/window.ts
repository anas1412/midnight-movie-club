import type { Node } from 'three/webgpu';
import { clamp, step, vec4 } from 'three/tsl';

const OPEN = 32;

export const SCREEN_MARK = 2;

export const opensWindow = (colour: Node<'vec3'>, open: Node<'float'>): Node<'vec4'> => vec4(colour, open.mul(-OPEN));

export const windowIn = (picture: Node<'vec4'>): Node<'float'> => clamp(picture.a.div(-OPEN), 0, 1);

export const screenIn = (picture: Node<'vec4'>): Node<'float'> => step(1.5, picture.a);
