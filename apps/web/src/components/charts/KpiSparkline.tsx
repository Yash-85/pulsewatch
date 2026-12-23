import { Area, AreaChart, ResponsiveContainer } from 'recharts';

interface KpiSparklineProps {
  values: number[];
}

export function KpiSparkline({ values }: KpiSparklineProps) {
  if (values.length < 2) return null;

  const data = values.map((v, i) => ({ i, v }));

  return (
    <div className="w-24 h-8 shrink-0" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
          <defs>
            <linearGradient id="kpi-spark-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366F1" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#6366F1" stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="linear"
            dataKey="v"
            stroke="#6366F1"
            strokeWidth={1.75}
            fill="url(#kpi-spark-fill)"
            isAnimationActive={false}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
