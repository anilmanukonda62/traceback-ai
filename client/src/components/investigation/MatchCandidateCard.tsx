import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowUpRight,
  CheckCircle2,
  HelpCircle,
  MapPin,
  XCircle
} from 'lucide-react';
import { ITEM_CATEGORY_LABELS, type MatchCandidateDTO } from '@traceback/shared';
import { ScoreBreakdownBar } from './ScoreBreakdownBar';

interface MatchCandidateCardProps {
  match: MatchCandidateDTO;
  rank: number;
  onDismiss?: (matchId: string) => void;
  isDismissing?: boolean;
  onClaim?: (matchId: string) => void;
  isClaiming?: boolean;
}

export function MatchCandidateCard({
  match,
  rank,
  onDismiss,
  isDismissing,
  onClaim,
  isClaiming
}: MatchCandidateCardProps) {
  const counterparty = match.counterpartyReport;
  const scoreTone = match.hasCriticalContradiction
    ? 'border-red-500/40 bg-red-950/20 text-red-300'
    : match.overallScore >= 70
      ? 'border-emerald-500/40 bg-emerald-950/20 text-emerald-300'
      : match.overallScore >= 45
        ? 'border-cyan-500/40 bg-cyan-950/20 text-cyan-300'
        : 'border-slate-600/40 bg-slate-900 text-slate-300';

  return (
    <article
      className={`rounded-xl border p-5 space-y-4 ${
        match.hasCriticalContradiction
          ? 'border-red-500/35 bg-surface'
          : 'border-surface-border bg-surface'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {counterparty?.images[0] && (
            <img
              src={counterparty.images[0].url}
              alt={counterparty.title}
              className="h-16 w-16 rounded-lg border border-surface-border object-cover"
            />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-surface-elevated px-2 py-0.5 font-mono text-xs text-slate-300">
                Rank #{rank}
              </span>
              <span className="rounded border border-surface-border px-2 py-0.5 text-xs text-slate-300">
                Confidence: {match.confidenceLevel}
              </span>
              {match.status === 'DISMISSED' && (
                <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-400">
                  Dismissed
                </span>
              )}
            </div>
            <h3 className="mt-1.5 text-base font-semibold text-white">
              {counterparty ? counterparty.title : 'Candidate Report'}
            </h3>
            {counterparty && (
              <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                <span>{ITEM_CATEGORY_LABELS[counterparty.category]}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {counterparty.locationLabel}
                </span>
              </p>
            )}
          </div>
        </div>

        <div className={`rounded-xl border px-3.5 py-2 text-right ${scoreTone}`}>
          <span className="block text-[10px] uppercase tracking-wider opacity-80">
            Relevance Score
          </span>
          <span className="font-mono text-2xl font-bold">{match.overallScore}%</span>
        </div>
      </div>

      {match.hasCriticalContradiction && (
        <div
          className="flex items-start gap-2.5 rounded-lg border border-red-500/35 bg-red-950/30 p-3 text-xs text-red-200"
          role="alert"
        >
          <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <div>
            <p className="font-semibold">Critical Contradiction Detected (Score Capped)</p>
            <p className="mt-0.5 text-red-200/90">
              High text overlap cannot override hard factual conflicts. Review contradictions below.
            </p>
          </div>
        </div>
      )}

      <p className="text-sm text-slate-200">{match.explanation}</p>

      <ScoreBreakdownBar breakdown={match.scoreBreakdown} weights={match.weightsUsed} />

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/10 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Supporting Evidence
          </p>
          {match.supportingEvidence.length === 0 ? (
            <p className="mt-1.5 text-xs text-slate-400">No strong supporting attributes recorded.</p>
          ) : (
            <ul className="mt-1.5 space-y-1 text-xs text-slate-200">
              {match.supportingEvidence.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-red-500/20 bg-red-950/10 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-red-300">
            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Contradictory Evidence
          </p>
          {match.contradictoryEvidence.length === 0 ? (
            <p className="mt-1.5 text-xs text-slate-400">No hard contradictions detected.</p>
          ) : (
            <ul className="mt-1.5 space-y-1 text-xs text-red-200">
              {match.contradictoryEvidence.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-surface-border pt-3 text-xs">
        <div className="flex items-start gap-1.5 text-slate-400 max-w-2xl">
          <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
          <span>{match.uncertaintyNote}</span>
        </div>

        <div className="flex items-center gap-2">
          {onDismiss && match.status !== 'DISMISSED' && (
            <button
              type="button"
              onClick={() => onDismiss(match.id)}
              disabled={isDismissing}
              className="rounded-lg border border-surface-border px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-surface-elevated disabled:opacity-50"
            >
              Dismiss Match
            </button>
          )}
          {onClaim &&
            !match.hasCriticalContradiction &&
            match.status === 'NEW' && (
              <button
                type="button"
                onClick={() => onClaim(match.id)}
                disabled={isClaiming}
                className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {isClaiming ? 'Initiating Claim...' : 'Claim Ownership'}
              </button>
            )}
          {counterparty && (
            <Link
              to={`/reports/${counterparty.reportType}/${counterparty.id}`}
              className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 border border-cyan-500/30 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25"
            >
              Inspect Candidate
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
