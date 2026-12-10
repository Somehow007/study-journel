# 12-10 M10：A 石墨主题落地（完整概念稿）

## 问题 / 目标

在 **B 格纸保持现状不被破坏** 的前提下，把 `design/concepts-v6` 中的 **A 石墨 Graphite** 实现为真正可选主题：设置页可选择、服务端 `setting.theme` 持久化、刷新保持；最终目标是完整概念稿口径（不是简单换色），包括 Rail 外壳、页面结构适配和 A 特色信息模块。

owner 已拍板（2026-12-10）：

1. 范围 = **完整 A 概念稿**。
2. 本轮 **先只做深色**（`graphite`）；`graphite-light` 后续单独补。
3. 历史默认 `theme='graphite'` 按最佳建议处理：**迁移为 `notebook`**，因为该值在当前线上实际显示为 B；A 只有用户显式选择后才启用。

不部署、不碰生产，除非 owner 后续明确要求。

## 关键事实 / 风险

- A 与 B 不只是 token 差异：B 是顶部导航 + 对开书页；A 是左侧 64px Rail + 顶部 crumb/search + 深色仪表盘卡片 + 高信息密度布局。
- 现有页面结构大量硬编码 `nb-book/nb-page/nb-gridbg`；A 需要主题条件外壳与页面结构适配，不能仅加 CSS 变量。
- `scripts/visual.sh` / `apps/web/scripts/visual/{seed,shot}.mjs` 目前写死 B：seed 固定 `theme:'notebook'`、对照图固定 `shots/b-notebook`；必须先参数化。
- `apps/server/db/migrations/0001_init.sql` 的 setting 默认是 `theme TEXT NOT NULL DEFAULT 'graphite'`；M6 前端把未知 `graphite` 回落为 `notebook`。若直接识别 `graphite`，历史未选主题用户会突然从 B 变 A，违反“B 不变”。
- `isThemeDark` 当前靠 `id.includes('dark')`；但 A 的深色 id 是 `graphite`，必须改为元数据/显式集合。
- 现有 `stateTextColor` 是 B 的极性红笔规则；A 需要按 SPEC-A 使用状态自身颜色/深色 token。
- A 浅色变体在 SPEC 中有 token，但概念截图均为深色；本轮不做浅色。

## 消费点（命中 AGENTS §2.2/2.3，已 rg 核对）

### 主题契约与首帧

- `apps/web/src/lib/theme.ts`：`ThemeId`、`THEME_REGISTRY`、`isThemeDark`、`resolveThemeId`、`applyTheme`、`pairedThemeId`。
- `apps/web/src/context/AppContext.tsx`：主题 state、服务端 settings 同步、setTheme/toggleTheme、storage 监听。
- `apps/web/index.html`：pre-paint 脚本白名单与 dark class。
- `apps/web/src/pages/Settings.tsx`：`THEME_PICKER_ITEMS` / `getThemeMeta`。
- `apps/web/src/index.css`：主题 css import、`.journal-sheet-panel` 等共享组件变量。

### 数据模型 / 迁移

- `apps/server/db/migrations/0001_init.sql`：历史默认值来源。
- 新增 `apps/server/db/migrations/0003_theme_default_notebook.sql`：新库默认改 `notebook`，存量默认 `graphite` 归正为 `notebook`。
- `apps/server/internal/migrate/migrate_test.go`：默认值断言需要同步。
- `docs/data-model.md`：`theme` 注释/默认值需要同步。

### 状态/颜色展示

- `apps/web/src/lib/stateUtils.ts`：`CONCEPT_STATE_PALETTES`、`conceptOf`、`stateToConfig`、`stateTextColor`。
- `stateTextColor` 消费方：`pages/Memory.tsx`、`pages/MonthView.tsx`、`pages/Stats.tsx`。

### 外壳与全局组件

