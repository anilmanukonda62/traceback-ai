import { ReportForm } from '../components/investigation/ReportForm';

export function ReportFoundPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">
          New Evidence · Found Report
        </p>
        <h1 className="mt-1 text-2xl font-bold text-white">Report a Found Item</h1>
        <p className="mt-1 text-sm text-slate-300">
          Upload a photograph and custody details so our Matching Agent can alert potential owners.
        </p>
      </div>

      <ReportForm reportType="found" />
    </div>
  );
}
