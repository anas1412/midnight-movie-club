import type { Group } from 'three';
import type { Materials } from '../render/materials/library';
import type { Rig } from './rig';
import type { Paws } from './cast/paws';
import type { Motion } from './animator';
import type { Prim, V3 } from './sdf';
import type { Wear } from './tailoring/wear';

export interface BoneSpec { name: string; parent: string | null; pos: V3 }

export interface EyeSpec { pos: V3; radius: number; iris: number; yaw: number }

export interface CharacterSpec {
  name: string;
  bones: BoneSpec[];
  body: Prim[];
  wear: Wear;
  paws: Paws;
  furMask?: (x: number, y: number, z: number) => number;
  furLength: number;
  eyes: EyeSpec[];
  lid: number;
  legs: { thigh: number; shin: number; ankle: number; hipWidth: number; step?: number };
  seatRise: number;
  tailBones: number;
  scales?: number;
  dress?: (rig: Rig, mats: Materials, hat?: Hat | null, plain?: boolean) => void;
  pose?: (rig: Rig, dt: number, motion: Motion) => void;
}

export interface Hat { put(rig: Rig, mats: Materials): Group; mask(x: number, y: number, z: number): number }
