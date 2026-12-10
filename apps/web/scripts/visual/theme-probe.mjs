// 主题链路探针：设置页点击 → data-theme 即时生效 → 清首帧缓存后刷新仍由服务端恢复。
// 只用于 visual.sh 的一次性临时库；不写真实数据。
import { chromium } from 'playwright';

const W = process.env.WEB ?? 'http://localhost:5176/journal';
const initialTheme = process.env.THEME ?? 'notebook';
const GOAL = process.env.GOAL ?? '';
const errs = [];

const browser = process.env.PW_CHROMIUM_PATH
  ? await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH })
  : await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
page.on('pageerror', (e) => errs.push(`theme-probe pageerror: ${e.message}`));

async function login() {
  await page.goto(`${W}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.locator('input').nth(0).fill(process.env.USER_NAME ?? 'visual');
  await page.locator('input[type=password]').fill(process.env.PASS ?? 'visual1234');
  await page.locator('button[type=submit]').first().click();
  await page.waitForTimeout(1600);
}

async function dataTheme() {
  return page.evaluate(() => document.documentElement.dataset.theme ?? '');
}

async function expectTheme(id, label) {
  const got = await dataTheme();
  if (got !== `journal-${id}`) errs.push(`${label}: data-theme=${got}，期望 journal-${id}`);
}

async function chooseAndVerify(label, id) {
  await page.getByRole('button', { name: label, exact: true }).click();
  await page.waitForTimeout(700);
  await expectTheme(id, `${label} 点击后`);
  // 清掉首帧缓存再刷新：仍能从服务端 setting.theme 恢复，证明不是 localStorage 假象
  await page.evaluate(() => localStorage.removeItem('study-journal-theme'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await expectTheme(id, `${label} 清缓存刷新后`);
}

await login();
await page.goto(`${W}/settings`, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await expectTheme(initialTheme, '种子初始主题');
await chooseAndVerify('格纸 · 米白', 'notebook');
await chooseAndVerify('石墨 · 深色', 'graphite');

// P2 外壳探针：桌面 Rail/顶栏/快捷键；手机页头/底部 Tab。
const shell = await page.evaluate(() => {
  const rail = document.querySelector('.ga-rail');
  const active = document.querySelector('.ga-rail .ga-ri.on');
  const top = document.querySelector('.ga-topbar');
  const kbd = document.querySelector('.ga-kbd');
  const tab = document.querySelector('.ga-tabbar');
  const cs = (el) => (el ? getComputedStyle(el) : null);
  return {
    railDisplay: cs(rail)?.display ?? '',
    railWidth: rail ? Math.round(rail.getBoundingClientRect().width) : 0,
    activeLabel: active?.getAttribute('aria-label') ?? '',
    activeBg: active ? getComputedStyle(active).backgroundColor : '',
    activeShadow: active ? getComputedStyle(active).boxShadow : '',
    crumb: document.querySelector('.ga-crumb')?.textContent ?? '',
    topVisible: top ? getComputedStyle(top).display !== 'none' : false,
    kbdWidth: kbd ? Math.round(kbd.getBoundingClientRect().width) : 0,
    tabDisplay: cs(tab)?.display ?? '',
  };
});
if (shell.railDisplay !== 'flex' || shell.railWidth !== 64) errs.push(`graphite 桌面 Rail=${shell.railDisplay}/${shell.railWidth}px，期望 flex/64px`);
if (shell.activeLabel !== '设置') errs.push(`graphite Rail 激活项=${shell.activeLabel}，期望 设置`);
if (!shell.activeShadow.includes('255, 106, 43')) errs.push(`graphite Rail 激活橙色内阴影缺失：${shell.activeShadow}`);
if (!shell.topVisible || !shell.crumb.includes('JOURNAL /')) errs.push(`graphite 顶栏 crumb 异常：${shell.crumb}`);
if (shell.kbdWidth !== 300) errs.push(`graphite 顶栏搜索框宽=${shell.kbdWidth}px，期望 300px`);
if (shell.tabDisplay !== 'none') errs.push(`graphite 桌面底部 Tab 应隐藏，实际 ${shell.tabDisplay}`);

await page.keyboard.press('Control+K');
await page.waitForTimeout(500);
if (!page.url().includes('/search')) errs.push(`⌘K/Ctrl+K 未进入搜索：${page.url()}`);

const d = new Date();
const p2 = (n) => String(n).padStart(2, '0');
const today = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

// P3 结构探针：今日三卡/40 格/本周 7 柱/26 周热力；日历 4 KPI/118px 格/今天橙边/未来虚线。
await page.goto(`${W}/day/${today}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
const todayStructure = await page.evaluate(() => ({
  countdown: !!document.querySelector('.ga-countdown'),
  ticks: document.querySelectorAll('.ga-ticks span').length,
  ring: !!document.querySelector('.ga-today-ring svg'),
  weekBars: document.querySelectorAll('.ga-weekbars .col').length,
  learnCard: !!document.querySelector('.ga-learn-card'),
  todoCard: !!document.querySelector('.ga-todo-card'),
  goalsCard: !!document.querySelector('.ga-goals-card'),
  heatCells: document.querySelectorAll('.ga-heat a, .ga-heat i').length,
}));
if (!todayStructure.countdown || todayStructure.ticks !== 40) errs.push(`P3 今日倒计时/刻度异常：${JSON.stringify(todayStructure)}`);
if (!todayStructure.ring || todayStructure.weekBars !== 7) errs.push(`P3 今日环/本周柱异常：${JSON.stringify(todayStructure)}`);
if (!todayStructure.learnCard || !todayStructure.todoCard || !todayStructure.goalsCard) errs.push(`P3 今日第二行卡片缺失：${JSON.stringify(todayStructure)}`);
if (todayStructure.heatCells !== 26 * 7) errs.push(`P3 26 周热力格=${todayStructure.heatCells}，期望 ${26 * 7}`);

await page.goto(`${W}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
const calendarStructure = await page.evaluate(() => {
  const first = document.querySelector('.ga-cell');
  const todayCell = document.querySelector('.ga-cell.today');
  const future = document.querySelector('.ga-cell.future');
  return {
    kpis: document.querySelectorAll('.ga-kpi').length,
    cells: document.querySelectorAll('.ga-cell').length,
    cellHeight: first ? Math.round(first.getBoundingClientRect().height) : 0,
    todayBorder: todayCell ? getComputedStyle(todayCell).borderColor : '',
    futureStyle: future ? getComputedStyle(future).borderStyle : '',
    legend: document.querySelectorAll('.ga-cal-foot .states span').length,
  };
});
if (calendarStructure.kpis !== 4) errs.push(`P3 日历 KPI=${calendarStructure.kpis}，期望 4`);
if (calendarStructure.cells < 28 || calendarStructure.cellHeight !== 118) errs.push(`P3 日历格异常：${JSON.stringify(calendarStructure)}`);
if (!calendarStructure.todayBorder.includes('255, 106, 43')) errs.push(`P3 今天橙边缺失：${calendarStructure.todayBorder}`);
if (!calendarStructure.futureStyle.includes('dashed')) errs.push(`P3 未来虚线格缺失：${calendarStructure.futureStyle}`);
if (calendarStructure.legend < 1) errs.push(`P3 日历底部图例缺失：${JSON.stringify(calendarStructure)}`);

// P4 结构探针：计划完成度横幅/目标卡/三统计块/子任务；目标详情 5 指标格/打卡日历/每周进度。
await page.goto(`${W}/plan`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
const planStructure = await page.evaluate(() => ({
  hero: !!document.querySelector('.ga-planhero'),
  ring: !!document.querySelector('.ga-planhero svg'),
  cards: document.querySelectorAll('.ga-goalcard').length,
  ministats: document.querySelectorAll('.ga-ministats').length,
  checklistTasks: document.querySelectorAll('.ga-checktasks .nb-todo').length,
}));
if (!planStructure.hero || !planStructure.ring || planStructure.cards < 1) errs.push(`P4 计划页结构异常：${JSON.stringify(planStructure)}`);
if (planStructure.ministats < 1 || planStructure.checklistTasks < 1) errs.push(`P4 COUNT 统计块/CHECKLIST 子任务缺失：${JSON.stringify(planStructure)}`);
if (GOAL) {
  await page.goto(`${W}/plan/${GOAL}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  const goalStructure = await page.evaluate(() => ({
    metrics: document.querySelectorAll('.ga-goalmetrics .metric').length,
    ring: !!document.querySelector('.ga-goalmetrics svg'),
    checkCells: document.querySelectorAll('.ga-checkcal .cell').length,
    weekRows: document.querySelectorAll('.ga-weekprogress .row').length,
  }));
  if (goalStructure.metrics !== 5 || !goalStructure.ring) errs.push(`P4 目标详情 5 指标格异常：${JSON.stringify(goalStructure)}`);
  if (goalStructure.checkCells < 28) errs.push(`P4 打卡日历格=${goalStructure.checkCells}，期望 >=28`);
  if (goalStructure.weekRows < 1) errs.push(`P4 每周进度缺失：${JSON.stringify(goalStructure)}`);
}

// P5 结构探针：统计/时光/年度/搜索/设置的 A 信息结构。
await page.goto(`${W}/stats`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
const statsStructure = await page.evaluate(() => ({
  kpis: document.querySelectorAll('.ga-stats-kpis .ga-kpi').length,
  dailyBars: document.querySelectorAll('.ga-dailybars button').length,
  distRows: document.querySelectorAll('.ga-distrow').length,
  stateRows: document.querySelectorAll('.ga-staterow').length,
}));
if (statsStructure.kpis !== 4 || statsStructure.dailyBars < 28 || statsStructure.distRows < 1 || statsStructure.stateRows < 1) errs.push(`P5 统计结构异常：${JSON.stringify(statsStructure)}`);

await page.goto(`${W}/memory`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
const memoryStructure = await page.evaluate(() => ({
  months: document.querySelectorAll('.ga-monthindex button').length,
  items: document.querySelectorAll('.ga-timeitem').length,
  dots: document.querySelectorAll('.ga-timeitem .dot').length,
}));
if (memoryStructure.months < 1 || memoryStructure.items < 1 || memoryStructure.dots !== memoryStructure.items) errs.push(`P5 时光结构异常：${JSON.stringify(memoryStructure)}`);

await page.goto(`${W}/annual`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
const annualStructure = await page.evaluate(() => ({
  kpis: document.querySelectorAll('.ga-annual-page .ga-kpi').length,
  heat: document.querySelectorAll('.ga-yeargrid i').length,
  monthBars: document.querySelectorAll('.ga-monthbars .bars button').length,
  subjects: document.querySelectorAll('.ga-annualgrid .ga-distrow').length,
}));
if (annualStructure.kpis !== 4 || annualStructure.heat < 360 || annualStructure.monthBars !== 12 || annualStructure.subjects < 1) errs.push(`P5 年度结构异常：${JSON.stringify(annualStructure)}`);

await page.goto(`${W}/search`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.locator('.ga-searchbox input').fill('B+');
await page.waitForTimeout(900);
const searchStructure = await page.evaluate(() => ({
  box: !!document.querySelector('.ga-searchbox'),
  chips: document.querySelectorAll('.ga-searchchips button').length,
  rows: document.querySelectorAll('.ga-hitrow').length,
  marks: document.querySelectorAll('.ga-hitrow mark').length,
}));
if (!searchStructure.box || searchStructure.chips !== 3 || searchStructure.rows < 1 || searchStructure.marks < 1) errs.push(`P5 搜索结构异常：${JSON.stringify(searchStructure)}`);

await page.goto(`${W}/settings`, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
const settingsRows = await page.locator('.ga-settings-page .nb-set-row').count();
if (settingsRows < 6) errs.push(`P5 设置卡片行=${settingsRows}，期望 >=6`);

// P6 交互冒烟：在一次性临时库中真实走一遍关键写入链路（结构截图已完成，不影响报告）。
try {
  // 新增/编辑学习记录
  await page.goto(`${W}/day/${today}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await page.getByText(/\+ 记一条|\+ 补一条/).first().click();
  let dlg = page.locator('[role=dialog][aria-label="补一条学习"]').last();
  await dlg.locator('.nb-chip').first().click();
  await dlg.locator('input[placeholder="留空则用科目名"]').fill('交互冒烟学习');
  await dlg.getByRole('button', { name: '记下', exact: true }).click();
  await page.waitForTimeout(1200);
  if (!(await page.locator('.ga-learn-card').textContent())?.includes('交互冒烟学习')) errs.push('P6 新增学习记录未出现在今日卡');

  await page.locator('.ga-rowtext', { hasText: '交互冒烟学习' }).first().click();
  dlg = page.locator('[role=dialog][aria-label="编辑学习记录"]').last();
  await dlg.locator('input[placeholder="留空则用科目名"]').fill('交互冒烟学习·改');
  await dlg.getByRole('button', { name: '保存', exact: true }).click();
  await page.waitForTimeout(1200);
  if (!(await page.locator('.ga-learn-card').textContent())?.includes('交互冒烟学习·改')) errs.push('P6 编辑学习记录未生效');

  // 新建 COUNT 目标 → 今日打卡 → 取消打卡 → 结转 → 删除
  await page.goto(`${W}/plan`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await page.getByText(/\+ 新建目标|\+ 新目标/).first().click();
  dlg = page.locator('[role=dialog][aria-label="立一个月目标"]').last();
  await dlg.locator('input.nb-field').first().fill('交互冒烟目标');
  await dlg.getByRole('button', { name: '立下', exact: true }).click();
  await page.waitForTimeout(1500);
  if (!page.url().includes('/plan/') || !(await page.locator('h1').textContent())?.includes('交互冒烟目标')) errs.push(`P6 新建目标后未进入详情：${page.url()}`);

  await page.locator('.ga-goalhead button.primary').click();
  dlg = page.locator('[role=dialog][aria-label="记下完成"]').last();
  await dlg.locator('input.nb-field.num').first().fill('3');
  await dlg.getByRole('button', { name: '完成', exact: true }).click();
  await page.waitForTimeout(1300);
  const doneAfterCheckin = await page.locator('.ga-checkcal .cell.today').evaluate((el) => el.classList.contains('done'));
  if (!doneAfterCheckin) errs.push('P6 COUNT 今日打卡后 today 格未标记 done');

  await page.locator('.ga-checkcal .cell.today').click();
  const confirm = page.locator('[role=dialog][aria-label="取消打卡"]').last();
  await confirm.getByRole('button', { name: '取消打卡', exact: true }).click();
  await page.waitForTimeout(1200);
  const doneAfterCancel = await page.locator('.ga-checkcal .cell.today').evaluate((el) => el.classList.contains('done'));
  if (doneAfterCancel) errs.push('P6 COUNT 取消打卡后 today 格仍为 done');

  const beforeCarryUrl = page.url();
  await page.getByRole('button', { name: '结转下月', exact: true }).click();
  await page.waitForTimeout(1500);
  if (page.url() === beforeCarryUrl || !page.url().includes('/plan/')) errs.push('P6 结转下月未进入新目标详情');
  await page.locator('button[aria-label="删除目标"]').click();
  const delConfirm = page.locator('[role=dialog][aria-label="删除目标"]').last();
  await delConfirm.getByRole('button', { name: '删除', exact: true }).click();
  await page.waitForTimeout(1400);
  if (!page.url().endsWith('/plan')) errs.push(`P6 删除目标后未回到计划页：${page.url()}`);

  // CHECKLIST 子任务完成/取消（无论种子首项初始状态如何，都双向翻转一次）
  await page.goto(`${W}/plan`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.locator('.ga-goalcard.checklist .ga-goaltop a').first().click();
  await page.waitForTimeout(1000);
  const box = page.locator('.ga-taskrow .nb-box').first();
  const initiallyDone = await box.evaluate((el) => el.classList.contains('on'));
  await page.locator('.ga-taskrow .nb-taskcheck').first().click();
  if (!initiallyDone) {
    dlg = page.locator('[role=dialog][aria-label="记下完成"]').last();
    await dlg.getByRole('button', { name: '完成', exact: true }).click();
  }
  await page.waitForTimeout(1200);
  const flipped = await box.evaluate((el) => el.classList.contains('on'));
  if (flipped === initiallyDone) errs.push('P6 子任务首次翻转未生效');
  await page.locator('.ga-taskrow .nb-taskcheck').first().click();
  if (!flipped) {
    dlg = page.locator('[role=dialog][aria-label="记下完成"]').last();
    await dlg.getByRole('button', { name: '完成', exact: true }).click();
  }
  await page.waitForTimeout(1200);
  const restored = await box.evaluate((el) => el.classList.contains('on'));
  if (restored !== initiallyDone) errs.push('P6 子任务反向翻转未生效');
} catch (err) {
  errs.push(`P6 交互冒烟异常：${err instanceof Error ? err.message : String(err)}`);
}

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${W}/day/${today}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
const mobile = await page.evaluate(() => {
  const rail = document.querySelector('.ga-rail');
  const head = document.querySelector('.ga-mhead');
  const tab = document.querySelector('.ga-tabbar');
  const active = document.querySelector('.ga-tabbar a.on');
  return {
    railDisplay: rail ? getComputedStyle(rail).display : '',
    headDisplay: head ? getComputedStyle(head).display : '',
    tabDisplay: tab ? getComputedStyle(tab).display : '',
    tabCount: document.querySelectorAll('.ga-tabbar a').length,
    tabHeight: tab ? Math.round(tab.getBoundingClientRect().height) : 0,
    activeText: active?.textContent ?? '',
    activeColor: active ? getComputedStyle(active).color : '',
  };
});
if (mobile.railDisplay !== 'none') errs.push(`graphite 手机 Rail 应隐藏，实际 ${mobile.railDisplay}`);
if (mobile.headDisplay !== 'flex') errs.push(`graphite 手机页头 display=${mobile.headDisplay}，期望 flex`);
if (mobile.tabDisplay !== 'flex' || mobile.tabCount !== 5) errs.push(`graphite 手机 Tab=${mobile.tabDisplay}/${mobile.tabCount} 项，期望 flex/5`);
if (mobile.tabHeight !== 78) errs.push(`graphite 手机 Tab 高=${mobile.tabHeight}px，期望 78px`);
if (!mobile.activeText.includes('今日')) errs.push(`graphite 手机 Tab 激活=${mobile.activeText}，期望 今日`);
if (!mobile.activeColor.includes('255, 106, 43')) errs.push(`graphite 手机 Tab 激活色=${mobile.activeColor}，期望橙色`);

await browser.close();
if (errs.length) {
  console.error(`theme-probe 失败 ${errs.length} 条：\n${errs.join('\n')}`);
  process.exit(1);
}
console.log('theme-probe ✓ 主题链路 / 桌面 Rail / 快捷键 / P3 今日日历 / P4 计划目标 / P5 页面结构 / P6 交互 / 手机 Tab');
