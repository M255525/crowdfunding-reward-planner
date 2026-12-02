# 端對端測試：python tools/e2e_crp.py [截圖資料夾]
# 自己在 port 8939 起靜態伺服器（不佔用正式預覽的 8929）
# 範本產生的部分只驗標準配備；這個工具自己的功能測試加在「主功能」那段。
import sys, io, os, json, subprocess, time, urllib.request
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tools', '_shots')
os.makedirs(SHOTS, exist_ok=True)
PORT = 8939
BASE = 'http://127.0.0.1:%d/' % PORT
fails = []
def ok(name, cond, extra=''):
    print(('✓ ' if cond else '✗ ') + name + (('  ' + str(extra)) if extra and not cond else ''))
    if not cond: fails.append(name)

srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(40):
    try: urllib.request.urlopen(BASE, timeout=1); break
    except Exception: time.sleep(.25)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 1280, 'height': 900})
        # 擋掉訪客計數器，測試不灌「工具使用分析」的數字
        ctx.route('**/visitor-badge.laobi.icu/**', lambda r: r.abort())
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE); pg.wait_for_timeout(700)

        # ---------- 標準配備 ----------
        ok('首次造訪跳出警語', pg.locator('#modal.show').count() == 1 and '使用警語' in pg.inner_text('#modalBox'))
        pg.click('#modalBox [data-act=close]')
        ok('重新整理不再跳警語', (pg.reload(), pg.wait_for_timeout(500), pg.locator('#modal.show').count() == 0)[2])
        ok('沒有 JS 錯誤', not errs, errs)
        ok('頁面上看得到警語入口', pg.locator('.warn-line [data-act=warn]').count() == 1)
        ok('頁尾有創作者、手冊、計數器', '創作者' in pg.inner_text('.foot') and pg.locator('.foot a[href="manual.html"]').count() == 1 and pg.locator('.foot img[src*="page_id=m255525.crowdfundingrewardplanner"]').count() == 1)
        ok('跑馬燈存在且沒有關閉鈕', pg.locator('#marqueeBar #marqueeTrack').count() == 1 and pg.locator('#marqueeBar button').count() == 0)
        css = pg.evaluate("Array.from(document.styleSheets).map(s=>{try{return Array.from(s.cssRules).map(r=>r.cssText).join('\\n')}catch(e){return ''}}).join('\\n')")
        ok('跑馬燈滑鼠移入暫停', 'paused' in css and '#marqueeBar:hover' in css)
        ok('[hidden] 有 !important', '[hidden] { display: none !important; }' in css)

        pg.click('[data-act=settings]')
        ok('⚙ 常用設定是收合式', pg.locator('#modalBox details.set-sec').count() >= 3 and pg.locator('#modalBox details.set-sec[open]').count() == 0)
        ok('設定裡沒有跑馬燈開關', '跑馬燈' not in pg.inner_text('#modalBox'))
        pg.click('#modalBox details[data-sec=about] > summary')
        about = pg.inner_text('#modalBox details[data-sec=about]')
        ok('關於本工具集中五項入口', all(k in about for k in ('創作者', '操作手冊', '使用警語', '加入主畫面', '訪客數')), about)
        pg.click('[data-act=close]'); pg.click('[data-act=settings]')
        ok('記住展開狀態', pg.locator('#modalBox details[data-sec=about][open]').count() == 1)
        pg.click('#modalBox details[data-sec=view] > summary'); pg.click('[data-fontsize=xl]')
        ok('大字', pg.evaluate("document.documentElement.dataset.fsize") == 'xl')
        pg.click('[data-fontsize=m]'); pg.click('[data-act=close]')

        # ---------- 主功能：方案與成本 ----------
        ok('預設在方案分頁', pg.locator('#panel-plan:not([hidden])').count() == 1)
        ok('5 張吊牌', pg.locator('.tag-card').count() == 5)
        ok('頂部摘要 5 格', pg.locator('#sumbar > div').count() == 5)
        ok('預設剛好達標還虧', '虧' in pg.inner_text('#sumbar'), pg.inner_text('#sumbar'))
        want = pg.evaluate("CRP.money(CRP.perTier(CRP.normalize({}), {price:990, units:1, extra:0, ship:80}).net)")
        ok('吊牌顯示每份實拿', want in pg.inner_text('#tnet1'), pg.inner_text('#tnet1'))
        q = pg.locator('[data-t="1.price"]'); q.fill(''); q.type('1290')
        ok('輸入時焦點還在', pg.evaluate("document.activeElement.dataset.t") == '1.price')
        ok('改售價即時更新', pg.evaluate("_tool.S.tiers[1].price") == 1290 and pg.evaluate("CRP.money(CRP.calc(_tool.S.input,_tool.S.tiers).per[1].net)") in pg.inner_text('#tnet1'))
        pg.fill('[data-t="0.name"]', '感謝方案')
        ok('改方案名稱', pg.evaluate("_tool.S.tiers[0].name") == '感謝方案')
        pg.fill('[data-t="2.share"]', ''); pg.press('[data-t="2.share"]', 'Tab')
        ok('方案空白欄位整理回合法值', pg.input_value('[data-t="2.share"]') == '10')
        pg.fill('[data-f=goal]', '900000')
        ok('改目標', pg.evaluate("_tool.S.input.goal") == 900000)
        pg.select_option('[data-f=allOrNothing]', 'false')
        ok('改成有多少拿多少', pg.evaluate("_tool.S.input.allOrNothing") is False)
        pg.click('[data-act=addTier]')
        ok('新增方案', pg.locator('.tag-card').count() == 6)
        pg.click('[data-tmove="5"][data-d="-1"]')
        ok('方案往前移', pg.evaluate("_tool.S.tiers[4].name").startswith('方案'))
        pg.click('[data-tdel="4"]')
        ok('刪除方案', pg.locator('.tag-card').count() == 5)
        pg.click('[data-preset=book]'); pg.wait_for_timeout(200)
        ok('套用範例', pg.locator('.tag-card').count() == 4 and pg.input_value('[data-f=goal]') == '300000')
        pg.reload(); pg.wait_for_timeout(400)
        ok('重新整理後資料還在', pg.locator('.tag-card').count() == 4 and pg.input_value('[data-t="1.price"]') == '520')

        # ---------- 試算結果 ----------
        pg.click('[data-preset=gadget]'); pg.wait_for_timeout(150)
        pg.click('[data-tab=result]')
        ok('溫度計 5 個刻度＋不虧線', pg.locator('.thermo .tick').count() == 5 and pg.locator('.thermo .be').count() == 1)
        ok('情境表 5 欄', pg.locator('#panel-result table.cmp thead th').count() >= 6)
        ok('50% 全有全無顯示未達標', '未達標' in pg.inner_text('#panel-result table.cmp'))
        ok('有提醒清單', pg.locator('.advice li').count() >= 1)
        ok('錢流向圖', pg.locator('.flow i').count() >= 5)
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/'))
        pg.click('[data-act=aiExplain]')
        ok('沒金鑰時提示去設定', '還沒有設定 AI 金鑰' in pg.inner_text('#aiOut'))
        pg.click('[data-act=aiCopy]'); pg.wait_for_timeout(200)
        clip = pg.evaluate('navigator.clipboard.readText()')
        ok('解說提示詞不改數字、不推平台', '不要更改' in clip and '募資平台' in clip and '早鳥' in clip)
        pg.click('[data-act=copyMd]'); pg.wait_for_timeout(200)
        ok('複製 Markdown', pg.evaluate('navigator.clipboard.readText()').startswith('# 群眾募資回饋方案試算'))
        with pg.expect_download() as dl: pg.click('[data-act=exportCsv]')
        cp = os.path.join(SHOTS, 'out.csv'); dl.value.save_as(cp)
        ok('CSV 有方案與情境', '超早鳥' in open(cp, encoding='utf-8-sig').read() and '300%' in open(cp, encoding='utf-8-sig').read())
        pg.emulate_media(media='print')
        ok('列印只印結果頁', pg.evaluate("getComputedStyle(document.getElementById('panel-result')).display") == 'block' and pg.evaluate("getComputedStyle(document.getElementById('panel-plan')).display") == 'none')
        pg.emulate_media(media='screen')

        # ---------- 募資頁文案（AI，不連外） ----------
        pg.click('[data-tab=copy]')
        pg.click('[data-act=aiCopyWrite]')
        ok('沒寫商品介紹時提醒', '請先寫一段商品介紹' in pg.inner_text('#aiCopyOut'))
        pg.fill('#product', '一台可以折疊的露營磨豆機')
        pg.click('[data-act=aiCopyWrite]')
        ok('沒金鑰時提示（文案）', '還沒有設定 AI 金鑰' in pg.inner_text('#aiCopyOut'))
        pg.click('[data-act=aiCopyPrompt]'); pg.wait_for_timeout(200)
        clip = pg.evaluate('navigator.clipboard.readText()')
        ok('文案提示詞含商品、方案、禁止事項', '露營磨豆機' in clip and '超早鳥' in clip and '不要更改任何價格' in clip and '模仿' in clip)
        pg.click('[data-act=aiCopyPaste]')
        pg.fill('#aiPaste', '```json\n{"title":"口袋裡的手沖時光","story":"故事","tiers":[{"no":2,"name":"搶先入手","desc":"最早一批"},{"no":99,"name":"不存在"}],"faq":[{"q":"何時出貨？","a":"【請確認】"}]}\n```')
        pg.click('[data-act=aiPasteApply]'); pg.wait_for_timeout(200)
        ok('貼回 AI 文案', '口袋裡的手沖時光' in pg.inner_text('#panel-copy') and pg.locator('.ctiers li').count() == 1)
        pg.click('[data-act=applyNames]')
        ok('套用 AI 方案名稱（價格不變）', pg.evaluate("_tool.S.tiers[1].name") == '搶先入手' and pg.evaluate("_tool.S.tiers[1].price") == 1590)

        # 備份還原
        pg.click('[data-act=settings]')
        if pg.locator('#modalBox details[data-sec=data][open]').count() == 0: pg.click('#modalBox details[data-sec=data] > summary')
        with pg.expect_download() as dl: pg.click('[data-act=backup]')
        path = os.path.join(SHOTS, 'backup.json'); dl.value.save_as(path)
        j = json.load(open(path, encoding='utf-8'))
        ok('備份檔格式', j.get('app') == 'crowdfunding-reward-planner' and j['state']['tiers'][1]['name'] == '搶先入手' and j['state']['input']['goal'] == 800000)
        pg.click('[data-act=wipe]'); pg.click('[data-act=wipeYes]')
        ok('清除後回到預設', pg.evaluate("_tool.S.input.goal") == 500000 and pg.evaluate("_tool.S.tiers.length") == 5)
        pg.click('[data-act=settings]')
        if pg.locator('#modalBox details[data-sec=data][open]').count() == 0: pg.click('#modalBox details[data-sec=data] > summary')
        pg.set_input_files('#restoreFile', path); pg.wait_for_timeout(300)
        ok('從備份還原', pg.evaluate("_tool.S.input.goal") == 800000 and pg.evaluate("_tool.S.tiers[1].name") == '搶先入手')

        # ---------- AI 設定 ----------
        pg.click('[data-act=settings]')
        if pg.locator('#modalBox details[data-sec=ai][open]').count() == 0: pg.click('#modalBox details[data-sec=ai] > summary')
        ok('AI 設定有 7 家', pg.locator('#aiProv option').count() == 7)
        pg.fill('#aiKey', 'sample-value-123')
        ok('金鑰只存本機', 'sample-value-123' in (pg.evaluate("localStorage.getItem('crp.ai')") or ''))
        pg.select_option('#aiProv', 'custom'); pg.wait_for_timeout(200)
        ok('切到自訂端點會出現網址欄', pg.locator('#aiBase').count() == 1)
        pg.click('[data-ai-clear]'); pg.click('#modalBox [data-act=close]')
        ok('Gemini 舊模型自動換新', pg.evaluate("TOOL_AI.geminiModelFix('gemini-2.0-flash')") != 'gemini-2.0-flash')
        pg.click('[data-tab=result]')

        # ---------- PWA、手冊、列印 ----------
        pg.wait_for_timeout(800)
        ok('service worker 已註冊', pg.evaluate("navigator.serviceWorker.getRegistration().then(r=>!!r)"))
        mf = json.loads(urllib.request.urlopen(BASE + 'manifest.json').read().decode('utf-8'))
        ok('manifest 圖示', len(mf.get('icons', [])) == 3 and all(os.path.exists(os.path.join(ROOT, i['src'])) for i in mf['icons']))
        sw = open(os.path.join(ROOT, 'service-worker.js'), encoding='utf-8').read()
        ok('SW 只刪自己前綴的快取', "k.indexOf(CACHE_NAME.replace(" in sw)
        pg.emulate_media(media='print')
        ok('列印有浮水印', pg.evaluate("getComputedStyle(document.getElementById('pdfWatermark')).display") == 'flex')
        pg.emulate_media(media='screen')
        mp = ctx.new_page(); mp.goto(BASE + 'manual.html')
        ok('手冊有完整版創作者資料', mp.locator('#creator .mk-creator').count() == 1 and len(mp.inner_text('#creator')) > 400)
        ok('手冊有手冊計數器', mp.locator('img[src*="m255525.crowdfundingrewardplanner.manual"]').count() == 1)
        mp.close()

        # ---------- 手機寬度 ----------
        pg.set_viewport_size({'width': 390, 'height': 800}); pg.wait_for_timeout(200)
        ok('390px 不橫向捲動', pg.evaluate("document.documentElement.scrollWidth <= 391"))
        pg.screenshot(path=os.path.join(SHOTS, 'mobile.png'), full_page=True)
        pg.set_viewport_size({'width': 1280, 'height': 900}); pg.screenshot(path=os.path.join(SHOTS, 'desktop.png'), full_page=True)
        ok('全程沒有 JS 錯誤', not errs, errs)
        b.close()
finally:
    srv.terminate()

print('\n' + ('全部通過' if not fails else '失敗 %d 項：%s' % (len(fails), '、'.join(fails))))
sys.exit(1 if fails else 0)
