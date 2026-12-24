import { expect, it } from 'vitest';
import { refusal } from '../src/net/voice';

it.each([['NotAllowedError', 'blocked'], ['SecurityError', 'blocked'], ['NotFoundError', 'missing'], ['OverconstrainedError', 'missing'], ['NotReadableError', 'busy'], ['AbortError', 'busy']])(
  'tells why there is no microphone: %s', (name, mic) => { expect(refusal(new DOMException('', name))).toBe(mic); });

it('takes a browser without microphones to be blocking them', () => { expect(refusal(new TypeError())).toBe('blocked'); });
