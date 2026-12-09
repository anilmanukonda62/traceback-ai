import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import type { OwnershipClaimDTO } from '@traceback/shared';
import { RecoveryStepper } from '../components/recovery/RecoveryStepper';
import { apiRequest } from '../lib/apiClient';

export function ClaimVerificationPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const myClaimsQuery = useQuery({
    queryKey: ['my-claims'],
    queryFn: () => apiRequest<OwnershipClaimDTO[]>('/claims/mine')
  });

  const activeClaimQuery = useQuery({
    queryKey: ['claim-detail', id],
    queryFn: () => apiRequest<OwnershipClaimDTO>(`/claims/${id}`),
    enabled: Boolean(id)
  });

  const verifyMutation = useMutation({
    mutationFn: (payload: Array<{ questionId: string; answer: string }>) =>
      apiRequest<OwnershipClaimDTO>(`/claims/${id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ answers: payload })
      }),
    onSuccess: (res) => {
      setSubmitError(null);
      if (res.data) {
        queryClient.setQueryData(['claim-detail', id], res);
      }
      void queryClient.invalidateQueries({ queryKey: ['my-claims'] });
    },
    onError: (err) => {
      setSubmitError(err instanceof Error ? err.message : 'Verification submission failed');
    }
  });

  const claims = myClaimsQuery.data?.data ?? [];
  const activeClaim = id ? activeClaimQuery.data?.data : claims[0];

  function handleSubmitAnswers(e: FormEvent) {
    e.preventDefault();
    if (!activeClaim?.verificationSession) return;
    const formatted = activeClaim.verificationSession.questions.map((q) => ({
      questionId: q.questionId,
      answer: (answers[q.questionId] ?? '').trim()
    }));
    if (formatted.some((a) => !a.answer)) {
      setSubmitError('Please answer all verification questions before submitting.');
      return;
    }
    verifyMutation.mutate(formatted);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
            Ownership Verification &amp; Recovery
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">My Ownership Claims</h1>
        </div>
        <Link to="/" className="text-sm text-cyan-300 hover:underline">
          Browse Reports
        </Link>
      </div>

      {claims.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {claims.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => navigate(`/claims/${c.id}`)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                activeClaim?.id === c.id
                  ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                  : 'border-surface-border bg-surface text-slate-300 hover:text-white'
              }`}
            >
              Claim #{c.id.slice(-6)} · {c.claimStatus.replace('_', ' ')}
            </button>
          ))}
        </div>
      )}

      {myClaimsQuery.isLoading || activeClaimQuery.isLoading ? (
        <div className="flex items-center gap-2 py-12 text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading ownership claims...
        </div>
      ) : !activeClaim ? (
        <div className="rounded-xl border border-surface-border bg-surface p-8 text-center">
          <p className="text-sm font-medium text-slate-200">
            You have not initiated any ownership claims yet.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Open one of your lost item reports with a potential match to start verification.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {activeClaim.recoveryCase && (
            <RecoveryStepper currentState={activeClaim.recoveryCase.currentState} />
          )}

          <section className="rounded-xl border border-surface-border bg-surface p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-cyan-400" aria-hidden="true" />
                <h2 className="text-lg font-semibold text-white">
                  Verification Agent Challenge
                </h2>
              </div>
              {activeClaim.verificationSession && (
                <span className="rounded-full border border-surface-border bg-surface-elevated px-3 py-1 font-mono text-xs text-slate-300">
                  Attempts: {activeClaim.verificationSession.attemptsUsed} /{' '}
                  {activeClaim.verificationSession.maxAttempts}
                </span>
              )}
            </div>

            {submitError && (
              <div
                className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200"
                role="alert"
              >
                <AlertCircle className="h-4 w-4 text-red-400" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            {activeClaim.verificationSession?.isLocked ? (
              <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-950/20 p-4 text-sm text-amber-200">
                <Lock className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                <span>
                  Maximum attempts reached. This claim has been escalated to authorised staff
                  review.
                </span>
              </div>
            ) : (
              activeClaim.verificationSession &&
              activeClaim.claimStatus !== 'APPROVED' &&
              activeClaim.claimStatus !== 'REJECTED' && (
                <form onSubmit={handleSubmitAnswers} className="space-y-4">
                  {activeClaim.verificationSession.questions.map((q, idx) => (
                    <div key={q.questionId}>
                      <label
                        htmlFor={`q-${q.questionId}`}
                        className="block text-sm font-medium text-slate-200"
                      >
                        {idx + 1}. {q.prompt}
                      </label>
                      <input
                        id={`q-${q.questionId}`}
                        type="text"
                        value={answers[q.questionId] ?? ''}
                        onChange={(e) =>
                          setAnswers((prev) => ({
                            ...prev,
                            [q.questionId]: e.target.value
                          }))
                        }
                        placeholder="Enter your answer based on your personal item knowledge..."
                        className="mt-1.5 w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-white"
                      />
                    </div>
                  ))}

                  <button
                    type="submit"
                    disabled={verifyMutation.isPending}
                    className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                  >
                    {verifyMutation.isPending && (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    )}
                    Submit Verification Answers
                  </button>
                </form>
              )
            )}

            {activeClaim.verificationSession &&
              activeClaim.verificationSession.attempts.length > 0 && (
                <div className="space-y-3 border-t border-surface-border pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Evaluation History
                  </h3>
                  {activeClaim.verificationSession.attempts.map((attempt) => (
                    <div
                      key={attempt.attemptNumber}
                      className="rounded-lg border border-surface-border bg-canvas/70 p-3 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">
                          Attempt #{attempt.attemptNumber}
                        </span>
                        <span className="font-mono text-cyan-300">
                          Score: {attempt.evaluationScore}%
                        </span>
                      </div>
                      <ul className="space-y-1">
                        {attempt.perQuestionFeedback.map((fb) => (
                          <li key={fb.questionId} className="flex items-center gap-1.5 text-slate-300">
                            {fb.matched ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                            )}
                            <span>{fb.feedback}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

            {activeClaim.recoveryCase?.handoverLocation && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-4 text-xs text-emerald-100 space-y-1">
                <p className="font-semibold text-emerald-300">Handover Instructions</p>
                <p>Method: {activeClaim.recoveryCase.handoverMethod ?? 'In-person'}</p>
                <p>Location: {activeClaim.recoveryCase.handoverLocation}</p>
                {activeClaim.recoveryCase.handoverScheduledAt && (
                  <p>
                    Scheduled:{' '}
                    {new Date(activeClaim.recoveryCase.handoverScheduledAt).toLocaleString()}
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
