# 浏览器端到端冒烟测试：模拟玩家从建角到修炼、突破、探索、战斗、存档恢复。用法: python3 tests/e2e.py [url] [截图目录]
import sys, re
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
errs = []
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.wait_for_selector('.cover-title'); pg.screenshot(path=f'{OUT}/01_title.png')
    pg.click('text=开启'); pg.fill('input', '叶尘'); pg.click('text=逆天改命'); pg.screenshot(path=f'{OUT}/02_create.png', full_page=False)
    pg.click('text=踏上仙途'); pg.wait_for_selector('.hud'); pg.screenshot(path=f'{OUT}/03_main.png')
    def close_modals():
        for _ in range(6):
            if pg.locator('.bt').count(): pg.locator('.bt').first.click(position={'x': 20, 'y': 20}); continue
            m = pg.locator('.mask .modal')
            if not m.count(): break
            btns = m.locator('button.btn:not([disabled])')
            if btns.count(): btns.first.click(force=True, timeout=2000)
            elif m.locator('.x').count(): m.locator('.x').click()
            pg.wait_for_timeout(120)
    def settle():
        close_modals(); close_modals()
        if pg.locator('.arena').count():
            if pg.locator('button:has-text("自动中")').count() == 0: pg.click('.arena ~ .pad >> text=自动')
            pg.click('text=×4'); pg.wait_for_selector('.mask .modal', timeout=60000); close_modals(); close_modals()
    n = 0
    while pg.locator('button.glow').count() == 0 and n < 30:
        pg.click('text=打坐吐纳'); n += 1; close_modals()
    print('吐纳次数', n)
    for _ in range(4):
        if pg.locator('.bt').count(): break
        if pg.locator('button.glow').count(): pg.locator('button.glow').click(); pg.wait_for_timeout(200)
        else: pg.click('text=打坐吐纳')
    pg.wait_for_selector('.bt', timeout=5000); pg.screenshot(path=f'{OUT}/04_break.png'); close_modals()
    assert '苦海' in pg.locator('.hud').inner_text(), '未突破到苦海'
    pg.click('nav >> text=世界'); pg.wait_for_selector('.map svg'); pg.screenshot(path=f'{OUT}/05_world.png')
    pg.click('text=探索（1月）'); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/06_event.png'); settle(); pg.click('nav >> text=世界')
    # 前往黑风林并战斗
    pg.locator('.map .node', has_text='黑风林').click(); pg.click('text=/前往（/'); pg.wait_for_timeout(300); settle()
    if pg.locator('.arena').count() == 0:
        pg.click('nav >> text=战斗'); pg.wait_for_timeout(200); pg.locator('text=挑战').first.click()
    pg.wait_for_selector('.arena')
    try: pg.click('text=普通攻击', timeout=1500); pg.wait_for_timeout(700)
    except Exception: pass  # 之前开启的自动战斗会沿用
    pg.screenshot(path=f'{OUT}/07_battle.png')
    if pg.locator('.arena').count(): settle()
    else: close_modals()
    for tab in ['行囊', '宗门', '人物']:
        pg.click(f'nav >> text={tab}'); pg.wait_for_timeout(150)
    pg.screenshot(path=f'{OUT}/09_people.png')
    if pg.locator('.line').count():
        pg.locator('.line').first.click(); pg.wait_for_timeout(200); pg.screenshot(path=f'{OUT}/10_npc.png'); pg.locator('.modal .x').click()
    pg.click('text=/^更多/')
    for item in ['角色属性', '功法', '天骄榜', '大事记', '关系图谱', '图鉴', '成就', '消息', '设置与存档']:
        pg.click(f'.modal >> text={item}'); pg.wait_for_timeout(120)
        if item == '天骄榜': pg.screenshot(path=f'{OUT}/11_rank.png')
        pg.locator('.modal .x').click(); pg.click('text=/^更多/')
    pg.locator('.modal .x').click()
    # 坊市
    pg.click('nav >> text=世界'); pg.locator('.map .node', has_text='云岚城').click(); pg.click('text=/前往（/'); pg.wait_for_timeout(300); settle(); pg.click('nav >> text=世界')
    if pg.locator('text=坊市').count(): pg.click('button:has-text("坊市")'); pg.wait_for_timeout(200); pg.screenshot(path=f'{OUT}/12_shop.png'); pg.locator('.modal .x').click()
    # 刷新后恢复
    hud = pg.locator('.hud').inner_text(); pg.reload(); pg.wait_for_selector('.cover-title'); pg.click('text=入世'); pg.wait_for_selector('.hud'); close_modals()
    assert '叶尘' in pg.locator('.hud').inner_text() and '苦海' in pg.locator('.hud').inner_text(), '刷新后未恢复进度'
    sw = pg.evaluate("navigator.serviceWorker.getRegistration().then(r=>!!r)"); print('service worker:', sw)
    # 桌面布局
    pg.set_viewport_size({'width': 1280, 'height': 800}); pg.wait_for_timeout(200); pg.screenshot(path=f'{OUT}/13_desktop.png')
    b.close()
print('console errors:', errs)
sys.exit(1 if errs else 0)