- `apps/web/src/components/Layout.tsx`
- `apps/web/src/components/NotebookNav.tsx`（B 外壳保持）；新增/拆分 A 外壳组件。
- `apps/web/src/components/BottomNav.tsx`
- `apps/web/src/components/Sheet.tsx`、`components/ui/ConfirmDialog.tsx`、`components/QueryState.tsx`、各表单弹层。

### 页面

- `pages/TodayDetail.tsx`、`MonthView.tsx`、`PlanView.tsx`、`GoalDetail.tsx`、`Stats.tsx`、`Memory.tsx`、`AnnualReview.tsx`、`Search.tsx`、`Settings.tsx`、`components/LoginPage.tsx`
- 表单：`LearningFormModal.tsx`、`GoalFormModal.tsx`、`GoalCompleteSheet.tsx`、`StateEditModal.tsx`、`SubjectEditModal.tsx`、`PasswordEditModal.tsx`

### 视觉验收

- `scripts/visual.sh`
- `apps/web/scripts/visual/seed.mjs`
- `apps/web/scripts/visual/shot.mjs`
- 对照源：`design/concepts-v6/shots/a-graphite/`、`SPEC-A.md`

## 方案（分阶段；每期独立验证、独立提交）

### P0 任务卡 + 视觉验收基线

- 本 prd 建档。
- 参数化视觉脚本：`CONCEPT=a-graphite|b-notebook`、`THEME=...`、报告标题/目录按概念区分。
- 跑当前 B 基线截图，作为后续回归对照。

验收：`verify.sh` 绿；默认 `./scripts/visual.sh` 仍跑 B；A 参数能生成报告；亲自打开报告和关键截图检查。

### P1 主题契约 + 迁移 + token + 设置页可选

- 新增 `journal-graphite.css`（SPEC-A §1 深色 token）。
- 扩展 theme registry/cache/pre-paint；`graphite` 深色判断走显式元数据。
- 新增迁移：默认 `notebook`；存量 `graphite` → `notebook`。
- `stateUtils` 增加 A 状态调色板，状态文字色按主题分支。
- Settings 外观出现 A；视觉 seed 支持 A。

验收：选择 A 后 `data-theme="journal-graphite"`、刷新保持、服务端保存；computed style 抽查 SPEC 色值；B token 不变；迁移测试绿。

### P2 A 外壳 + 全局原子组件

- A 桌面：左侧 64px Rail + 顶部 crumb/search 样式；手机：石墨 Tab/页头。
- 新增 `journal-a.css`，只作用于 `[data-theme='journal-graphite']`。
- 全局原子换装：card/button/chip/input/checkbox/progress/modal/sheet/dialog/QueryState。
- 中间态允许仍是 B 页面结构 + A 皮肤。

验收：所有路由 A 下可打开可操作；1440/390 零 pageerror/零横向溢出；外壳符合 Rail/激活态；B 回归无误伤。

### P3 今日 + 日历

- 今日：倒计时卡 / 今日环 / 本周柱；学习记录 + 状态想法｜待办 + 月目标；近 26 周热力条。
- 日历：标题 + 4 KPI + 7 列大日历卡 + 底部图例说明。

验收：对照 `today/calendar` desktop+mobile 截图逐项目检；真实 API 数据；交互不退化；零 pageerror/零溢出。

### P4 计划 + 目标详情 + 表单

- 计划：完成度横幅、两列目标卡、COUNT 三统计块、CHECKLIST 子任务、结转虚线横幅。
- 目标详情：面包屑、5 指标格、打卡日历/每周进度/备注。
- `learn-form/goal-form/goal-complete` 按 A modal/sheet 规则换装。

验收：对照 `plan/goal/learn-form/goal-form` 截图；新建/编辑/打卡/子任务完成/取消/删除/结转交互不退化。

### P5 统计 + 时光 + 年度 + 搜索 + 设置 + 登录

- 统计：4 KPI、每日柱状图、学科分布、状态分布。
- 时光：左侧月份索引 + 右侧竖线时间轴。
- 年度：4 KPI、年度热力、月柱、学科分布。
- 搜索：大输入框、类型 chips、结果行、高亮。
- 设置：卡片式分节，左 240px 标题说明。
- 登录：无外壳居中卡片。

