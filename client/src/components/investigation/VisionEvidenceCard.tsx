import { AlertTriangle, Cpu, Eye, Sparkles } from 'lucide-react';
import type { AIAnalysisDTO } from '@traceback/shared';

interface VisionEvidenceCardProps {
  analysis: AIAnalysisDTO | null;
}

export function VisionEvidenceCard({ analysis }: VisionEvidenceCardProps) {
  if (!analysis) {
    return (
      <section className="rounded-xl border border-surface-border bg-surface p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
          <Eye className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          Vision Agent Analysis
        </div>
        <p className="mt-2 text-sm text-slate-400">
          No image was attached to this report, so visual attribute extraction was skipped.
        </p>
      </section>
    );
  }

  if (analysis.status === 'FAILED' || !analysis.extractedAttributes) {
    return (
      <section className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          Vision Agent Unavailable / Failed
        </div>
        <p className="mt-2 text-sm text-amber-100/90">
          {analysis.errorMessage ?? 'Gemini Vision could not extract structured attributes for this image.'}
        </p>
        <p className="mt-1 text-xs text-amber-200/70">
          Matching falls back to description, category, location, and time signals.
        </p>
      </section>
    );
  }

  const attrs = analysis.extractedAttributes;
  const confidencePct = Math.round(analysis.confidenceScore * 100);

  return (
    <section
      className="rounded-xl border border-cyan-500/25 bg-surface p-5 space-y-4"
      aria-label="AI Vision extracted evidence"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
            Vision Agent Evidence
          </h2>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {analysis.reusedFromCache && (
            <span className="rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-0.5 text-indigo-300">
              Cached SHA-256
            </span>
          )}
          <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 font-mono text-cyan-200">
            Confidence: {confidencePct}%
          </span>
        </div>
      </div>

      <p className="text-sm text-slate-200">{attrs.descriptionSummary}</p>

      <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
        <div className="rounded-lg border border-surface-border bg-surface-elevated p-3">
          <dt className="text-slate-400">Detected Type</dt>
          <dd className="mt-1 font-medium text-white capitalize">{attrs.subCategory}</dd>
        </div>
        <div className="rounded-lg border border-surface-border bg-surface-elevated p-3">
          <dt className="text-slate-400">Primary Colours</dt>
          <dd className="mt-1 font-medium text-white capitalize">
            {attrs.primaryColors.join(', ') || 'Uncertain'}
          </dd>
        </div>
        <div className="rounded-lg border border-surface-border bg-surface-elevated p-3">
          <dt className="text-slate-400">Brand / Logo</dt>
          <dd className="mt-1 font-medium text-white">{attrs.brandOrLogo ?? 'Not visible'}</dd>
        </div>
        <div className="rounded-lg border border-surface-border bg-surface-elevated p-3">
          <dt className="text-slate-400">Material</dt>
          <dd className="mt-1 font-medium text-white capitalize">
            {attrs.material ?? 'Not specified'}
          </dd>
        </div>
      </dl>

      {(attrs.distinctiveFeatures.length > 0 || attrs.visibleMarkings.length > 0) && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-400">Distinctive Features &amp; Markings</p>
          <div className="flex flex-wrap gap-1.5">
            {[...attrs.distinctiveFeatures, ...attrs.visibleMarkings].map((feat, idx) => (
              <span
                key={`${feat}-${idx}`}
                className="rounded-md border border-surface-border bg-canvas px-2.5 py-1 text-xs text-slate-200"
              >
                {feat}
              </span>
            ))}
          </div>
        </div>
      )}

      {attrs.uncertaintyNotes.length > 0 && (
        <div className="rounded-lg border border-amber-500/20 bg-amber-950/15 p-3 text-xs text-amber-200">
          <p className="font-semibold">Recorded Visual Uncertainty:</p>
          <ul className="mt-1 list-disc list-inside space-y-0.5">
            {attrs.uncertaintyNotes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
        <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          Model: {analysis.modelUsed} · Latency: {analysis.latencyMs}ms
        </span>
      </div>
    </section>
  );
}
