import { useParams, Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calendar, Loader2, MapPin, RefreshCw, Shield } from 'lucide-react';
import type {
  InvestigationRecordDTO,
  InvestigationSummaryDTO,
  MatchCandidateDTO,
  OwnershipClaimDTO,
  PublicReportDTO
} from '@traceback/shared';
import { ITEM_CATEGORY_LABELS } from '@traceback/shared';
import { AgentTraceTimeline } from '../components/investigation/AgentTraceTimeline';
import { MatchCandidateCard } from '../components/investigation/MatchCandidateCard';
import { VisionEvidenceCard } from '../components/investigation/VisionEvidenceCard';
import { ApiClientError, apiRequest } from '../lib/apiClient';

export function ReportDetailPage() {
  const { type, id } = useParams<{ type: 'lost' | 'found'; id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const reportType = type === 'found' ? 'found' : 'lost';
  const endpointBase = reportType === 'lost' ? 'lost-items' : 'found-items';

  const reportQuery = useQuery({
    queryKey: ['report-detail', reportType, id],
    queryFn: () => apiRequest<PublicReportDTO>(`/${endpointBase}/${id}`),
    enabled: Boolean(id)
  });

  const matchesQuery = useQuery({
    queryKey: ['report-matches', reportType, id],
    queryFn: () => apiRequest<MatchCandidateDTO[]>(`/matches/report/${reportType}/${id}`),
    enabled: Boolean(id)
  });

  const investigationsQuery = useQuery({
    queryKey: ['report-investigations', reportType, id],
    queryFn: () => apiRequest<InvestigationRecordDTO[]>(`/investigations/report/${reportType}/${id}`),
    enabled: Boolean(id)
  });

  const rerunMutation = useMutation({
    mutationFn: () =>
      apiRequest<InvestigationSummaryDTO>(`/${endpointBase}/${id}/investigate`, {
        method: 'POST'
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['report-detail', reportType, id] });
      void queryClient.invalidateQueries({ queryKey: ['report-matches', reportType, id] });
      void queryClient.invalidateQueries({ queryKey: ['report-investigations', reportType, id] });
    }
  });

  const dismissMutation = useMutation({
    mutationFn: (matchId: string) =>
      apiRequest<MatchCandidateDTO>(`/matches/${matchId}/dismiss`, {
        method: 'POST'
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['report-matches', reportType, id] });
    }
  });

  const claimMutation = useMutation({
    mutationFn: (matchCandidateId: string) =>
      apiRequest<OwnershipClaimDTO>('/claims', {
        method: 'POST',
        body: JSON.stringify({
          matchCandidateId,
          claimNote: 'Requesting ownership verification against my lost report.'
        })
      }),
    onSuccess: (res) => {
      if (res.data) {
        navigate(`/claims/${res.data.id}`);
      }
    }
  });

  if (reportQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-16 text-slate-400">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />
        Loading case dossier...
      </div>
    );
  }

  const report = reportQuery.data?.data;
  if (!report) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-surface p-6 text-red-200">
        Report not found.
      </div>
    );
  }

  const matches = matchesQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Investigation Hub
        </Link>

        <button
          type="button"
          onClick={() => rerunMutation.mutate()}
          disabled={rerunMutation.isPending}
          className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${rerunMutation.isPending ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {rerunMutation.isPending ? 'Running Investigation...' : 'Re-run Investigation'}
        </button>
      </div>

      <section className="grid gap-6 rounded-xl border border-surface-border bg-surface p-6 lg:grid-cols-3">
        <div className="lg:col-span-1">
          {report.images[0] ? (
            <img
              src={report.images[0].url}
              alt={report.title}
              className="h-64 w-full rounded-lg border border-surface-border object-cover"
            />
          ) : (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-surface-border bg-canvas text-xs text-slate-500">
              No Image Uploaded
            </div>
          )}
        </div>

        <div className="space-y-4 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-cyan-500/15 px-2.5 py-0.5 text-xs font-semibold uppercase text-cyan-300">
              {report.reportType} report
            </span>
            <span className="rounded border border-surface-border bg-surface-elevated px-2.5 py-0.5 text-xs text-slate-300">
              {ITEM_CATEGORY_LABELS[report.category]}
            </span>
            <span className="rounded bg-slate-800 px-2.5 py-0.5 text-xs text-slate-200">
              Status: {report.status}
            </span>
          </div>

          <h1 className="text-2xl font-bold text-white">{report.title}</h1>
          <p className="text-sm text-slate-200 leading-relaxed">{report.description}</p>

          <dl className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-lg border border-surface-border bg-canvas/60 p-3">
              <dt className="flex items-center gap-1.5 text-slate-400">
                <MapPin className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                Location
              </dt>
              <dd className="mt-1 font-medium text-white">{report.locationLabel}</dd>
            </div>
            <div className="rounded-lg border border-surface-border bg-canvas/60 p-3">
              <dt className="flex items-center gap-1.5 text-slate-400">
                <Calendar className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
                Reported Timestamp
              </dt>
              <dd className="mt-1 font-medium text-white">
                {new Date(report.occurredAt).toLocaleString()}
              </dd>
            </div>
            {report.custodyInfo && (
              <div className="rounded-lg border border-surface-border bg-canvas/60 p-3 sm:col-span-2">
                <dt className="flex items-center gap-1.5 text-slate-400">
                  <Shield className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Custody / Handover Point
                </dt>
                <dd className="mt-1 font-medium text-white">{report.custodyInfo}</dd>
              </div>
            )}
          </dl>
        </div>
      </section>

      <VisionEvidenceCard analysis={report.aiAnalysis} />

      <section className="space-y-4" aria-label="Ranked potential matches">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">
            Ranked Potential Matches ({matches.length})
          </h2>
        </div>

        {matchesQuery.isLoading ? (
          <div className="rounded-xl border border-surface-border bg-surface p-6 text-sm text-slate-400">
            Evaluating hybrid match candidates...
          </div>
        ) : matchesQuery.isError ? (
          <div className="rounded-xl border border-surface-border bg-surface p-6 text-sm text-slate-300">
            {matchesQuery.error instanceof ApiClientError &&
            (matchesQuery.error.status === 401 || matchesQuery.error.status === 403)
              ? 'Potential matches are restricted to the report owner and authorised reviewers. Sign in with the owning account to view candidates.'
              : 'Unable to load potential matches right now.'}
          </div>
        ) : matches.length === 0 ? (
          <div className="rounded-xl border border-surface-border bg-surface p-8 text-center">
            <p className="text-sm font-medium text-slate-200">
              No potential matches found yet.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              As new {reportType === 'lost' ? 'found' : 'lost'} items are reported, the Matching
              Agent will automatically evaluate them against this case.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {matches.map((match, index) => (
              <MatchCandidateCard
                key={match.id}
                match={match}
                rank={index + 1}
                onDismiss={(matchId) => dismissMutation.mutate(matchId)}
                isDismissing={dismissMutation.isPending}
                onClaim={
                  reportType === 'lost' ? (matchId) => claimMutation.mutate(matchId) : undefined
                }
                isClaiming={claimMutation.isPending}
              />
            ))}
          </div>
        )}
      </section>

      <AgentTraceTimeline investigations={investigationsQuery.data?.data ?? []} />
    </div>
  );
}
