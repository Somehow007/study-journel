// 主题链路探针：设置页点击 → data-theme 即时生效 → 清首帧缓存后刷新仍由服务端恢复。
// 只用于 visual.sh 的一次性临时库；不写真实数据。
import { chromium } from 'playwright';

const W = process.env.WEB ?? 'http://localhost:5176/journal';
const initialTheme = process.env.THEME ?? 'notebook';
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
console.log('theme-probe ✓ 主题链路 / 桌面 Rail / 快捷键 / 手机 Tab');
