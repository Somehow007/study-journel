# 12-01-completion-input-note-lines — 完成弹层数字输入与感想横线纸边界修复

## 问题 / 目标

owner 实用后反馈两个痛点：

1. 「记下完成」弹层里的数字输入（完成数量、时长 h/m）在 `onChange` 中立即 `parseInt(...) || 默认值` 并 clamp，导致无法把预填数字清空；想输入一位数必须先绕开被强制回填的值。目标：输入过程允许为空，提交时再做必填/范围校验并提示。
2. 感想输入使用 `.nb-note` 横线纸样式，但内容到约三行后下划线视觉消失/错位，缺少边界处理。目标：多行输入时横线持续、对齐，溢出滚动或增高行为明确。

同类强制锁定数字输入也存在于 `LearningFormModal`（时长 h/m）与 `GoalFormModal`（目标数量），属于同一输入关注点，一并修复。

## 消费点（命中 AGENTS §2 时必填）

- 未命中数据模型 / 鉴权 / 契约 / 部署 / 依赖变更；`journal-b.css` 属组件层样式，不改主题 token 与 `index.css` 别名。
- 影响面初判：`apps/web/src/components/GoalCompleteSheet.tsx`、`apps/web/src/components/LearningFormModal.tsx`、`apps/web/src/components/GoalFormModal.tsx`、`apps/web/src/lib/numberInput.ts`、`apps/web/src/lib/numberInput.test.ts`、`apps/web/src/styles/journal-b.css`。

## 方案

1. 数字输入本地状态改为字符串，输入阶段不强制回填；提交时统一解析、校验并提示。
2. 必填数量为空或 `<1` 时拒绝提交并提示；可选时长空值按 0 处理，勾选同步学习条目且总时长 `<1` 时沿用现有提示；时长字段的 0 分量用空值 + placeholder 表达，避免无谓预填。
3. 检查 `.nb-note` 在 textarea 滚动/多行时的背景附着与高度约束，做最小 CSS 修复，保证三行及以上横线仍存在且不错乱。
4. 用 Playwright 交互探针验证：数字可清空、可直接输入一位数、空必填提交有错误提示、感想三行以上仍有下划线；再跑 `./scripts/verify.sh` 与视觉截图检查。

## 验收

- `./scripts/verify.sh`
- 完成弹层/学习记录弹层交互探针通过；1440 与 390 截图检查无 pageerror、无横向溢出。

## Resolution

2026-12-01 完成。

- 数字输入：`GoalCompleteSheet`（完成数量、时长 h/m）、`LearningFormModal`（时长 h/m）、`GoalFormModal`（目标数量）统一改为受控字符串 + `parseIntegerInput` 提交时解析；输入过程可清空，数量/时长按服务端边界校验并在表单内提示。完成弹层时长为可选，0 分量默认空白 + `placeholder="0"`；学习记录小时 0 同样空白，分钟仍默认 30。为避开 `type=number` 原生约束抢先拦截自定义提示，输入改 `type="text" inputMode="numeric"`。
- 感想横线纸：`.nb-note-input` 高度改为 90px（30px 行高 × 3），`textarea.nb-note` 使用 `background-attachment: local`；三行刚好完整显示，超过三行滚动时横线跟随内容不错位。
- 验证：`pnpm -F web test` 57/57；Playwright 交互探针两轮通过（清空/一位数/空必填提醒/范围与整数校验/真实保存 5 题与 5 分钟/零 pageerror）；长段自动换行到 5 行截图确认横线仍对齐；完成弹层 1440/390 截图确认错误提示与三行横线；`./scripts/visual.sh today,learn-form,goal-form` 零 pageerror、零横向溢出并目检；`./scripts/verify.sh` 全绿。
- 验证附发现（独立小修）：`TestSearchStreakStats` 在每月 1 日失败，因为条目造在昨天却查今天所在月；已把 stats 查询 period 改为 entry 所在的昨天月份。

## 走查补记（2026-12-01）

owner 要求「走查一下」后，在一次性临时库 + 概念稿同款种子上补做专项走查：

