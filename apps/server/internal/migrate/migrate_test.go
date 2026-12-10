package migrate

import (
	"database/sql"
	"path/filepath"
	"testing"
	"testing/fstest"

	"journal/db/migrations"
	internaldb "journal/internal/db"
)

func openTempDB(t *testing.T) *sql.DB {
	t.Helper()
	sqlDB, err := internaldb.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { sqlDB.Close() })
	return sqlDB
}

func userVersion(t *testing.T, sqlDB *sql.DB) int {
	t.Helper()
	var v int
	if err := sqlDB.QueryRow("PRAGMA user_version").Scan(&v); err != nil {
		t.Fatalf("read user_version: %v", err)
	}
	return v
}

func TestUpAppliesBundledMigrationsIdempotently(t *testing.T) {
	sqlDB := openTempDB(t)

	if err := Up(sqlDB, migrations.FS); err != nil {
		t.Fatalf("first Up: %v", err)
	}
	if err := Up(sqlDB, migrations.FS); err != nil {
		t.Fatalf("second Up: %v", err)
	}
	if got := userVersion(t, sqlDB); got != 3 {
		t.Fatalf("user_version = %d, want 3", got)
	}

	for _, table := range []string{
		"user", "session", "setting",
		"subject", "state", "day", "entry", "goal", "goal_task", "goal_checkin",
		"focus_session", "score",
	} {
		var name string
		err := sqlDB.QueryRow(
			"SELECT name FROM sqlite_master WHERE type='table' AND name=?", table,
		).Scan(&name)
		if err != nil {
			t.Fatalf("table %s missing: %v", table, err)
		}
	}

	// 基础表可写（user_id 外键 + setting 默认值）
	if _, err := sqlDB.Exec(
		"INSERT INTO user (id, username, password_hash, created_at) VALUES ('u1','alice','h',1)",
	); err != nil {
		t.Fatalf("insert user: %v", err)
	}
	if _, err := sqlDB.Exec(
		"INSERT INTO setting (user_id, updated_at) VALUES ('u1', 1)",
	); err != nil {
		t.Fatalf("insert setting: %v", err)
	}
	var theme string
	if err := sqlDB.QueryRow("SELECT theme FROM setting WHERE user_id='u1'").Scan(&theme); err != nil {
		t.Fatalf("read setting: %v", err)
	}
	if theme != "notebook" {
		t.Fatalf("theme = %q, want notebook", theme)
	}
}

// 0003：历史默认 graphite 在 M6 期间实际显示为 notebook，迁移时必须保持这个用户可见结果；
// 已显式选择的主题（如 notebook-dark）不能被覆盖。
func TestThemeMigrationKeepsVisibleNotebookDefault(t *testing.T) {
	sqlDB := openTempDB(t)
	one, err := migrations.FS.ReadFile("0001_init.sql")
	if err != nil {
		t.Fatalf("read 0001: %v", err)
	}
	two, err := migrations.FS.ReadFile("0002_v3.sql")
	if err != nil {
		t.Fatalf("read 0002: %v", err)
	}
	partial := fstest.MapFS{
		"0001_init.sql": {Data: one},
		"0002_v3.sql":   {Data: two},
	}
	if err := Up(sqlDB, partial); err != nil {
		t.Fatalf("Up to v2: %v", err)
	}
	if _, err := sqlDB.Exec(
		"INSERT INTO user (id, username, password_hash, created_at) VALUES ('u1','alice','h',1),('u2','bob','h',1)",
	); err != nil {
		t.Fatalf("insert users: %v", err)
	}
	if _, err := sqlDB.Exec("INSERT INTO setting (user_id, updated_at) VALUES ('u1', 1)"); err != nil {
		t.Fatalf("insert legacy default setting: %v", err)
	}
	if _, err := sqlDB.Exec(
		"INSERT INTO setting (user_id, theme, updated_at) VALUES ('u2', 'notebook-dark', 1)",
	); err != nil {
		t.Fatalf("insert explicit dark setting: %v", err)
	}

	if err := Up(sqlDB, migrations.FS); err != nil {
		t.Fatalf("Up to v3: %v", err)
	}
	themes := map[string]string{}
	rows, err := sqlDB.Query("SELECT user_id, theme FROM setting ORDER BY user_id")
	if err != nil {
		t.Fatalf("read settings: %v", err)
	}
	defer rows.Close()
	for rows.Next() {
		var uid, theme string
		if err := rows.Scan(&uid, &theme); err != nil {
			t.Fatalf("scan setting: %v", err)
		}
		themes[uid] = theme
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("iterate settings: %v", err)
	}
	if themes["u1"] != "notebook" {
		t.Fatalf("legacy default theme = %q, want notebook", themes["u1"])
	}
	if themes["u2"] != "notebook-dark" {
		t.Fatalf("explicit theme = %q, want notebook-dark", themes["u2"])
	}
}

