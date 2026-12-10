import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { stateTextColor, useStateConfigs } from '../lib/stateUtils';
import { formatDate, getCalendarDays } from '../lib/dateUtils';
import type { DayMark } from '../lib/types/api';

interface GraphiteCalGridProps {
  period: string;
  marks?: DayMark[];
  highlightDate: string;
}

const WK_EN = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const WK_CN = ['一', '二', '三', '四', '五', '六', '日'];

/** A 石墨大日历：118px 卡片格 / 待办数 / 大时长 / 进度条 / 状态点（SPEC-A §3/§4 calendar） */
export default function GraphiteCalGrid({ period, marks, highlightDate }: GraphiteCalGridProps) {
  const navigate = useNavigate();
  const { theme, dailyGoalMin } = useApp();
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  const stateConfigs = useStateConfigs();
  const realToday = formatDate(new Date());

  const markMap = useMemo(() => new Map((marks ?? []).map((m) => [m.date, m])), [marks]);
  const cfgById = useMemo(() => new Map(stateConfigs.map((c) => [c.id, c])), [stateConfigs]);
  const days = useMemo(() => getCalendarDays(year, month - 1), [year, month]);
  const monthStart = `${period}-01`;
  const goal = dailyGoalMin > 0 ? dailyGoalMin : 360;

  return (
    <div className="ga-cal">
      {WK_EN.map((w, i) => (
        <div key={w} className="ga-cal-wk">
          <span className="en">{w}</span>
          <span className="cn">{WK_CN[i]}</span>
        </div>
      ))}
      {days.map((d) => {
        if (!d.isCurrentMonth) {
          return d.dateStr < monthStart ? <div key={d.dateStr} className="ga-cal-empty" /> : null;
        }
        const mark = markMap.get(d.dateStr);
        const cfg = mark?.stateId ? cfgById.get(mark.stateId) : undefined;
        const isFuture = d.dateStr > realToday;
        const classes = [
          'ga-cell',
          d.dateStr === highlightDate ? 'today' : '',
          isFuture ? 'future' : '',
        ].filter(Boolean).join(' ');
        const minutes = !isFuture && mark ? mark.totalMin : 0;
        return (
          <button
            key={d.dateStr}
            type="button"
            className={classes}
            onClick={() => navigate(`/day/${d.dateStr}`)}
            aria-label={d.dateStr}
          >
            <span className="ga-cell-d">{d.day}</span>
            {!isFuture && mark && mark.taskTotal > 0 && (
              <span className={`ga-cell-tk${mark.taskDone === mark.taskTotal ? ' done' : ''}`}>
                {mark.taskDone === mark.taskTotal ? '✓ ' : ''}{mark.taskDone}/{mark.taskTotal}
              </span>
            )}
            {!isFuture && minutes > 0 && (
              <>
                <span className="ga-cell-m hm">{Math.floor(minutes / 60)}h{String(minutes % 60).padStart(2, '0')}m</span>
                <span className="ga-cell-m hr">{(minutes / 60).toFixed(1)}</span>
                <span className={`ga-cell-bar${minutes >= goal ? ' done' : ''}`}>
                  <i style={{ width: `${Math.min(1, minutes / goal) * 100}%` }} />
                </span>
              </>
            )}
            {cfg && !isFuture && (
              <span className="ga-cell-s" style={{ color: stateTextColor(cfg, theme) }}>
                <i style={{ background: stateTextColor(cfg, theme) }} />
                {cfg.label}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
