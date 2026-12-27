import { describe, it, expect } from 'vitest';
import { RoomNameSchema } from './roomName';

describe('RoomNameSchema', () => {
  it.each([
    ['  Küche  ', 'Küche'],
    ['   ', null],
    ['', null],
    [null, null],
    ['<script>alert(1)</script>', '<script>alert(1)</script>'],
    ['🏡'.repeat(80), '🏡'.repeat(80)],
    ['مطبخ\u200f', 'مطبخ\u200f'],
  ])('takes %j', (given, stored) => {
    expect(RoomNameSchema.parse(given)).toBe(stored);
  });

  it.each(['x'.repeat(81), 'two\nlines', 'nul\u0000', 'evil\u202Egnp.exe', 'isolate\u2066', 7])('refuses %j', (given) => {
    expect(RoomNameSchema.safeParse(given).success).toBe(false);
  });
});
