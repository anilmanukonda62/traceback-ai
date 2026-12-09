import { z } from 'zod';
import { ITEM_CATEGORIES } from '../categories.js';

export const GeoCoordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180)
});

export const CreateLostItemSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  category: z.enum(ITEM_CATEGORIES),
  description: z.string().trim().min(10, 'Provide at least 10 characters of description').max(2000),
  imageAssetIds: z.array(z.string().min(1)).max(3).default([]),
  locationLabel: z.string().trim().min(2, 'Location description is required').max(200),
  geoCoordinates: GeoCoordinatesSchema.optional(),
  lostAt: z.string().datetime({ message: 'Valid ISO date-time is required' }),
  privateIdentifyingDetails: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .default(''),
  reporterAlias: z.string().trim().max(80).optional()
});

export const CreateFoundItemSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  category: z.enum(ITEM_CATEGORIES),
  description: z.string().trim().min(10, 'Provide at least 10 characters of description').max(2000),
  imageAssetIds: z.array(z.string().min(1)).max(3).default([]),
  locationLabel: z.string().trim().min(2, 'Found location is required').max(200),
  geoCoordinates: GeoCoordinatesSchema.optional(),
  foundAt: z.string().datetime({ message: 'Valid ISO date-time is required' }),
  custodyInfo: z.string().trim().min(2, 'Custody or handover point is required').max(300),
  privateIdentifyingDetails: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .default(''),
  finderAlias: z.string().trim().max(80).optional()
});

export type CreateLostItemInput = z.infer<typeof CreateLostItemSchema>;
export type CreateFoundItemInput = z.infer<typeof CreateFoundItemSchema>;

export interface ImageAssetDTO {
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hash: string;
}

export interface ExtractedVisualAttributesDTO {
  objectCategory: (typeof ITEM_CATEGORIES)[number];
  subCategory: string;
  primaryColors: string[];
  secondaryColors: string[];
  brandOrLogo: string | null;
  visibleMarkings: string[];
  material: string | null;
  shape: string | null;
  condition: string | null;
  distinctiveFeatures: string[];
  textOnObject: string[];
  descriptionSummary: string;
  uncertaintyNotes: string[];
}

export interface AIAnalysisDTO {
  id: string;
  imageAssetId: string;
  modelUsed: string;
  status: 'COMPLETED' | 'FAILED';
  reusedFromCache: boolean;
  confidenceScore: number;
  extractedAttributes: ExtractedVisualAttributesDTO | null;
  errorMessage?: string;
  latencyMs: number;
  createdAt: string;
}

export interface PublicReportDTO {
  id: string;
  reportType: 'lost' | 'found';
  title: string;
  category: (typeof ITEM_CATEGORIES)[number];
  description: string;
  locationLabel: string;
  hasCoordinates: boolean;
  occurredAt: string;
  custodyInfo?: string;
  status: string;
  reporterLabel?: string;
  images: ImageAssetDTO[];
  aiAnalysis: AIAnalysisDTO | null;
  isDemoData: boolean;
  createdAt: string;
}
