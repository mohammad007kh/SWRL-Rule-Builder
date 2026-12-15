import { describe, expect, it } from 'vitest';
import { fitShift } from '../src/ui/fit';

// Area from 100 to 700; the popover is 320 px wide.
describe('fitShift', () => {
  it('leaves a popover that already fits', () => {
    expect(fitShift(200, 520, 100, 700)).toBe(0);
  });

  it('slides a popover that sticks out on the right back to the left', () => {
    expect(fitShift(500, 820, 100, 700)).toBe(-120);
  });

  it('slides a popover that sticks out on the left to the right', () => {
    expect(fitShift(40, 360, 100, 700)).toBe(60);
  });

  it('when the space is too narrow, keeps the start edge visible (left in LTR, right in RTL)', () => {
    expect(fitShift(500, 820, 100, 400)).toBe(-400);
    expect(fitShift(500, 820, 100, 400, true)).toBe(-420);
  });
});
