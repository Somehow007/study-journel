-- 0003_theme_default_notebook：B 格纸是当前默认主题。
-- 0001 的历史默认 theme='graphite' 在 M6 期间从未真正显示为 A（前端按未知值回落 notebook），
-- 因此这里把存量 graphite 归正为 notebook，避免 A 主题实现后老用户被静默切换。
-- SQLite 不能 ALTER COLUMN 改默认值，重建 setting 表；setting 没有被其他表引用。

CREATE TABLE setting_new (
  user_id         TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  exam_name       TEXT NOT NULL DEFAULT '考研初试',
  exam_date       TEXT,
  phase_start     TEXT,
  daily_goal_min  INTEGER NOT NULL DEFAULT 360,
  week_starts_on  INTEGER NOT NULL DEFAULT 1,
  focus_min       INTEGER NOT NULL DEFAULT 50,
  break_min       INTEGER NOT NULL DEFAULT 10,
  theme           TEXT NOT NULL DEFAULT 'notebook',
  updated_at      INTEGER NOT NULL
);

INSERT INTO setting_new (
  user_id, exam_name, exam_date, phase_start, daily_goal_min,
  week_starts_on, focus_min, break_min, theme, updated_at
)
SELECT
  user_id, exam_name, exam_date, phase_start, daily_goal_min,
  week_starts_on, focus_min, break_min,
  CASE WHEN theme = 'graphite' THEN 'notebook' ELSE theme END,
  updated_at
FROM setting;

DROP TABLE setting;
ALTER TABLE setting_new RENAME TO setting;