验收：对照 A 概念稿逐页检查；搜索过滤、导出导入、科目/状态管理、改密、退出登录不退化。

### P6 全量还原度评审 + B 回归 + 收尾

- 完整矩阵：A/B × 12 桌面页 × 手机重点页，1440/390。
- 逐张打开报告和实现截图目检；必修项修完再跑一轮。
- 更新 `docs/MAP.md`、`docs/roadmap.md`、本 prd、`.trellis/CHANGES.md`。

最终门槛：`./scripts/verify.sh` 全绿；视觉脚本全量零 pageerror/零横向溢出；A 全页面截图逐张看过；B 无意外回归；主题选择→服务端保存→刷新保持→首帧不闪错主题。

## 每阶段自检纪律

1. 每阶段完成后先跑 `./scripts/verify.sh`。
2. 再跑对应页面的视觉截图；至少看 1440 与 390。
3. 必须打开生成的 PNG/report 目检，不允许只看脚本输出。
4. 同时跑受影响页面的 B 回归截图，确认 B 不被误伤。
5. 偏差写进本 prd 进度日志；必修项修完才进入下一阶段。
6. 一次 commit 一个关注点；commit message 不写 Co-authored-by。

## 进度日志

- 2026-12-10 开工：owner 拍板完整 A 概念稿、先深色、历史默认迁移为 notebook；prd 建档。
- 2026-12-10 **P0 完成**：`visual.sh` 支持 `CONCEPT/THEME`（默认仍 B；A/C 可按概念推断主题），`seed.mjs` 主题 env 化，`shot.mjs` 对照目录与报告标题按概念区分；`./scripts/verify.sh` 绿；B 基线 `settings,today,calendar` 跑通（`/tmp/sj-visual.NY93z7/report.html`，零 pageerror/零横向溢出，已看 today-desktop/calendar-mobile）；A 参数冒烟 `CONCEPT=a-graphite ./scripts/visual.sh settings` 跑通并正确引用 A 对照图（当前实现仍是 B 回落，符合预期）。commit `31fb140`。
- 2026-12-10 **P1 完成**：主题契约加入 `graphite`（显式深色集合、首帧白名单、meta theme-color）；新增 SPEC-A 深色 token `journal-graphite.css`；迁移 `0003` 将新库默认改为 `notebook` 并把存量历史默认 `graphite` 归正为 `notebook`（显式 `notebook-dark` 不覆盖）；状态调色板按概念查表，内置态 solid/ink/tint/dark 使用 SPEC-A/B 精确值；Settings 出现「石墨 · 深色」。视觉脚本补 token/DOM 断言与 `theme-probe`（设置页点击 → 即时切换 → 清 localStorage 首帧缓存 → 刷新仍由服务端恢复）。验收：`verify.sh` 全绿；`CONCEPT=a-graphite ./scripts/visual.sh settings` 与 `today,calendar` 零 pageerror/零溢出，已目检 1440/390 PNG（A 当前为「B 结构+A token」中间态，符合 P1 预期）；B 同页面回归零报错并已目检无意外变化。另发现并修正 verify 的 sqlc 检查口径（只检查生成产物 `internal/db/`，允许新增迁移源文件），独立 commit `ac0835e`。
- 2026-12-10 **P2 完成**：新增 `GraphiteNav` 与 `journal-a.css`；A 桌面为 64px 图标 Rail（橙色 logo、激活项 card-2 底+左侧橙线）+ mono crumb 顶栏 + 300px ⌘K 搜索入口（Ctrl/⌘K 可进搜索），手机为页面 crumb/搜索/设置图标头 + 78px 图标底部 Tab。全局原子完成第一轮石墨化：paper→panel card、button/chip/input/checkbox/progress/modal/sheet/dialog/QueryState/日历与统计基础原子；页面结构仍是 B 中间态（符合本阶段预期）。验收：`verify.sh` 全绿；`CONCEPT=a-graphite ./scripts/visual.sh` 全量 19 组合零 pageerror/零横向溢出（`/tmp/sj-visual.t14dDy/report.html`），已目检 today/plan/settings/learn-form 桌面与 today/learn-form 手机；`theme-probe` 增加 Rail 宽/激活橙线/顶栏搜索框/快捷键/手机 Tab 高与激活色断言并通过；B `today,settings` 回归零报错且已目检无意外变化。已知留待后续：今日/日历/计划等页面结构仍是 B 映射，热力图色阶仍是按目标比例的墨色系，设置仍是单大卡片。
- 2026-12-10 **P3 完成**：今日页改为 A 三段式仪表盘——倒计时卡（40 格阶段刻度；`phaseStart` 缺失时诚实显示未设置，不虚构进度）、今日环（时长/目标+连续天数）、本周 7 柱，第二行学习记录+状态想法｜今日待办+月目标，底部真实 heatmap API 近 26 周热力（SPEC-A 绝对分钟分档 `--heat-*`）；手机端按概念稿改为倒计时 + 今日/连续双卡。日历页改为标题/月切换/回到今天 + 4 KPI + 7 列 118px 大日历格（待办数、大时长、目标进度条、状态点、今天橙边、未来虚线）+ 底部图例说明；390px 改紧凑格与今日小计卡。`TodayGoalsSection` 仅在 graphite 下使用月目标 `subjectName/color` 渲染右侧 tint 科目标签，B 路径保持原样。验收：`verify.sh` 全绿；`CONCEPT=a-graphite ./scripts/visual.sh today,calendar` 零 pageerror/零横向溢出（`/tmp/sj-visual.jeXGf8/report.html`），已逐张目检 today/calendar 的 1440/390 PNG 并对照概念稿；`theme-probe` 新增 P3 结构断言（40 刻度、7 柱、26×7 热力、4 KPI、118px、橙边、虚线、图例）并通过；B `./scripts/visual.sh today,calendar` 回归零报错（`/tmp/sj-visual.3RRSDp/report.html`），已目检桌面与手机无意外变化。commit `1ac0aaf`。
- 2026-12-10 **P4 完成**：计划页改为 A 仪表盘结构——标题/月切换/橙色新建目标、本月完成度圆环横幅（目标数/已达成/今日待办真实 today-goals 派生）、目标两列卡；COUNT 卡含大数值、连续进度条、建议每日/每周/剩余天数三统计块、节奏与打卡入口，CHECKLIST 卡含连续进度条与子任务勾选，结转虚线横幅保留。目标详情改为面包屑 + 标题操作行（编辑/结转/今日打卡/删除入口）+ 5 指标格（圆环值/剩余/剩余天数/计划日均/按剩余追赶橙色）+ 1.4fr:1fr 打卡日历与每周进度/备注；COUNT 日历格按数量蓝色加深、今天橙边、未来虚线，手机保留编辑/结转/删除并补底部今日打卡按钮。学习/目标表单沿用 A modal/sheet 原子并补科目 tint chips。视觉脚本兼容 A 文案入口，`theme-probe` 增加 P4 结构断言。验收：`verify.sh` 全绿；`CONCEPT=a-graphite ./scripts/visual.sh plan,goal,learn-form,goal-form` 零 pageerror/零溢出（`/tmp/sj-visual.x90RJ0/report.html`），已逐张目检 plan/goal/forms 的 1440/390 PNG 并对照概念稿；表单 tint 补强后复跑 forms（`/tmp/sj-visual.hvMLvq/report.html`）并目检；B 同页面回归零报错（`/tmp/sj-visual.28be0y/report.html`），已目检 plan/goal/learn-form 无意外变化。commit `763bfe0`。
- 2026-12-10 **P5 完成**：统计页改为 A 结构——月/年度分段与月切换、4 KPI（总时长/学习天数/日均/最常状态）、全宽每日柱图（达标橙/未达标灰/目标虚线/点柱进当天）、学科 stacked bar+连续条分布、状态横向分布；手机 2×2 KPI 并收紧图表标题。时光页改为左侧年度月份索引（真实记录天数，可切月）+ 竖线状态点时间轴卡（日期/星期/状态 pill/科目 tint tags/时长/想法摘要）。年度回顾改为 4 KPI + GitHub 式 7×全年热力（`--heat-*` 绝对分钟色阶）+ 12 月柱 + 年度学科分布。搜索改为大输入框（计数/ESC 清空）、类型 chips、单卡结果行与橙色关键词高亮。设置利用既有 SetRow 改为 A 卡片式「左说明右控件」分节；登录改为无外壳居中石墨卡。登录页未登录不能拉服务端 settings，主题以同浏览器退出后的 `study-journal-theme` 首帧缓存为准；视觉脚本因此预置缓存模拟真实退出场景。验收：`verify.sh` 全绿；`CONCEPT=a-graphite ./scripts/visual.sh stats,memory,annual,search,settings` 零 pageerror/零溢出且 `theme-probe` P5 结构断言通过（`/tmp/sj-visual.NQyaJo/report.html`），已逐张目检 stats/memory/annual/search/settings 桌面与 stats/memory/settings 手机；`CONCEPT=a-graphite ./scripts/visual.sh login,stats` 复验登录 A 卡与移动统计标题（`/tmp/sj-visual.uMbk2s/report.html`）并目检；B 同页面回归零报错（`/tmp/sj-visual.sHtBgv/report.html`），已目检 stats/memory/settings 无意外变化。过程中修复视觉脚本 Chromium close 偶发挂住导致报告不生成的问题，以及登录截图未预置主题缓存的问题。commits `a1fa500`、`7fe7671`、`0a9deff`、`59617bb`。
- 2026-12-10 **P6 完成 / 最终验收通过**：全量 A 矩阵跑完——桌面 login+calendar/today/plan/goal/memory/stats/annual/search/settings/learn-form/goal-form，手机 calendar/today/plan/goal/memory/stats/settings/learn-form，共 20 个组合；零 pageerror、零横向溢出，`theme-probe` 全绿（`/tmp/sj-visual.uhNzt7/report.html`）。B 同矩阵回归同样 20 组合零报错（`/tmp/sj-visual.uT7G1i/report.html`）。已将 A/B 桌面与手机截图制成 contact sheet 逐页复核（A：`/tmp/a-desktop-contact.jpg`、`/tmp/a-mobile-contact.jpg`；B：`/tmp/b-desktop-contact.jpg`、`/tmp/b-mobile-contact.jpg`），并结合 P3–P5 单图细检确认无必修视觉偏差；B 未见意外变化。`theme-probe` 增补 P6 交互冒烟并在一次性库通过（`/tmp/sj-visual.tcvEdg/report.html`）：新增/编辑学习记录，新建 COUNT 目标，今日打卡/取消打卡，结转下月，删除目标，CHECKLIST 子任务完成/取消双向翻转。最终门槛核对：`verify.sh` 全绿；主题选择→服务端保存→清缓存刷新恢复已由 probe 覆盖；A/B 全量截图零错误。接受偏差：概念稿假数据导致的数值/热力分布差异；memory/annual/search/settings/goal-form 等无手机概念稿的页面按 A 原子做单列适配；登录页未登录时无法读服务端 settings，只能按同浏览器主题缓存呈现（fresh browser 默认 B，符合首帧架构）。

## Resolution

A 石墨 Graphite 已按完整概念稿落地为可选主题：B 格纸默认与既有路径保持不变，`graphite` 在设置页可选并经服务端 `setting.theme` 持久化；A 拥有独立深色 token、桌面 Rail/顶栏、移动页头/底部 Tab，以及今日、日历、计划、目标详情、统计、时光、年度、搜索、设置、登录和关键表单的主题条件结构。2026-12-10 最终验收通过，未部署、未碰生产。后续方向：C 夜读 / graphite-light 若启动应另建任务；A 的移动端无概念稿页面可在真实使用后做一轮细节走查。
