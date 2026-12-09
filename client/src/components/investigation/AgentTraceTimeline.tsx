import { Bot, CheckCircle2, Clock, SkipForward, XCircle } from 'lucide-react';
import type { AgentExecutionDTO, InvestigationRecordDTO } from '@traceback/shared';

interface AgentTraceTimelineProps {
  investigations: InvestigationRecordDTO[];
}

function ExecutionBadge({ status }: { status: AgentExecutionDTO['status'] }) {
  switch (status) {
    case 'COMPLETED':
      return (
        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          Completed
        </span>
      );
    case 'FAILED':
      return (
        <span className="inline-flex items-center gap-1 rounded bg-red-500/15 px-2 py-0.5 text-[11px] text-red-300">
          <XCircle className="h-3 w-3" aria-hidden="true" />
          Failed
        </span>
      );
    case 'SKIPPED':
      return (
        <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
          <SkipForward className="h-3 w-3" aria-hidden="true" />
          Skipped
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded bg-cyan-500/15 px-2 py-0.5 text-[11px] text-cyan-300">
          <Clock className="h-3 w-3" aria-hidden="true" />
          {status}
        </span>
      );
  }
}

export function AgentTraceTimeline({ investigations }: AgentTraceTimelineProps) {
  if (investigations.length === 0) {
    return null;
  }

  const latest = investigations[0];

  return (
    <section
      className="rounded-xl border border-surface-border bg-surface p-5 space-y-4"
      aria-label="Multi-agent investigation trace"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-indigo-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-indigo-300">
            Backend Multi-Agent Investigation Trace
          </h2>
        </div>
        <span className="font-mono text-xs text-slate-400">
          Run #{latest.id.slice(-6)} · {latest.status}
        </span>
      </div>

      <p className="text-xs text-slate-300">{latest.summary}</p>

      <ol className="space-y-3">
        {latest.executions.map((exec) => (
          <li
            key={exec.id}
            className="rounded-lg border border-surface-border bg-canvas/70 p-3.5 text-xs space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded bg-surface-elevated px-2 py-0.5 font-mono text-[11px] text-slate-300">
                  Step {exec.stepOrder}
                </span>
                <span className="font-semibold text-white">{exec.agentName}</span>
                <ExecutionBadge status={exec.status} />
              </div>
              <span className="font-mono text-[11px] text-slate-400">{exec.latencyMs}ms</span>
            </div>

            <p className="text-slate-200">{exec.outputSummary}</p>
            <p className="text-[11px] text-slate-400">
              Tools: {exec.toolsCalled.join(', ') || 'None'}
            </p>
            {exec.errorMessage && (
              <p className="text-[11px] text-red-300">Error: {exec.errorMessage}</p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
