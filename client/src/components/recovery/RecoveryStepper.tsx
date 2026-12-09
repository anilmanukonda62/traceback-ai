import type { RecoveryState } from '@traceback/shared';
import { CheckCircle2, Clock, ShieldAlert } from 'lucide-react';

interface RecoveryStepperProps {
  currentState: RecoveryState;
}

const HAPPY_PATH_STEPS: Array<{ state: RecoveryState; label: string }> = [
  { state: 'POTENTIAL_MATCH', label: 'Match Found' },
  { state: 'CLAIM_INITIATED', label: 'Claimed' },
  { state: 'VERIFICATION', label: 'Verification' },
  { state: 'STAFF_REVIEW', label: 'Staff Review' },
  { state: 'APPROVED', label: 'Approved' },
  { state: 'HANDOVER_SCHEDULED', label: 'Handover Set' },
  { state: 'RECOVERED', label: 'Recovered' }
];

const TERMINAL_EXCEPTIONS = new Set<RecoveryState>(['REJECTED', 'DISPUTED', 'EXPIRED', 'CANCELLED']);

export function RecoveryStepper({ currentState }: RecoveryStepperProps) {
  const isException = TERMINAL_EXCEPTIONS.has(currentState);
  const activeIdx = HAPPY_PATH_STEPS.findIndex((s) => s.state === currentState);

  return (
    <div className="rounded-xl border border-surface-border bg-surface p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Recovery Workflow State
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            currentState === 'RECOVERED'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : isException
                ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
          }`}
        >
          {currentState.replace('_', ' ')}
        </span>
      </div>

      {isException ? (
        <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-950/20 p-3 text-xs text-red-200">
          <ShieldAlert className="h-4 w-4 text-red-400" aria-hidden="true" />
          <span>
            This recovery case is currently in state <strong>{currentState}</strong>.
          </span>
        </div>
      ) : (
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {HAPPY_PATH_STEPS.map((step, idx) => {
            const completed = activeIdx > idx || currentState === 'RECOVERED';
            const active = activeIdx === idx;
            return (
              <li
                key={step.state}
                className={`rounded-lg border p-2 text-xs ${
                  completed
                    ? 'border-emerald-500/40 bg-emerald-950/20 text-emerald-200'
                    : active
                      ? 'border-cyan-400/50 bg-cyan-950/25 text-cyan-200'
                      : 'border-surface-border bg-canvas/50 text-slate-500'
                }`}
              >
                <div className="flex items-center gap-1.5 font-medium">
                  {completed ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{step.label}</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
