import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, ClipboardCheck, Loader2 } from 'lucide-react';
import type { OwnershipClaimDTO, PublicReportDTO, RecoveryCaseDTO } from '@traceback/shared';
import { RecoveryStepper } from '../components/recovery/RecoveryStepper';
import { ApiClientError, apiRequest } from '../lib/apiClient';

interface ReviewQueueItem {
  claim: OwnershipClaimDTO;
  lostReport: PublicReportDTO | null;
  foundReport: PublicReportDTO | null;
}

export function ReviewerQueuePage() {
  const queryClient = useQueryClient();
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [handoverLocation, setHandoverLocation] = useState<Record<string, string>>({});
  const [handoverCode, setHandoverCode] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const queueQuery = useQuery({
    queryKey: ['reviewer-queue'],
    queryFn: () => apiRequest<ReviewQueueItem[]>('/admin/review-queue')
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      claimId,
      decision,
      reviewNote
    }: {
      claimId: string;
      decision: 'APPROVED' | 'REJECTED' | 'DISPUTED';
      reviewNote: string;
    }) =>
      apiRequest<OwnershipClaimDTO>(`/claims/${claimId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, reviewNote })
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['reviewer-queue'] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Review failed')
  });

  const transitionMutation = useMutation({
    mutationFn: ({
      claimId,
      body
    }: {
      claimId: string;
      body: Record<string, unknown>;
    }) =>
      apiRequest<RecoveryCaseDTO>(`/recovery/${claimId}/transition`, {
        method: 'PATCH',
        body: JSON.stringify(body)
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['reviewer-queue'] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Transition failed')
  });

  const items = queueQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">
          Authorised Staff Oversight
        </p>
        <h1 className="mt-1 text-2xl font-bold text-white">Reviewer &amp; Recovery Queue</h1>
        <p className="mt-1 text-sm text-slate-300">
          Inspect claimant verification scores, approve or dispute claims, and record handovers.
        </p>
      </div>

      {actionError && (
        <div
          className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200"
          role="alert"
        >
          <AlertCircle className="h-4 w-4 text-red-400" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {queueQuery.isLoading ? (
        <div className="flex items-center gap-2 py-12 text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading review queue...
        </div>
      ) : queueQuery.isError ? (
        <div
          className="rounded-xl border border-red-500/35 bg-red-950/20 p-6 text-sm text-red-200"
          role="alert"
        >
          {queueQuery.error instanceof ApiClientError && queueQuery.error.status === 403
            ? 'Access denied: Reviewer or Admin role is required to inspect the staff review queue.'
            : 'Unable to load the reviewer queue right now.'}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-surface-border bg-surface p-8 text-center text-sm text-slate-300">
          No claims currently awaiting staff review.
        </div>
      ) : (
        <div className="space-y-5">
          {items.map(({ claim, lostReport, foundReport }) => {
            const state = claim.recoveryCase?.currentState ?? 'STAFF_REVIEW';
            const note = reviewNotes[claim.id] ?? 'Verified ownership evidence matches.';
            return (
              <article
                key={claim.id}
                className="rounded-xl border border-surface-border bg-surface p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                    <span className="font-mono text-xs text-slate-300">Claim #{claim.id.slice(-6)}</span>
                    <span className="rounded bg-surface-elevated px-2 py-0.5 text-xs text-cyan-300">
                      Verification Score: {claim.verificationScore ?? 'Pending'}%
                    </span>
                  </div>
                  <span className="text-xs text-slate-400">
                    Status: {claim.claimStatus}
                  </span>
                </div>

                <div className="grid gap-3 md:grid-cols-2 text-xs">
                  <div className="rounded-lg border border-surface-border bg-canvas/60 p-3">
                    <p className="font-semibold text-cyan-300">Lost Report</p>
                    <p className="mt-1 text-sm text-white">{lostReport?.title ?? 'Unknown'}</p>
                    <p className="mt-1 text-slate-400">{lostReport?.locationLabel}</p>
                  </div>
                  <div className="rounded-lg border border-surface-border bg-canvas/60 p-3">
                    <p className="font-semibold text-indigo-300">Found Report</p>
                    <p className="mt-1 text-sm text-white">{foundReport?.title ?? 'Unknown'}</p>
                    <p className="mt-1 text-slate-400">
                      Custody: {foundReport?.custodyInfo ?? 'N/A'}
                    </p>
                  </div>
                </div>

                {claim.recoveryCase && <RecoveryStepper currentState={state} />}

                {['VERIFICATION', 'STAFF_REVIEW', 'DISPUTED'].includes(state) && (
                  <div className="space-y-3 border-t border-surface-border pt-3">
                    <input
                      type="text"
                      aria-label="Reviewer decision note"
                      value={note}
                      onChange={(e) =>
                        setReviewNotes((p) => ({ ...p, [claim.id]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs text-white"
                      placeholder="Reviewer decision rationale..."
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          reviewMutation.mutate({
                            claimId: claim.id,
                            decision: 'APPROVED',
                            reviewNote: note
                          })
                        }
                        className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                      >
                        Approve Claim
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          reviewMutation.mutate({
                            claimId: claim.id,
                            decision: 'DISPUTED',
                            reviewNote: note
                          })
                        }
                        className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3.5 py-1.5 text-xs font-semibold text-amber-300"
                      >
                        Flag Disputed
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          reviewMutation.mutate({
                            claimId: claim.id,
                            decision: 'REJECTED',
                            reviewNote: note
                          })
                        }
                        className="rounded-lg border border-red-500/40 bg-red-500/15 px-3.5 py-1.5 text-xs font-semibold text-red-300"
                      >
                        Reject Claim
                      </button>
                    </div>
                  </div>
                )}

                {state === 'APPROVED' && (
                  <div className="grid gap-2 border-t border-surface-border pt-3 sm:grid-cols-3">
                    <input
                      type="text"
                      placeholder="Handover desk location"
                      value={handoverLocation[claim.id] ?? ''}
                      onChange={(e) =>
                        setHandoverLocation((p) => ({ ...p, [claim.id]: e.target.value }))
                      }
                      className="rounded-lg border border-surface-border bg-canvas px-3 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      placeholder="Handover code (e.g., 482910)"
                      value={handoverCode[claim.id] ?? ''}
                      onChange={(e) =>
                        setHandoverCode((p) => ({ ...p, [claim.id]: e.target.value }))
                      }
                      className="rounded-lg border border-surface-border bg-canvas px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        transitionMutation.mutate({
                          claimId: claim.id,
                          body: {
                            nextState: 'HANDOVER_SCHEDULED',
                            handoverMethod: 'Campus Security Desk',
                            handoverLocation: handoverLocation[claim.id] || 'Main Security Desk',
                            handoverScheduledAt: new Date(Date.now() + 3600000).toISOString(),
                            handoverCode: handoverCode[claim.id] || '482910'
                          }
                        })
                      }
                      className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                    >
                      Schedule Handover
                    </button>
                  </div>
                )}

                {state === 'HANDOVER_SCHEDULED' && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-surface-border pt-3">
                    <input
                      type="text"
                      placeholder="Enter handover code to confirm"
                      value={handoverCode[claim.id] ?? ''}
                      onChange={(e) =>
                        setHandoverCode((p) => ({ ...p, [claim.id]: e.target.value }))
                      }
                      className="rounded-lg border border-surface-border bg-canvas px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        transitionMutation.mutate({
                          claimId: claim.id,
                          body: {
                            nextState: 'RECOVERED',
                            handoverCode: handoverCode[claim.id]
                          }
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Confirm Item Recovered
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
