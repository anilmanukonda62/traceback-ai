import { ReportForm } from '../components/investigation/ReportForm';

export function ReportLostPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
          New Investigation · Lost Report
        </p>
        <h1 className="mt-1 text-2xl font-bold text-white">Report a Lost Item</h1>
        <p className="mt-1 text-sm text-slate-300">
          Provide clear details and an image if available. TRACEBACK AI will extract visual
          traits and scan found items automatically.
        </p>
      </div>

      <ReportForm reportType="lost" />
    </div>
  );
}
