// 世界地图纯函数测试：坐标换算、路线查询、命中测试、镜头。
import { describe, expect, it } from 'vitest';
import registry from '../src/assets/registry.gen.json';
import { REGIONS, REGION, regionsOf } from '../src/data/regions';
import {
  MAP_W, MAP_H, regionPx, routeDays, routePoint, visibleNodes, visibleRoutes, nearestRegion,
  dangerLevel, clampCamera, screenToMap, mapToScreen, zoomAt,
} from '../src/render/world/WorldMapView';

describe('世界地图坐标', () => {
  it('所有地点都落在绘卷内并留有边距', () => {
    for (const r of REGIONS) {
      const p = regionPx(r.id)!;
      expect(p.px).toBeGreaterThanOrEqual(20); expect(p.px).toBeLessThanOrEqual(MAP_W - 20);
      expect(p.py).toBeGreaterThanOrEqual(24); expect(p.py).toBeLessThanOrEqual(MAP_H - 24);
    }
    expect(regionPx('不存在')).toBeNull();
  });
  it('与生成器输出的 sidecar 元数据（已并入素材注册表）完全一致', () => {
    const reg = registry as unknown as Record<string, { w?: number; h?: number; regions?: Record<string, { px: number; py: number }> }>;
    for (let w = 0; w < 8; w++) {
      const meta = reg['worldmap_' + w];
      expect(meta, 'worldmap_' + w + ' 未生成').toBeTruthy();
      expect([meta.w, meta.h]).toEqual([MAP_W, MAP_H]);
      expect(Object.keys(meta.regions!).sort()).toEqual(regionsOf(w).map(r => r.id).sort());
      for (const [id, p] of Object.entries(meta.regions!)) expect(regionPx(id)).toEqual(p);
    }
    const types = new Set(REGIONS.map(r => r.type));
    for (const t of types) expect(reg['mapicon_' + t], 'mapicon_' + t).toBeTruthy();
    for (const id of ['player', 'event', 'lock', 'secret']) expect(reg['mapicon_' + id]).toBeTruthy();
  });
  it('同一世界内的地点彼此不重叠', () => {
    for (let w = 0; w < 8; w++) {
      const rs = regionsOf(w);
      for (const a of rs) for (const b of rs) {
        if (a.id >= b.id) continue;
        const pa = regionPx(a.id)!, pb = regionPx(b.id)!;
        expect(Math.hypot(pa.px - pb.px, pa.py - pb.py)).toBeGreaterThan(30);
      }
    }
  });
});

describe('路线', () => {
  it('routeDays 双向一致，不相邻为 null', () => {
    expect(routeDays('qingshi', 'yunlan')).toBe(3);
    expect(routeDays('yunlan', 'qingshi')).toBe(3);
    expect(routeDays('qingshi', 'duxian')).toBeNull();
    expect(routeDays('qingshi', '不存在')).toBeNull();
  });
  it('routePoint 的端点就是两地坐标，且正反方向是同一条弧线', () => {
    const a = regionPx('qingshi')!, b = regionPx('yunlan')!;
    expect(routePoint('qingshi', 'yunlan', 0)).toEqual(a);
    expect(routePoint('qingshi', 'yunlan', 1)).toEqual(b);
    const m1 = routePoint('qingshi', 'yunlan', 0.3)!, m2 = routePoint('yunlan', 'qingshi', 0.7)!;
    expect(m1.px).toBeCloseTo(m2.px, 6); expect(m1.py).toBeCloseTo(m2.py, 6);
    // 弧线不会偏离直线太远
    const mid = routePoint('qingshi', 'yunlan', 0.5)!, len = Math.hypot(b.px - a.px, b.py - a.py);
    expect(Math.hypot(mid.px - (a.px + b.px) / 2, mid.py - (a.py + b.py) / 2)).toBeLessThan(len * 0.1);
  });
  it('只列出两端都已发现的路线，每条一次', () => {
    expect(visibleRoutes(0, ['qingshi'])).toEqual([]);
    const rs = visibleRoutes(0, ['qingshi', 'yunlan', 'cangwu']);
    expect(rs.map(r => r.from + '-' + r.to).sort()).toEqual(['cangwu-qingshi', 'qingshi-yunlan']);
    expect(rs.every(r => r.days === routeDays(r.from, r.to))).toBe(true);
  });
});

