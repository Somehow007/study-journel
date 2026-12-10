import type { ReactNode } from 'react';

interface GraphiteRingProps {
  percent: number;
  size?: number;
  stroke?: number;
  color?: string;
  children: ReactNode;
}

/** A 石墨圆环：9px 圆头进度 + 中心内容（SPEC-A §3） */
export default function GraphiteRing({
  percent,
  size = 132,
  stroke = 9,
  color = 'var(--brand)',
  children,
}: GraphiteRingProps) {
  const p = Math.max(0, Math.min(1, percent));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ga-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#1F2226" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c * p} ${c}`}
        />
      </svg>
      <div className="ga-ring-c">{children}</div>
    </div>
  );
}
