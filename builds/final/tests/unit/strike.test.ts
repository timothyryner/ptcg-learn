import { expect, it } from 'vitest';
import { styleFor } from '../../src/ui/strike';

it('uses the move as well as the type to select an effect', () => {
  expect(styleFor('Sleepy Song','Water')).toBe('song');
  expect(styleFor('Big Wave','Water')).toBe('water');
  expect(styleFor('Bubble Gift','Water')).toBe('bubble');
  expect(styleFor('Test Roar','Fighting')).toBe('roar');
  expect(styleFor('Test Bash','Fighting')).toBe('fist');
  expect(styleFor('Test Surge','Metal')).toBe('crown');
  expect(styleFor('Test Slam','Metal')).toBe('blade');
});