- 覆盖完成弹层全部消费点：今日页 COUNT/TASK、计划页 TASK、目标详情 COUNT 盖章编辑与 CHECKLIST 任务；同时覆盖学习记录新增/编辑、目标新建/编辑、日记长文滚动与时光页静态横线纸回归。
- 专项探针 64 项断言全过、零 pageerror：数量/小时/分钟可清空；空必填、小数、0/超上限、超过 24h、勾选同步但无时长均表单内拒绝且不发写请求；清空后直接输入一位数可真实保存；COUNT `createEntry` 生成 5 分钟条目、TASK 生成 7 分钟条目；编辑 60 分钟记录显示 `1h/空 m`，编辑 150 分钟记录显示 `2h/30m`；目标新建/编辑一位数均可保存。
- 横线纸：三行实测 `clientHeight=90 / scrollHeight=90`；手动五行 `scrollHeight=150 / scrollTop=60`；移动端长段自动换行 `scrollHeight=120 / scrollTop=30`；均为 30px 整数倍且 `background-attachment: local`。已逐张目检桌面三行/五行滚动、移动端亮暗、小屏 390×667 与 360×740、自动换行、日记长文滚动截图，横线跟随内容且第三行底线完整；无横向溢出。
- `visual.sh today,plan,goal,learn-form,goal-form` 零 pageerror / 零横向溢出，并目检 learn-form/goal-form 桌面与手机截图。
- 走查新发现 1 个边界并已修：`type="text"` 后 `Number()` 会把 `1e2` 当 100、`0x10` 当 16、`0b10` 当 2。`parseIntegerInput` 已改为只接受十进制整数字符串，补 3 条单测；UI 复验三种输入均提示「完成数量需为 1–100000 的整数」且不发请求。修复 commit：`f186138`。
- 走查后 `./scripts/verify.sh` 全绿。仍未 push、未部署。

## 部署方案（2026-12-01）

owner 明确要求「如果没问题部署上线」。本次上线只发布前端产物，原因与边界如下：

- 待发布 commit：`263fe26`、`82f9b44`、`ce6860a`、`1e8f48f`、`f186138`、`e238dea`。运行时代码变化仅在 `apps/web`；`apps/server/internal/httpapi/journal_test.go` 是测试 flake 修复，不改变服务端二进制行为。
- 无数据模型、迁移、API 契约、鉴权、nginx、systemd、依赖变更；不重启 `journal.service`，不写生产业务数据。
- 部署方式：先 `git push origin main` 保持远端一致，再用 owner 预设的 SSH 目标执行 `JOURNAL_SERVER=<目标> ./deploy/deploy.sh --skip-go`；SSH 目标按约定不写入仓库/文档。
- 备份/回滚：`deploy.sh --skip-go` 推前端前自动打包 `/var/www/journal` 为 `/var/www/journal.bak-<ts>.tar.gz`；若冒烟失败，按 `deploy/CUTOVER.md` R3 还原最新 tar 包并恢复 owner/权限。因不动后端与数据库，无需数据库回滚。
- 上线前检查：工作区只剩 owner 既有未提交文件；`./scripts/verify.sh` 已全绿；确认 6 个待 push commit 清单与上述一致。
- 上线后冒烟（均为只读）：服务器本地 `127.0.0.1:8090/api/health` 200；公网 `/journal/` 200；公网 `/journal/api/v1/auth/me` 未登录 401 JSON；服务器 `/var/www/journal` 静态产物中可见 `.nb-note-input` 90px 与 `background-attachment: local`；必要时抽查构建 JS 中十进制整数正则。
- 冒烟不写生产数据、不登录修改内容；若前端静态产物缺失或接口异常，立即停止并回滚前端 tar 包。

## 部署结果（2026-12-01）

已按上面方案上线，纯前端部署，未重启 Go 服务、未写生产业务数据。

- `git push origin main`：`34aa36a..e238dea`（6 个 commit）。
- `deploy.sh --skip-go` 成功：生产构建 `VITE_API_BASE=/journal/api`；产物 `index-Ckzy8RsK.js` + `index-C51F66Qj.css`；服务器 `/var/www/journal` 当前 4 个文件。推前自动备份旧前端为 `/var/www/journal.bak-20261201-200729.tar.gz`。
- 冒烟：`journal.service=active`；服务器本地 `127.0.0.1:8090/api/health` 返回 `{"code":"0","data":{"ok":true}}`；公网 `/journal/` 200；公网两个静态资产均 200；未登录 `/journal/api/v1/auth/me` 返回 401 `UNAUTHORIZED`。
- 产物核对：服务器 CSS 含 `.nb-note-input{height:90px;min-height:90px` 与 `textarea.nb-note{background-attachment:local`；公网 JS 含 `isSafeInteger`、十进制整数正则与中文校验文案。
- 未触发回滚；生产数据库未动。
