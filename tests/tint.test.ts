import { expect, it } from 'vitest';
import { meanColour } from '../src/show/tint';

it('averages the picture, whatever its alpha', () => {
  expect(meanColour([255, 0, 0, 255, 0, 0, 255, 0])).toEqual({ r: 0.5, g: 0, b: 0.5 });
});
it('calls no picture black, not nothing', () => {
  expect(meanColour([])).toEqual({ r: 0, g: 0, b: 0 });
});
