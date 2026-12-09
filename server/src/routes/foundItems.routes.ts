import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  CreateFoundItemSchema,
  ITEM_CATEGORIES,
  type ApiResponse,
  type InvestigationSummaryDTO,
  type PublicReportDTO
} from '@traceback/shared';
import { logger } from '../config/logger.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { aiTriggerRateLimiter } from '../middleware/rateLimiter.js';
import { assertOwnerOrStaff } from '../middleware/rbac.js';
import { assertValidObjectId, validateRequest } from '../middleware/validate.js';
import { FoundItem } from '../models/FoundItem.js';
import { ImageAsset } from '../models/ImageAsset.js';
import { hydrateReportsToPublicDTOs } from '../serializers/reportHydrator.js';
import { orchestrateReportInvestigation } from '../services/agents/orchestrator.js';
import { recordAuditLog } from '../services/auditService.js';

export const foundItemsRouter = Router();

const ListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  category: z.enum(ITEM_CATEGORIES).optional(),
  q: z.string().trim().max(100).optional()
});

foundItemsRouter.post(
  '/',
  requireAuth,
  validateRequest({ body: CreateFoundItemSchema }),
  async (req, res, next) => {
    try {
      const input = req.body;
      const validIds = input.imageAssetIds.filter((id: string) =>
        mongoose.Types.ObjectId.isValid(id)
      );
      if (validIds.length !== input.imageAssetIds.length) {
        throw new AppError(400, 'INVALID_IMAGE_ID', 'One or more imageAssetIds are invalid');
      }

      if (validIds.length > 0) {
        const count = await ImageAsset.countDocuments({ _id: { $in: validIds } });
        if (count !== validIds.length) {
          throw new AppError(404, 'IMAGE_NOT_FOUND', 'Referenced image asset not found');
        }
      }

      const created = await FoundItem.create({
        finderId: req.user!.id,
        title: input.title,
        category: input.category,
        description: input.description,
        imageAssetIds: validIds,
        locationLabel: input.locationLabel,
        geoCoordinates: input.geoCoordinates,
        foundAt: new Date(input.foundAt),
        custodyInfo: input.custodyInfo,
        privateIdentifyingDetails: input.privateIdentifyingDetails,
        finderAlias: input.finderAlias ?? req.user!.name,
        status: 'SUBMITTED'
      });

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'FOUND_ITEM_CREATED',
        entityType: 'FoundItem',
        entityId: created._id.toString()
      });

      logger.info('Created found item report', {
        reportId: created._id.toString(),
        category: created.category,
        hasImages: validIds.length > 0
      });

      let investigation: InvestigationSummaryDTO | null = null;
      try {
        investigation = await orchestrateReportInvestigation('found', created._id.toString());
      } catch (err) {
        logger.warn('Automatic investigation encountered an error', {
          reportId: created._id.toString(),
          error: err instanceof Error ? err.message : String(err)
        });
      }

      const refreshed = (await FoundItem.findById(created._id)) ?? created;
      const [reportDTO] = await hydrateReportsToPublicDTOs('found', [refreshed]);

      const response: ApiResponse<{
        report: PublicReportDTO;
        investigation: InvestigationSummaryDTO | null;
      }> = {
        success: true,
        data: { report: reportDTO, investigation }
      };
      res.status(201).json(response);
    } catch (err) {
      next(err);
    }
  }
);

foundItemsRouter.get('/', validateRequest({ query: ListQuerySchema }), async (req, res, next) => {
  try {
    const { page, limit, category, q } = req.query as unknown as z.infer<typeof ListQuerySchema>;
    const filter: Record<string, unknown> = {};
    if (category) filter.category = category;
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { title: { $regex: escaped, $options: 'i' } },
        { description: { $regex: escaped, $options: 'i' } },
        { locationLabel: { $regex: escaped, $options: 'i' } }
      ];
    }

    const [items, total] = await Promise.all([
      FoundItem.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      FoundItem.countDocuments(filter)
    ]);

    const data = await hydrateReportsToPublicDTOs('found', items);
    const response: ApiResponse<PublicReportDTO[]> = {
      success: true,
      data,
      meta: { page, limit, total }
    };
    res.status(200).json(response);
  } catch (err) {
    next(err);
  }
});

foundItemsRouter.get('/:id', async (req, res, next) => {
  try {
    const id = assertValidObjectId(req.params.id, 'found item ID');
    const item = await FoundItem.findById(id);
    if (!item) {
      throw new AppError(404, 'REPORT_NOT_FOUND', 'Found item report not found');
    }

    const [dto] = await hydrateReportsToPublicDTOs('found', [item]);
    res.status(200).json({ success: true, data: dto });
  } catch (err) {
    next(err);
  }
});

foundItemsRouter.patch(
  '/:id',
  requireAuth,
  validateRequest({ body: CreateFoundItemSchema.partial() }),
  async (req, res, next) => {
    try {
      const id = assertValidObjectId(req.params.id, 'found item ID');
      const item = await FoundItem.findById(id);
      if (!item) {
        throw new AppError(404, 'REPORT_NOT_FOUND', 'Found item report not found');
      }
      assertOwnerOrStaff(item.finderId, req.user!);

      const allowed = ['title', 'category', 'description', 'locationLabel', 'geoCoordinates', 'custodyInfo', 'privateIdentifyingDetails'] as const;
      for (const field of allowed) {
        if (req.body[field] !== undefined) {
          (item as unknown as Record<string, unknown>)[field] = req.body[field];
        }
      }
      if (req.body.foundAt) item.foundAt = new Date(req.body.foundAt);
      await item.save();

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'FOUND_ITEM_UPDATED',
        entityType: 'FoundItem',
        entityId: item._id.toString()
      });

      const [dto] = await hydrateReportsToPublicDTOs('found', [item]);
      res.status(200).json({ success: true, data: dto });
    } catch (err) {
      next(err);
    }
  }
);

foundItemsRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = assertValidObjectId(req.params.id, 'found item ID');
    const item = await FoundItem.findById(id);
    if (!item) {
      throw new AppError(404, 'REPORT_NOT_FOUND', 'Found item report not found');
    }
    assertOwnerOrStaff(item.finderId, req.user!);

    item.status = 'CANCELLED';
    await item.save();

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'FOUND_ITEM_CANCELLED',
      entityType: 'FoundItem',
      entityId: item._id.toString(),
      newState: 'CANCELLED'
    });

    res.status(200).json({ success: true, data: { id: item._id.toString(), status: 'CANCELLED' } });
  } catch (err) {
    next(err);
  }
});

foundItemsRouter.post('/:id/investigate', requireAuth, aiTriggerRateLimiter, async (req, res, next) => {
  try {
    const id = assertValidObjectId(req.params.id, 'found item ID');
    const item = await FoundItem.findById(id);
    if (!item) {
      throw new AppError(404, 'REPORT_NOT_FOUND', 'Found item report not found');
    }
    assertOwnerOrStaff(item.finderId, req.user!);

    const investigation = await orchestrateReportInvestigation('found', id);
    res.status(200).json({ success: true, data: investigation });
  } catch (err) {
    next(err);
  }
});
