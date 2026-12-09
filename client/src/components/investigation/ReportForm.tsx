import { useState, type ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { AlertCircle, Lock, Loader2, Upload } from 'lucide-react';
import {
  ITEM_CATEGORIES,
  ITEM_CATEGORY_LABELS,
  type ImageAssetDTO,
  type InvestigationSummaryDTO,
  type PublicReportDTO
} from '@traceback/shared';
import { apiRequest } from '../../lib/apiClient';
import { LocationPicker } from '../map/LocationPicker';

interface ReportFormProps {
  reportType: 'lost' | 'found';
}

const BaseReportFormSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  category: z.enum(ITEM_CATEGORIES),
  description: z.string().trim().min(10, 'Please enter at least 10 characters').max(2000),
  locationLabel: z.string().trim().min(2, 'Location is required').max(200),
  lat: z.string().optional(),
  lng: z.string().optional(),
  occurredAtLocal: z.string().min(1, 'Date and time is required'),
  custodyInfo: z.string().optional(),
  privateIdentifyingDetails: z.string().max(1000).optional(),
  alias: z.string().max(80).optional()
});

type ReportFormValues = z.infer<typeof BaseReportFormSchema>;

export function ReportForm({ reportType }: ReportFormProps) {
  const navigate = useNavigate();
  const isLost = reportType === 'lost';
  const [uploadedImage, setUploadedImage] = useState<ImageAssetDTO | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const defaultLocalDate = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting }
  } = useForm<ReportFormValues>({
    resolver: zodResolver(BaseReportFormSchema),
    defaultValues: {
      category: 'ELECTRONICS',
      occurredAtLocal: defaultLocalDate
    }
  });

  const latWatch = watch('lat');
  const lngWatch = watch('lng');
  const parsedLat = latWatch && Number.isFinite(Number(latWatch)) ? Number(latWatch) : undefined;
  const parsedLng = lngWatch && Number.isFinite(Number(lngWatch)) ? Number(lngWatch) : undefined;

  async function handleImageChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitError(null);
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await apiRequest<ImageAssetDTO>('/uploads/image', {
        method: 'POST',
        body: formData
      });
      if (res.data) {
        setUploadedImage(res.data);
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setIsUploading(false);
    }
  }

  async function onSubmit(values: ReportFormValues) {
    setSubmitError(null);
    if (!isLost && (!values.custodyInfo || values.custodyInfo.trim().length < 2)) {
      setSubmitError('Custody / handover location is required for found items.');
      return;
    }

    const latNum = values.lat ? Number(values.lat) : NaN;
    const lngNum = values.lng ? Number(values.lng) : NaN;
    const hasValidCoords = Number.isFinite(latNum) && Number.isFinite(lngNum);

    const occurredIso = new Date(values.occurredAtLocal).toISOString();
    const endpoint = isLost ? '/lost-items' : '/found-items';
    const payload = isLost
      ? {
          title: values.title,
          category: values.category,
          description: values.description,
          imageAssetIds: uploadedImage ? [uploadedImage.id] : [],
          locationLabel: values.locationLabel,
          ...(hasValidCoords ? { geoCoordinates: { lat: latNum, lng: lngNum } } : {}),
          lostAt: occurredIso,
          privateIdentifyingDetails: values.privateIdentifyingDetails ?? '',
          reporterAlias: values.alias || undefined
        }
      : {
          title: values.title,
          category: values.category,
          description: values.description,
          imageAssetIds: uploadedImage ? [uploadedImage.id] : [],
          locationLabel: values.locationLabel,
          ...(hasValidCoords ? { geoCoordinates: { lat: latNum, lng: lngNum } } : {}),
          foundAt: occurredIso,
          custodyInfo: values.custodyInfo?.trim() ?? '',
          privateIdentifyingDetails: values.privateIdentifyingDetails ?? '',
          finderAlias: values.alias || undefined
        };

    try {
      const res = await apiRequest<{
        report: PublicReportDTO;
        investigation: InvestigationSummaryDTO | null;
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      if (res.data?.report) {
        navigate(`/reports/${reportType}/${res.data.report.id}`);
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit report');
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-xl border border-surface-border bg-surface p-6 space-y-5"
      noValidate
    >
      {submitError && (
        <div
          className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-950/30 p-3 text-sm text-red-200"
          role="alert"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="item-title" className="block text-sm font-medium text-slate-200">
            Item Title *
          </label>
          <input
            id="item-title"
            type="text"
            placeholder={isLost ? 'e.g., Black Sony WF-1000XM5 Earbuds' : 'e.g., Black Sony Earbuds Case'}
            {...register('title')}
            className="mt-1.5 w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-white placeholder:text-slate-500"
          />
          {errors.title && (
            <p className="mt-1 text-xs text-red-400">{errors.title.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="item-category" className="block text-sm font-medium text-slate-200">
            Category *
          </label>
          <select
            id="item-category"
            {...register('category')}
            className="mt-1.5 w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-white"
          >
            {ITEM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {ITEM_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="item-description" className="block text-sm font-medium text-slate-200">
          Public Description *
        </label>
        <textarea
          id="item-description"
          rows={3}
          placeholder="Describe colour, brand, condition, and visible markings (avoid sharing private serial numbers here)."
          {...register('description')}
          className="mt-1.5 w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-white placeholder:text-slate-500"
        />
        {errors.description && (
          <p className="mt-1 text-xs text-red-400">{errors.description.message}</p>
        )}
      </div>

      <div>
        <label htmlFor="item-image" className="block text-sm font-medium text-slate-200">
          Item Photograph (Analyzed by Gemini Vision Agent)
        </label>
        <div className="mt-1.5 flex flex-wrap items-center gap-4 rounded-lg border border-dashed border-surface-border bg-canvas/60 p-4">
          <label
            htmlFor="item-image"
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
          >
            {isUploading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4" aria-hidden="true" />
            )}
            {isUploading ? 'Validating & Uploading...' : 'Choose JPEG / PNG / WEBP'}
          </label>
          <input
            id="item-image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImageChange}
            className="sr-only"
          />
          {uploadedImage ? (
            <div className="flex items-center gap-3">
              <img
                src={uploadedImage.url}
                alt="Uploaded item preview"
                className="h-14 w-14 rounded-lg border border-surface-border object-cover"
              />
              <div className="text-xs text-slate-300">
                <p className="font-medium text-emerald-300">Image validated &amp; attached</p>
                <p className="font-mono text-[11px] text-slate-400">
                  SHA-256: {uploadedImage.sha256Hash.slice(0, 14)}...
                </p>
              </div>
            </div>
          ) : (
            <span className="text-xs text-slate-400">Max 5 MB · Magic-byte verified</span>
          )}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="location-label" className="block text-sm font-medium text-slate-200">
            {isLost ? 'Last Seen Location *' : 'Found Location *'}
          </label>
          <input
            id="location-label"
            type="text"
            placeholder="e.g., Aurora University Library 2nd Floor"
            {...register('locationLabel')}
            className="mt-1.5 w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-white placeholder:text-slate-500"
          />
          {errors.locationLabel && (
            <p className="mt-1 text-xs text-red-400">{errors.locationLabel.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="occurred-at" className="block text-sm font-medium text-slate-200">
            {isLost ? 'Approximate Lost Date & Time *' : 'Found Date & Time *'}
          </label>
          <input
            id="occurred-at"
            type="datetime-local"
            {...register('occurredAtLocal')}
            className="mt-1.5 w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-white"
          />
          {errors.occurredAtLocal && (
            <p className="mt-1 text-xs text-red-400">{errors.occurredAtLocal.message}</p>
          )}
        </div>
      </div>

      <LocationPicker
        lat={parsedLat}
        lng={parsedLng}
        onSelect={(latVal, lngVal) => {
          setValue('lat', String(latVal));
          setValue('lng', String(lngVal));
        }}
      />

      <div className="grid gap-5 sm:grid-cols-3">
        <div>
          <label htmlFor="geo-lat" className="block text-xs font-medium text-slate-400">
            Latitude (Optional)
          </label>
          <input
            id="geo-lat"
            type="text"
            placeholder="e.g., 17.4450"
            {...register('lat')}
            className="mt-1 w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-sm text-white placeholder:text-slate-600"
          />
        </div>
        <div>
          <label htmlFor="geo-lng" className="block text-xs font-medium text-slate-400">
            Longitude (Optional)
          </label>
          <input
            id="geo-lng"
            type="text"
            placeholder="e.g., 78.3490"
            {...register('lng')}
            className="mt-1 w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-sm text-white placeholder:text-slate-600"
          />
        </div>
        <div>
          <label htmlFor="reporter-alias" className="block text-xs font-medium text-slate-400">
            Display Alias (Optional)
          </label>
          <input
            id="reporter-alias"
            type="text"
            placeholder="e.g., Campus Student"
            {...register('alias')}
            className="mt-1 w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-sm text-white placeholder:text-slate-600"
          />
        </div>
      </div>

      {!isLost && (
        <div>
          <label htmlFor="custody-info" className="block text-sm font-medium text-slate-200">
            Current Custody / Handover Point *
          </label>
          <input
            id="custody-info"
            type="text"
            placeholder="e.g., Submitted to Main Gate Security Desk"
            {...register('custodyInfo')}
            className="mt-1.5 w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-white placeholder:text-slate-500"
          />
        </div>
      )}

      <div className="rounded-lg border border-indigo-500/30 bg-indigo-950/15 p-4">
        <label
          htmlFor="private-details"
          className="flex items-center gap-2 text-sm font-medium text-indigo-200"
        >
          <Lock className="h-4 w-4 text-indigo-400" aria-hidden="true" />
          Protected Identifying Details (Private Evidence — Never Public)
        </label>
        <p className="mt-1 text-xs text-slate-400">
          Add hidden marks, contents, or serial digits used solely for ownership verification. Never returned in public feeds.
        </p>
        <textarea
          id="private-details"
          rows={2}
          placeholder="e.g., Blue star sticker inside case lid; engraving 'A.K.' on hinge"
          {...register('privateIdentifyingDetails')}
          className="mt-2 w-full rounded-lg border border-indigo-500/30 bg-canvas px-3.5 py-2 text-sm text-white placeholder:text-slate-500"
        />
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isSubmitting || isUploading}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {isSubmitting
            ? 'Analysing & Matching...'
            : isLost
              ? 'Submit Lost Report & Run Investigation'
              : 'Submit Found Report & Run Matching'}
        </button>
      </div>
    </form>
  );
}
