# 12-10-m10-graphite-deploy — M10 A 石墨主题上线

## 问题 / 目标

M10 A 石墨主题已在本地完整实现并验收，但尚未 push / 部署。owner 明确：要真实使用必须上线。目标是在不破坏现有 B 格纸默认体验和生产数据的前提下，把本地 `main` 的 M10 变更发布到生产。

本次上线不是新功能开发；重点是安全发布、迁移验证、可回滚。

## 消费点（命中 AGENTS §2：部署与生产、数据迁移、主题契约）

- `apps/server/db/migrations/0003_theme_default_notebook.sql`：重建 `setting` 表，把历史默认/存量 `graphite` 归正为 `notebook`，新默认主题为 `notebook`。
- `apps/server`：新二进制内嵌 0003 迁移，服务启动时自动执行；需要重启 `journal.service`。
- `apps/web`：新增石墨主题、A 外壳、页面结构与视觉脚本；生产构建必须继续使用 `VITE_API_BASE=/journal/api`。
- `deploy/deploy.sh`：全量部署会推送 Go 二进制、重装/重启 systemd 单元、备份并替换 `/var/www/journal`。
- 生产 SQLite：`/var/lib/journal/journal.db`；部署前必须有一致性快照。
- nginx：本次不改 nginx；既有 `/journal/` 静态与 `/journal/api/` 反代保持不变。
- SSH 目标按约定不写入仓库/文档。

## 上线前已确认的本地状态

- `main` 本地领先 `origin/main` 17 个 commit，全部属于 M10 A 石墨主题及其视觉验收配套。
- `./scripts/verify.sh` 已全绿；A/B 全量视觉矩阵和关键交互 probe 已在 M10 收尾时通过。
- 工作区存在 owner 既有未提交文件/目录，不属于本次上线，不纳入 commit。

## 方案

1. 上线任务 prd 先落盘并单独提交，保证部署纪律可追溯。
2. 本地最终跑 `./scripts/verify.sh`。
3. `git push origin main` 先同步待发布代码。
4. 生产只读预检：
   - `journal.service` active；
   - `127.0.0.1:8090/api/health` 正常；
   - 磁盘空间充足；
   - 记录当前 SQLite `user_version` 与 `setting.theme` 分布。
5. 部署前备份：
   - 用 `journal-server backup` 对 `/var/lib/journal/journal.db` 做 `VACUUM INTO` 一致性快照；
   - 备份当前 `/opt/journal/journal-server` / `import-mysite` 二进制；
   - `deploy.sh` 推送前端前自动备份 `/var/www/journal` tar 包。
6. 执行全量部署：本地交叉编译 Go + 生产构建 web，rsync 到服务器，重启 `journal.service`。
7. 部署后验证：
   - 服务 active、健康检查通过；
   - SQLite `user_version=3`；
   - `setting.theme` 新默认值为 `notebook`；
   - 存量历史 `graphite` 已归正为 `notebook`；
   - 公网 `/journal/` 200；
   - 公网未登录 `/journal/api/v1/auth/me` 返回 401 JSON；
   - 公网静态产物中可见 `journal-graphite` / 石墨主题标记。
8. 冒烟均为只读；不登录生产账号、不写生产业务数据。

## 风险与回滚

- 风险 1：0003 重建 `setting` 表。缓解：部署前 `VACUUM INTO` 快照；迁移本身在单事务内执行。
- 风险 2：服务重启导致秒级不可用。接受：这是单用户低流量应用，重启由 systemd 自动拉活。
- 风险 3：新前端异常。回滚：还原 `deploy.sh` 自动生成的 `/var/www/journal.bak-<ts>.tar.gz`。
- 风险 4：新 Go 二进制异常。回滚：恢复部署前备份的旧二进制并重启服务。0003 后的 schema 与旧二进制兼容（列结构不变，仅默认值与存量值归正）；必要时也可用 SQLite 快照整库回滚，但这会丢失备份后的新增数据，只有严重数据损坏时才考虑。
- 若部署脚本任何一步失败，立即停止，不继续进行手工补偿，先根据失败点恢复/排查。

## 验收

- push 成功，远端 `main` 与本地发布 commit 一致。
- 全量部署脚本成功结束。
- `journal.service=active`，本地与公网健康检查符合预期。
- `PRAGMA user_version=3`，`setting.theme` 默认值为 `notebook`，历史默认 `graphite` 未错误触发生效。
- 公网前端产物为本次构建，未登录 API 行为正常。
- 文档收尾：`docs/MAP.md`、`docs/roadmap.md`、`.trellis/CHANGES.md` 与本 prd Resolution 记录上线结果。