describe('节点可见性与命中', () => {
  it('已发现为 known，相邻未发现为 unknown，隐藏地点不可见', () => {
    const v = visibleNodes(0, ['qingshi', 'cangwu']);
    expect(v.get('qingshi')).toBe('known');
    expect(v.get('yunlan')).toBe('unknown');
    expect(v.get('baicao')).toBe('unknown');
    expect(REGION.gumu.hidden).toBe(true);
    expect(v.has('gumu')).toBe(false); // 与苍梧林相邻但隐藏
    expect(v.has('duxian')).toBe(false); // 不相邻
    expect(visibleNodes(0, ['qingshi', 'cangwu', 'gumu']).get('gumu')).toBe('known');
  });
  it('nearestRegion 取最近的可见节点，超出半径返回 null', () => {
    const disc = ['qingshi', 'yunlan'];
    const q = regionPx('qingshi')!, y = regionPx('yunlan')!;
    expect(nearestRegion(0, q.px + 5, q.py - 4, disc)).toBe('qingshi');
    expect(nearestRegion(0, y.px, y.py, disc)).toBe('yunlan');
    expect(nearestRegion(0, q.px + 60, q.py + 60, disc)).toBeNull();
    expect(nearestRegion(1, q.px, q.py, disc)).toBeNull();
    // 「?」节点可选，隐藏节点不可选
    const c = regionPx('cangwu')!, gm = regionPx('gumu')!;
    expect(nearestRegion(0, c.px, c.py, disc)).toBe('cangwu');
    expect(nearestRegion(0, gm.px, gm.py, ['qingshi', 'cangwu'], 10)).toBeNull();
    // 两个节点之间取更近的那个
    const mx = q.px + (y.px - q.px) * 0.4, my = q.py + (y.py - q.py) * 0.4;
    expect(nearestRegion(0, mx, my, disc, 999)).toBe('qingshi');
  });
  it('危险等级提示', () => {
    expect(dangerLevel(10, 12)).toBe(0);
    expect(dangerLevel(10, 8)).toBe(1);
    expect(dangerLevel(20, 8)).toBe(2);
  });
});

describe('镜头', () => {
  it('clampCamera 限制范围并取整数缩放', () => {
    const c = clampCamera({ cx: -50, cy: 9999, zoom: 2.4 }, 390, 600);
    expect(c.zoom).toBe(2);
    expect(c.cx).toBe(390 / 4); expect(c.cy).toBe(MAP_H - 600 / 4);
    expect(clampCamera({ cx: 0, cy: 0, zoom: 9 }, 390, 600).zoom).toBe(3);
    // 视口比地图大时居中
    const big = clampCamera({ cx: 10, cy: 10, zoom: 1 }, 2000, 2000);
    expect(big.cx).toBe(MAP_W / 2); expect(big.cy).toBe(MAP_H / 2);
  });
  it('屏幕与地图坐标互逆', () => {
    const cam = { cx: 200, cy: 300, zoom: 2 };
    const m = screenToMap(cam, 390, 600, 100, 250), s = mapToScreen(cam, 390, 600, m.px, m.py);
    expect(s.x).toBeCloseTo(100, 6); expect(s.y).toBeCloseTo(250, 6);
    expect(screenToMap(cam, 390, 600, 195, 300)).toEqual({ px: 200, py: 300 });
  });
  it('zoomAt 保持锚点下的地图位置不动', () => {
    const cam = { cx: 240, cy: 312, zoom: 1 };
    const before = screenToMap(cam, 300, 300, 120, 180);
    const z = zoomAt(cam, 300, 300, 2, 120, 180), after = screenToMap(z, 300, 300, 120, 180);
    expect(z.zoom).toBe(2);
    expect(after.px).toBeCloseTo(before.px, 6); expect(after.py).toBeCloseTo(before.py, 6);
  });
});
