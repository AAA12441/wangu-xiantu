import { describe, it, expect } from 'vitest';
import { myFaceBand, myFaceId, MY_FACE } from '../src/engine/player';
import reg from '../src/assets/registry.gen.json';

describe('主角专属头像', () => {
  it('按年龄切换', () => {
    expect([15, 20, 30, 50, 70].map(a => myFaceBand(a, 0))).toEqual([1, 2, 3, 4, 5]);
  });
  it('筑基至多中年、结丹后定格壮年、人仙后为仙人相', () => {
    expect(myFaceBand(80, 5)).toBe(4);
    expect(myFaceBand(300, 6)).toBe(3);
    expect(myFaceBand(16, 6)).toBe(1);
    expect(myFaceBand(5000, 13)).toBe(6);
  });
  it('6 张素材均已注册且为 80×96', () => {
    expect(MY_FACE).toBe(0);
    for (let k = 1; k <= 6; k++) {
      const e = (reg as Record<string, { w: number; h: number }>)[`portrait_my_${k}`];
      expect(e && e.w === 80 && e.h === 96).toBe(true);
    }
    expect(myFaceId(20, 0)).toBe('portrait_my_2');
  });
});
