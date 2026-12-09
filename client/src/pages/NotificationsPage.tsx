import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Bell, Check, CheckCheck, Loader2, SlidersHorizontal } from 'lucide-react';
import type { NotificationDTO, NotificationPreferencesDTO } from '@traceback/shared';
import { useAuth } from '../hooks/useAuth';
import { apiRequest } from '../lib/apiClient';

const PREFERENCE_OPTIONS: Array<{
  key: keyof NotificationPreferencesDTO;
  label: string;
  description: string;
  staffOnly?: boolean;
}> = [
  {
    key: 'inAppEnabled',
    label: 'Enable In-App Notifications',
    description: 'Master switch for all real-time alerts from the Notification Agent.'
  },
  {
    key: 'matchAlerts',
    label: 'Potential Match Alerts',
    description: 'Notify when the Matching Agent identifies a viable lost-to-found candidate.'
  },
  {
    key: 'claimUpdates',
    label: 'Claim & Verification Updates',
    description: 'Notify when claims start, verification is needed, or a decision is made.'
  },
  {
    key: 'recoveryUpdates',
    label: 'Handover & Recovery Updates',
    description: 'Notify when handover is scheduled or item recovery is confirmed.'
  },
  {
    key: 'investigationUpdates',
    label: 'Investigation Status Summaries',
    description: 'Notify when an investigation completes with zero matches or warnings.'
  },
  {
    key: 'reviewerAlerts',
    label: 'Reviewer Escalation Alerts',
    description: 'Notify authorised reviewers when claims require human oversight.',
    staffOnly: true
  }
];

export function NotificationsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const notifQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiRequest<NotificationDTO[]>('/notifications')
  });

  const prefsQuery = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: () => apiRequest<NotificationPreferencesDTO>('/notifications/preferences')
  });

  const updatePrefMutation = useMutation({
    mutationFn: (patch: Partial<NotificationPreferencesDTO>) =>
      apiRequest<NotificationPreferencesDTO>('/notifications/preferences', {
        method: 'PATCH',
        body: JSON.stringify(patch)
      }),
    onSuccess: (res) => {
      if (res.data) {
        queryClient.setQueryData(['notification-preferences'], res);
      }
    }
  });

  const markOneMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<NotificationDTO>(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] })
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiRequest('/notifications/read-all', { method: 'PATCH' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] })
  });

  const notifications = notifQuery.data?.data ?? [];
  const prefs = prefsQuery.data?.data;
  const isStaff = user?.role === 'reviewer' || user?.role === 'admin';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
            Notification Agent · Alerts &amp; Preferences
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Notification Centre</h1>
        </div>
        {notifications.some((n) => !n.isRead) && (
          <button
            type="button"
            onClick={() => markAllMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-surface-elevated"
          >
            <CheckCheck className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            Mark All Read
          </button>
        )}
      </div>

      {prefs && (
        <section
          className="rounded-xl border border-surface-border bg-surface p-5 space-y-3"
          aria-label="Notification preferences"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-indigo-400" aria-hidden="true" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-white">
                Notification Preferences
              </h2>
            </div>
            {updatePrefMutation.isPending && (
              <span className="text-xs text-cyan-300">Saving...</span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {PREFERENCE_OPTIONS.filter((opt) => !opt.staffOnly || isStaff).map((opt) => {
              const checked = prefs[opt.key];
              return (
                <label
                  key={opt.key}
                  className="flex items-start justify-between gap-3 rounded-lg border border-surface-border bg-canvas/60 p-3 cursor-pointer hover:border-cyan-500/30"
                >
                  <div>
                    <span className="block text-xs font-semibold text-white">{opt.label}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">
                      {opt.description}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={updatePrefMutation.isPending}
                    onChange={(e) =>
                      updatePrefMutation.mutate({ [opt.key]: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-surface-border bg-canvas text-cyan-500"
                  />
                </label>
              );
            })}
          </div>
        </section>
      )}

      {notifQuery.isLoading ? (
        <div className="flex items-center gap-2 py-12 text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading notifications...
        </div>
      ) : notifications.length === 0 ? (
        <div className="rounded-xl border border-surface-border bg-surface p-8 text-center">
          <Bell className="mx-auto h-6 w-6 text-slate-500" aria-hidden="true" />
          <p className="mt-2 text-sm text-slate-300">No notifications yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <article
              key={n.id}
              className={`rounded-xl border p-4 flex flex-wrap items-start justify-between gap-4 ${
                n.isRead
                  ? 'border-surface-border bg-surface/60 opacity-85'
                  : 'border-cyan-500/35 bg-surface'
              }`}
            >
              <div className="space-y-1.5 flex-1 min-w-[220px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-surface-elevated px-2 py-0.5 text-[10px] font-semibold uppercase text-cyan-300">
                    {n.type.replace('_', ' ')}
                  </span>
                  {!n.isRead && (
                    <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                      Unread
                    </span>
                  )}
                  <span className="text-[11px] text-slate-400">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </div>
                <h2 className="text-sm font-semibold text-white">{n.title}</h2>
                <p className="text-xs text-slate-300">{n.message}</p>
              </div>

              <div className="flex items-center gap-2">
                {n.actionUrl && (
                  <Link
                    to={n.actionUrl}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20"
                  >
                    Open
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => markOneMutation.mutate(n.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-surface-border px-2.5 py-1 text-xs text-slate-300 hover:bg-surface-elevated"
                  >
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    Read
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
