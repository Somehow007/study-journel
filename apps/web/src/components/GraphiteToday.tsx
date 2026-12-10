import { Link } from 'react-router-dom';
import { useMemo } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useDayMarks, useHeatmap } from '../lib/queries';
import { addDays, daysBetween, examCountdown, todayLocal, weekStartOf } from '../lib/domain';
import { formatDuration, parseDate } from '../lib/dateUtils';
import { formatDurationHM } from './LearningRecordCard';
import MoodSelector from './MoodSelector';
import DiaryEditor from './DiaryEditor';
import TodayGoalsSection from './TodayGoalsSection';
import PaceText from './PaceText';
import GraphiteRing from './GraphiteRing';
import { Pressable } from './ui/Pressable';
import type { Entry, GoalSummary } from '../lib/types/api';

interface GraphiteTodayProps {
  date: string;
  stateId: string | null;
  entries: Entry[];
  diary: string;
  totalMin: number;
  streak: number;
  monthGoalsList: GoalSummary[];
  writeError: string | null;
  onOpenAdd: () => void;
  onEditEntry: (item: Entry) => void;
  onDeleteEntry: (id: string) => void;
  onStateSelect: (id: string | null) => void;
  onDiarySave: (text: string) => Promise<void>;
}

const HEAT_COLORS = ['var(--heat-0)', 'var(--heat-1)', 'var(--heat-2)', 'var(--heat-3)', 'var(--heat-4)'];
const WD_CN = ['日', '一', '二', '三', '四', '五', '六'];

function heatLevel(min: number): number {
  if (min <= 0) return 0;
  if (min < 120) return 1;
  if (min < 240) return 2;
  if (min < 360) return 3;
  return 4;
}

