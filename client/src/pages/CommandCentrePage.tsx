import { useQuery } from '@tanstack/react-query';
import {
  Bot,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileSearch,
  Loader2,
  Radar,
  ShieldCheck
} from 'lucide-react';
import type { CommandCentreStatsDTO } from '@traceback/shared';
import { apiRequest } from '../lib/apiClient';

export function CommandCentrePage() {
  const statsQuery = useQuery({
    queryKey: ['command-centre-stats'],
    queryFn: () => apiRequest<CommandCentreStatsDTO>('/stats/overview'),
    refetchInterval: 30000
  });

  const stats = statsQuery.data?.data;

  const cards = [
    {
      label: 'Lost Reports',
      value: stats?.totalLostReports ?? 0,
      icon: Radar,
      tone: 'text-cyan-400'
    },
    {
      label: 'Found Reports',
      value: stats?.totalFoundReports ?? 0,
      icon: FileSearch,
      tone: 'text-indigo-400'
    },
    {
      label: 'Potential Matches',
      value: stats?.potentialMatches ?? 0,
      icon: ShieldCheck,
      tone: 'text-violet-400'
    },
    {
      label: 'Pending Claims',
      value: stats?.pendingClaims ?? 0,
      icon: ClipboardList,
      tone: 'text-amber-400'
    },
    {
      label: 'Verified Recoveries',
      value: stats?.verifiedRecoveries ?? 0,
      icon: CheckCircle2,
      tone: 'text-emerald-400'
    },
    {
      label: 'Vision Extractions',
      value: stats?.completedVisionAnalyses ?? 0,
      icon: Eye,
      tone: 'text-sky-400'
    }
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
          Live Database Telemetry
        </p>
        <h1 className="mt-1 text-2xl font-bold text-white">Investigation Command Centre</h1>
        <p className="mt-1 text-sm text-slate-300">
          Real-time metrics and backend multi-agent execution logs queried directly from MongoDB.
        </p>
      </div>

      {statsQuery.isLoading ? (
        <div className="flex items-center gap-2 py-12 text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading telemetry...
        </div>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Platform metrics">
            {cards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-xl border border-surface-border bg-surface p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-400">{card.label}</span>
                    <Icon className={`h-4 w-4 ${card.tone}`} aria-hidden="true" />
                  </div>
                  <p className="mt-2 font-mono text-3xl font-bold text-white">{card.value}</p>
                </div>
              );
            })}
          </section>

          <section className="rounded-xl border border-surface-border bg-surface p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                <h2 className="text-sm font-semibold uppercase tracking-wider text-white">
                  Recent Agent Executions ({stats?.totalAgentExecutions ?? 0} total)
                </h2>
              </div>
            </div>

            {!stats || stats.recentExecutions.length === 0 ? (
              <p className="text-sm text-slate-400">
                No agent executions recorded yet. Submit a lost or found report to trigger the
                Investigation Orchestrator.
              </p>
            ) : (
              <div className="space-y-2.5">
                {stats.recentExecutions.map((exec) => (
                  <div
                    key={exec.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-surface-border bg-canvas/60 p-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-cyan-300">{exec.agentName}</span>
                        <span className="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          {exec.status}
                        </span>
                      </div>
                      <p className="text-slate-300">{exec.outputSummary}</p>
                    </div>
                    <div className="text-right font-mono text-[11px] text-slate-400">
                      <p>{exec.latencyMs}ms</p>
                      <p>{new Date(exec.createdAt).toLocaleTimeString()}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
