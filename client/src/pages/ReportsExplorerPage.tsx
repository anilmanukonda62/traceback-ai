import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Calendar, MapPin, PlusCircle, Search, Sparkles } from 'lucide-react';
import {
  ITEM_CATEGORIES,
  ITEM_CATEGORY_LABELS,
  type ItemCategory,
  type PublicReportDTO
} from '@traceback/shared';
import { apiRequest } from '../lib/apiClient';

export function ReportsExplorerPage() {
  const [activeTab, setActiveTab] = useState<'lost' | 'found'>('lost');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ItemCategory | ''>('');
  const [page, setPage] = useState(1);

  const queryParams = new URLSearchParams({
    page: String(page),
    limit: '9',
    ...(categoryFilter ? { category: categoryFilter } : {}),
    ...(searchQuery.trim() ? { q: searchQuery.trim() } : {})
  });

  const reportsQuery = useQuery({
    queryKey: ['reports', activeTab, page, categoryFilter, searchQuery],
    queryFn: () =>
      apiRequest<PublicReportDTO[]>(
        `/${activeTab === 'lost' ? 'lost-items' : 'found-items'}?${queryParams.toString()}`
      )
  });

  const reports = reportsQuery.data?.data ?? [];
  const total = reportsQuery.data?.meta?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 9));

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-surface-border bg-surface p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
            TRACEBACK AI · Investigation Hub
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">
            Active Lost &amp; Found Evidence Feed
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Submit a report to run Gemini Vision extraction and hybrid explainable matching.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            to="/report/lost"
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Report Lost Item
          </Link>
          <Link
            to="/report/found"
            className="inline-flex items-center gap-2 rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-4 py-2 text-sm font-semibold text-indigo-200 hover:bg-indigo-500/25"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Report Found Item
          </Link>
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-surface-border bg-surface p-1" role="tablist">
          {(['lost', 'found'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => {
                setActiveTab(tab);
                setPage(1);
              }}
              className={`rounded-md px-4 py-1.5 text-sm font-medium capitalize transition-colors ${
                activeTab === tab
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab} Reports
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search reports"
              placeholder="Search title, colour, location..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-surface-border bg-surface pl-9 pr-3 py-1.5 text-sm text-white placeholder:text-slate-500"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as ItemCategory | '');
              setPage(1);
            }}
            className="rounded-lg border border-surface-border bg-surface px-3 py-1.5 text-sm text-white"
          >
            <option value="">All Categories</option>
            {ITEM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {ITEM_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>
      </section>

      {reportsQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-52 animate-pulse rounded-xl border border-surface-border bg-surface"
            />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-xl border border-surface-border bg-surface p-10 text-center">
          <p className="text-base font-medium text-slate-200">
            No {activeTab} item reports match your filter yet.
          </p>
          <p className="mt-1 text-sm text-slate-400">
            Submit a {activeTab} report to start AI vision analysis and matching.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {reports.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-surface-border bg-surface p-4 hover:border-cyan-500/40 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className="rounded border border-surface-border bg-surface-elevated px-2 py-0.5 text-[11px] font-medium text-slate-300">
                    {ITEM_CATEGORY_LABELS[item.category]}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      item.status === 'POTENTIAL_MATCH'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {item.status.replace('_', ' ')}
                  </span>
                </div>

                {item.images[0] && (
                  <img
                    src={item.images[0].url}
                    alt={item.title}
                    className="mt-3 h-36 w-full rounded-lg border border-surface-border object-cover"
                  />
                )}

                <h2 className="mt-3 text-base font-semibold text-white line-clamp-1">
                  {item.title}
                </h2>
                <p className="mt-1 text-xs text-slate-300 line-clamp-2">{item.description}</p>

                <div className="mt-3 space-y-1 text-xs text-slate-400">
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                    <span className="truncate">{item.locationLabel}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
                    <span>{new Date(item.occurredAt).toLocaleString()}</span>
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-surface-border pt-3">
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <Sparkles className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  {item.aiAnalysis?.status === 'COMPLETED'
                    ? 'Vision Extracted'
                    : item.aiAnalysis?.status === 'FAILED'
                      ? 'Vision Failed'
                      : 'Text Only'}
                </span>

                <Link
                  to={`/reports/${item.reportType}/${item.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
                >
                  Open Case
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border border-surface-border bg-surface px-3 py-1.5 text-xs text-slate-300 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs text-slate-400">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-surface-border bg-surface px-3 py-1.5 text-xs text-slate-300 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