/** A 石墨今日页：倒计时/今日环/本周柱 + 学习记录+状态想法｜待办+月目标 + 26 周热力（SPEC-A §4 today） */
export default function GraphiteToday({
  date,
  stateId,
  entries,
  diary,
  totalMin,
  streak,
  monthGoalsList,
  writeError,
  onOpenAdd,
  onEditEntry,
  onDeleteEntry,
  onStateSelect,
  onDiarySave,
}: GraphiteTodayProps) {
  const { settings, dailyGoalMin } = useApp();
  const today = todayLocal();
  const goalMin = dailyGoalMin > 0 ? dailyGoalMin : 360;
  const weekStartsOn = settings?.weekStartsOn ?? 1;

  // 本周柱：查看日所在周；跨月时单独按周范围取 marks，避免月末缺数据
  const weekStart = weekStartOf(date, weekStartsOn);
  const weekEnd = addDays(weekStart, 6);
  const { data: weekMarks } = useDayMarks(weekStart, weekEnd, true);
  const week = useMemo(() => {
    const map = new Map((weekMarks ?? []).map((m) => [m.date, m.totalMin]));
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(weekStart, i);
      const dt = parseDate(d);
      return { date: d, label: WD_CN[dt.getDay()], min: map.get(d) ?? 0 };
    });
  }, [weekMarks, weekStart]);
  const weekTotal = week.reduce((s, d) => s + d.min, 0);
  const weekMax = Math.max(goalMin, ...week.map((d) => d.min));

  // 倒计时与 40 格阶段刻度；phaseStart 缺失时不虚构阶段进度
  const examDate = settings?.examDate ?? null;
  const left = examDate ? examCountdown(examDate, today) : null;
  const ticks = useMemo(() => {
    if (!examDate || !settings?.phaseStart || left == null) return { filled: 0, daysPerTick: null as number | null };
    const total = Math.max(1, daysBetween(settings.phaseStart, examDate));
    const elapsed = Math.max(0, Math.min(total, daysBetween(settings.phaseStart, today)));
    return { filled: Math.floor((elapsed / total) * 40), daysPerTick: Math.max(1, Math.round(total / 40)) };
  }, [examDate, settings?.phaseStart, left, today]);

  // 近 26 周热力：真实 heatmap API + 0 值补齐；色阶按 SPEC-A 绝对分钟分档
  const heatFrom = addDays(weekStartOf(today, weekStartsOn), -25 * 7);
  const { data: heatCells } = useHeatmap(heatFrom, today);
  const heat = useMemo(() => {
    const map = new Map((heatCells ?? []).map((c) => [c.date, c.totalMin]));
    const cols: { date: string | null; min: number }[][] = [];
    for (let w = 0; w < 26; w++) {
      const col: { date: string | null; min: number }[] = [];
      for (let d = 0; d < 7; d++) {
        const day = addDays(heatFrom, w * 7 + d);
        col.push(day > today ? { date: null, min: 0 } : { date: day, min: map.get(day) ?? 0 });
      }
      cols.push(col);
    }
    const flat = cols.flat().filter((c) => c.date != null);
    const total = flat.reduce((s, c) => s + c.min, 0);
    let longest = 0;
    let run = 0;
    for (const c of flat) {
      run = c.min > 0 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    return { cols, total, avg: flat.length ? total / flat.length : 0, longest };
  }, [heatCells, heatFrom, today]);

  const pct = Math.min(1, totalMin / goalMin);

  return (
    <div className="ga-today">
      <div className="ga-today-top">
        <section className="ga-card ga-countdown">
          <div className="ga-h">
            Countdown
            <i>{settings?.examName ?? '考研初试'}{examDate ? ` · ${examDate.replace(/-/g, '.')}` : ''}</i>
          </div>
          {left == null ? (
            <div className="ga-count"><span className="n">—</span><span className="u">未设置日期</span></div>
          ) : (
            <div className="ga-count">
              <span className="n">{Math.abs(left)}</span>
              <span className="u">{left >= 0 ? 'DAYS LEFT' : 'DAYS AFTER'}</span>
            </div>
          )}
          <div className="ga-ticks" aria-hidden>
            {Array.from({ length: 40 }, (_, i) => (
              <span key={i} className={i < ticks.filled ? 'p' : i === ticks.filled ? 'c' : ''} />
            ))}
          </div>
          <div className="ga-count-foot">
            <span>{settings?.phaseStart ? '备考阶段进度' : '未设置阶段起点'}</span>
            <span>{ticks.daysPerTick ? `每格 ≈ ${ticks.daysPerTick} 天` : ''}</span>
          </div>
        </section>

        <div className="ga-mobile-stats">
          <section className="ga-card ga-mstat">
            <span>今日</span>
            <b>{formatDurationHM(totalMin)}</b>
            <div className="ga-mbar"><i style={{ width: `${Math.round(pct * 100)}%` }} /></div>
          </section>
          <section className="ga-card ga-mstat">
            <span>连续</span>
            <b className="orange">{streak} <small>天</small></b>
            <small className="weeksum">本周 {formatDurationHM(weekTotal)}</small>
          </section>
        </div>

        <section className="ga-card ga-today-ring">
          <GraphiteRing percent={pct} size={132} stroke={9}>
            <div>
              <div className="pct">{Math.round(pct * 100)}%</div>
              <div className="cap">今日目标</div>
            </div>
          </GraphiteRing>
          <div className="ga-ring-side">
            <div className="big">{formatDurationHM(totalMin)}</div>
            <div className="sub">已学 / 目标 {formatDurationHM(goalMin)}</div>
            <div className="streak">{streak} <small>天</small></div>
            <div className="sub">连续打卡</div>
          </div>
        </section>

        <section className="ga-card ga-week">
          <div className="ga-h">本周<i>{formatDurationHM(weekTotal)}</i></div>
          <div className="ga-weekbars">
            {week.map((d) => (
              <div key={d.date} className="col">
                <div className="track">
                  <i className={d.date === today ? 'today' : ''} style={{ height: `${Math.max(2, (d.min / weekMax) * 96)}px` }} />
                </div>
                <span>{d.label}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="ga-today-grid">
        <section className="ga-card ga-learn-card">
          <div className="ga-h">
            今日学习 · {entries.length} 条
            <button type="button" onClick={onOpenAdd}>+ 记一条</button>
          </div>
          {writeError && <p className="ga-error">{writeError}</p>}
          {entries.length === 0 ? (
            <button type="button" onClick={onOpenAdd} className="ga-empty-action">
              ＋ 记下今天的第一段学习
            </button>
          ) : (
            entries.map((item) => {
              const heading = item.title || item.note || item.subjectName;
              const note = item.note && item.note !== heading ? item.note : null;
              return (
                <div className="ga-row" key={item.id}>
                  <span className="ga-tag" style={{ color: item.subjectColor, background: `${item.subjectColor}1f` }}>
                    {item.subjectName}
                  </span>
                  <button type="button" className="ga-rowtext" onClick={() => onEditEntry(item)}>
                    <b>{heading}</b>
                    {note && <small>{note}</small>}
                  </button>
                  <span className="ga-min">{formatDurationHM(item.durationMin)}</span>
                  <Pressable variant="icon" className="ga-rowdel" aria-label={`删除 ${heading}`} onClick={() => onDeleteEntry(item.id)}>
                    <X size={14} strokeWidth={1.75} />
                  </Pressable>
                </div>
              );
            })
          )}

          <div className="ga-subsec">状态</div>
          <MoodSelector selected={stateId} onSelect={onStateSelect} />
          <div className="ga-subsec ga-diaryhead">
            今日想法
            <span>Markdown · 自动保存</span>
          </div>
          <DiaryEditor value={diary} onSave={onDiarySave} />
        </section>

        <div className="ga-today-side">
          <section className="ga-card ga-todo-card">
            <TodayGoalsSection date={date} goals={monthGoalsList} />
          </section>

          <section className="ga-card ga-goals-card">
            <div className="ga-h">
              {date.slice(5, 7)} 月目标
              <Link to="/plan">查看计划 →</Link>
            </div>
            {monthGoalsList.length === 0 ? (
              <p className="ga-empty-hint">本月还没有目标</p>
            ) : (
              monthGoalsList.map((g) => {
                const percent = Math.min(100, g.percent ?? 0);
                const val = g.type === 'COUNT' && g.totalValue
                  ? `${g.actualValue}/${g.totalValue}${g.unit ? ` ${g.unit}` : ''}`
                  : `${g.actualValue}/${g.totalValue}${g.unit ? ` ${g.unit}` : ''}`;
                return (
                  <div className="ga-goal" key={g.id}>
                    <div className="gt">
                      <Link to={`/plan/${g.id}`}>{g.title}</Link>
                      <span>{val}</span>
                    </div>
                    <div className="ga-bar"><div style={{ width: `${percent}%`, background: g.color }} /></div>
                    <small>
                      {percent}% · <PaceText pace={g.pace} type={g.type} unit={g.unit} period={g.period} reached={g.reached} />
                      {!g.pace && (g.note || (g.carriedFrom ? '含上月结转' : ''))}
                    </small>
                  </div>
                );
              })
            )}
          </section>
        </div>
      </div>

      <section className="ga-card ga-heat-card">
        <div className="ga-heat-summary">
          <div className="ga-h">近 26 周</div>
          <div className="total">{Math.round(heat.total / 60).toLocaleString()} h</div>
          <div className="sub">日均 {(heat.avg / 60).toFixed(1)}h · 最长 {heat.longest} 天</div>
        </div>
        <div className="ga-heatwrap">
          <div className="ga-heat">
            {heat.cols.flatMap((col, w) =>
              col.map((cell, d) => {
                if (!cell.date) return <i key={`${w}-${d}`} className="empty" />;
                const lv = heatLevel(cell.min);
                return (
                  <Link
                    key={cell.date}
                    to={`/day/${cell.date}`}
                    aria-label={`${cell.date} · ${formatDuration(cell.min)}`}
                    style={{ background: HEAT_COLORS[lv] }}
                  />
                );
              }),
            )}
          </div>
          <div className="ga-legend">
            少 {HEAT_COLORS.map((c) => <i key={c} style={{ background: c }} />)} 多
          </div>
        </div>
      </section>
    </div>
  );
}
