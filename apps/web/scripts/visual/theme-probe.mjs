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

await browser.close();
if (errs.length) {
  console.error(`theme-probe 失败 ${errs.length} 条：\n${errs.join('\n')}`);
  process.exit(1);
}
console.log('theme-probe ✓ 选择即时生效 / 清缓存刷新后服务端恢复');
