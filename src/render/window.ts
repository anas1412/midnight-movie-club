import type { Node } from 'three/webgpu';
import { clamp, step, vec4 } from 'three/tsl';

// The window: how much of each pixel is open onto the film playing behind the canvas (0 solid, 1
// open). Only the television's tube opens one; the post chain leaves those pixels clear.
//
// It travels in the scene picture's alpha, as a number below zero, which nothing else writes there:
// solid things leave 1, fur its strands' edges, between 0 and 1, and the projection screen 2, which
// keeps its bright cloth out of the glow (Post). As a second output of its own it
// was written by every material in the house, and Windows' WebGL (ANGLE) builds a shader ahead for its
// first output only: each one was then built again, the page stopped, when first drawn.

/** How far below zero a pixel fully open is. Far enough that the 1 of what covers part of the pixel hardly counts. */
const OPEN = 32;

/** The alpha a material writes where it is the projection screen, so it does not bloom. */
export const SCREEN_MARK = 2;

/** What a material sets as its `outputNode` to open the window by `open` (0..1), its colour being `colour`. It must not blend. */
export const opensWindow = (colour: Node<'vec3'>, open: Node<'float'>): Node<'vec4'> => vec4(colour, open.mul(-OPEN));

/** How open the window is at a pixel of the scene's picture. */
export const windowIn = (picture: Node<'vec4'>): Node<'float'> => clamp(picture.a.div(-OPEN), 0, 1);

/** 1 where a pixel of the scene's picture is the projection screen, 0 elsewhere. */
export const screenIn = (picture: Node<'vec4'>): Node<'float'> => step(1.5, picture.a);