// M2-1 验收：外键生效——孤儿 entry（不存在的 subject_id）必须插入失败。
func TestForeignKeysRejectOrphans(t *testing.T) {
	sqlDB := openTempDB(t)
	if err := Up(sqlDB, migrations.FS); err != nil {
		t.Fatalf("Up: %v", err)
	}
	if _, err := sqlDB.Exec(
		"INSERT INTO user (id, username, password_hash, created_at) VALUES ('u1','alice','h',1)",
	); err != nil {
		t.Fatalf("insert user: %v", err)
	}
	if _, err := sqlDB.Exec(
		`INSERT INTO entry (id, user_id, date, subject_id, title, duration_min, created_at, updated_at)
		 VALUES ('e1','u1','2026-11-15','no-such-subject','t',30,1,1)`,
	); err == nil {
		t.Fatal("orphan entry insert should fail (foreign_keys=ON)")
	}
	// day.state_id 同样受约束
	if _, err := sqlDB.Exec(
		`INSERT INTO day (user_id, date, state_id, created_at, updated_at)
		 VALUES ('u1','2026-11-15','no-such-state',1,1)`,
	); err == nil {
		t.Fatal("orphan day.state_id insert should fail")
	}
}

func TestUpAppliesInOrderAndSkipsApplied(t *testing.T) {
	fsys := fstest.MapFS{
		"0002_b.sql": {Data: []byte("CREATE TABLE t_b (id TEXT);")},
		"0001_a.sql": {Data: []byte("CREATE TABLE t_a (id TEXT);")},
		"notes.txt":  {Data: []byte("not sql")},
	}
	sqlDB := openTempDB(t)

	if err := Up(sqlDB, fsys); err != nil {
		t.Fatalf("Up: %v", err)
	}
	if got := userVersion(t, sqlDB); got != 2 {
		t.Fatalf("user_version = %d, want 2", got)
	}
	for _, table := range []string{"t_a", "t_b"} {
		var name string
		if err := sqlDB.QueryRow(
			"SELECT name FROM sqlite_master WHERE type='table' AND name=?", table,
		).Scan(&name); err != nil {
			t.Fatalf("table %s missing: %v", table, err)
		}
	}
	// 幂等：再跑不报错、版本不变
	if err := Up(sqlDB, fsys); err != nil {
		t.Fatalf("second Up: %v", err)
	}
	if got := userVersion(t, sqlDB); got != 2 {
		t.Fatalf("user_version after rerun = %d, want 2", got)
	}
}

func TestUpRollsBackFailedMigration(t *testing.T) {
	fsys := fstest.MapFS{
		"0001_bad.sql": {Data: []byte("CREATE TABLE ok_table (id TEXT); THIS IS NOT SQL;")},
	}
	sqlDB := openTempDB(t)

	if err := Up(sqlDB, fsys); err == nil {
		t.Fatal("expected error for bad migration")
	}
	if got := userVersion(t, sqlDB); got != 0 {
		t.Fatalf("user_version = %d after failed migration, want 0", got)
	}
	var name string
	if err := sqlDB.QueryRow(
		"SELECT name FROM sqlite_master WHERE type='table' AND name='ok_table'",
	).Scan(&name); err == nil {
		t.Fatal("failed migration left table behind; want rollback")
	}
}
