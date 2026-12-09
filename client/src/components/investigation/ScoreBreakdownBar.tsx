import type { MatchScoreBreakdown, MatchWeights } from '@traceback/shared';

interface ScoreBreakdownBarProps {
  breakdown: MatchScoreBreakdown;
  weights: MatchWeights;
}

const FACTORS: Array<{
  key: keyof MatchScoreBreakdown;
  label: string;
  barClass: string;
}> = [
  { key: 'visualSimilarity', label: 'Visual Similarity', barClass: 'bg-cyan-400' },
  { key: 'descriptionSimilarity', label: 'Description Match', barClass: 'bg-indigo-400' },
  { key: 'categoryAndAttributes', label: 'Category & Traits', barClass: 'bg-violet-400' },
  { key: 'locationRelevance', label: 'Location Relevance', barClass: 'bg-emerald-400' },
  { key: 'timeRelevance', label: 'Time Plausibility', barClass: 'bg-sky-400' }
];

export function ScoreBreakdownBar({ breakdown, weights }: ScoreBreakdownBarProps) {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
      {FACTORS.map((factor) => {
        const value = Math.round(breakdown[factor.key]);
        const weight = Math.round(weights[factor.key]);
        return (
          <div
            key={factor.key}
            className="rounded-lg border border-surface-border bg-canvas/70 p-2.5"
          >
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{factor.label}</span>
              <span className="font-mono text-slate-300">w:{weight}%</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <div
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800"
                role="progressbar"
                aria-valuenow={value}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${factor.label}: ${value}%`}
              >
                <div
                  className={`h-full rounded-full ${factor.barClass}`}
                  style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
                />
              </div>
              <span className="font-mono text-xs font-semibold text-white">{value}%</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
