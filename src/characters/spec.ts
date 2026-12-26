import type { Group } from 'three';
import type { Materials } from '../render/materials/library';
import type { Rig } from './rig';
import type { Paws } from './cast/paws';
import type { Prim, V3 } from './sdf';
import type { Wear } from './tailoring/wear';

export interface BoneSpec { name: string; parent: string | null; pos: V3 }

export interface EyeSpec { pos: V3; radius: number; iris: number; yaw: number }

/** Everything that defines one guest. */
export interface CharacterSpec {
  name: string;
  bones: BoneSpec[];
  body: Prim[];
  /** Their clothes, cut to fit them (tailoring/). */
  wear: Wear;
  /** Their hands and feet, for when they wear nothing on them, and the shape of their hands in gloves. */
  paws: Paws;
  /** Regions where fur is pressed flat, such as under a hat. Negative inside. */
  furMask?: (x: number, y: number, z: number) => number;
  /** Longest fur, in metres. */
  furLength: number;
  eyes: EyeSpec[];
  /** Colour of the eyelids. */
  lid: number;
  legs: { thigh: number; shin: number; ankle: number; hipWidth: number };
  /** Height of the hip joint above the seat cushion when sitting. */
  seatRise: number;
  tailBones: number;
  /** Size of the scales on a guest with bare hide instead of fur: scales per metre. */
  scales?: number;
  /** Adds the rigid extras: spectacles, nose, and the hat they came in, or `hat` instead of it; null for a bare head. `plain` leaves off the eyeglasses that are their own. */
  dress?: (rig: Rig, mats: Materials, hat?: Hat | null, plain?: boolean) => void;
}

/** A hat made for one head: what puts it on, and the fur it presses flat (`CharacterSpec.furMask`). */
export interface Hat { put(rig: Rig, mats: Materials): Group; mask(x: number, y: number, z: number): number }
