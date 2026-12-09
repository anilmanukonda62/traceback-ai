import type { ExtractedVisualAttributesDTO, ItemCategory } from '@traceback/shared';

export interface ContradictionCheckInput {
  lostCategory: ItemCategory;
  foundCategory: ItemCategory;
  lostVisual: ExtractedVisualAttributesDTO | null;
  foundVisual: ExtractedVisualAttributesDTO | null;
  lostVisionConfidence: number;
  foundVisionConfidence: number;
  locationContradiction?: string;
  timeContradiction?: string;
}

export interface ContradictionCheckResult {
  hasCriticalContradiction: boolean;
  contradictoryEvidence: string[];
  scoreCap: number; // 100 when no critical contradiction; <= 35 when contradicted
}

const RELATED_CATEGORY_GROUPS: Array<Set<ItemCategory>> = [
  new Set(['WALLET_AND_CARDS', 'DOCUMENTS_AND_IDS', 'BAGS_AND_LUGGAGE']),
  new Set(['ELECTRONICS', 'BAGS_AND_LUGGAGE']),
  new Set(['JEWELLERY_AND_WATCHES', 'CLOTHING_AND_ACCESSORIES']),
  new Set(['OTHER'])
];

export function areCategoriesCompatible(a: ItemCategory, b: ItemCategory): boolean {
  if (a === b || a === 'OTHER' || b === 'OTHER') {
    return true;
  }
  return RELATED_CATEGORY_GROUPS.some((group) => group.has(a) && group.has(b));
}

function normalizeToken(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

export function evaluateContradictions(
  input: ContradictionCheckInput
): ContradictionCheckResult {
  const contradictions: string[] = [];
  let hasCriticalContradiction = false;

  if (input.timeContradiction) {
    hasCriticalContradiction = true;
    contradictions.push(input.timeContradiction);
  }

  if (input.locationContradiction) {
    hasCriticalContradiction = true;
    contradictions.push(input.locationContradiction);
  }

  if (!areCategoriesCompatible(input.lostCategory, input.foundCategory)) {
    hasCriticalContradiction = true;
    contradictions.push(
      `Incompatible item categories (${input.lostCategory} vs ${input.foundCategory})`
    );
  }

  const lostBrand = normalizeToken(input.lostVisual?.brandOrLogo);
  const foundBrand = normalizeToken(input.foundVisual?.brandOrLogo);
  if (
    lostBrand &&
    foundBrand &&
    lostBrand !== 'unknown' &&
    foundBrand !== 'unknown' &&
    lostBrand !== foundBrand &&
    !lostBrand.includes(foundBrand) &&
    !foundBrand.includes(lostBrand)
  ) {
    hasCriticalContradiction = true;
    contradictions.push(
      `Conflicting visible brands ("${input.lostVisual?.brandOrLogo}" vs "${input.foundVisual?.brandOrLogo}")`
    );
  }

  if (
    input.lostVisual &&
    input.foundVisual &&
    input.lostVisionConfidence >= 0.7 &&
    input.foundVisionConfidence >= 0.7 &&
    input.lostVisual.primaryColors.length > 0 &&
    input.foundVisual.primaryColors.length > 0
  ) {
    const lostColors = new Set(input.lostVisual.primaryColors.map((c) => c.toLowerCase().trim()));
    const foundColors = new Set(input.foundVisual.primaryColors.map((c) => c.toLowerCase().trim()));
    const shared = [...lostColors].some((c) => foundColors.has(c));
    if (!shared) {
      contradictions.push(
        `Primary colour mismatch ([${input.lostVisual.primaryColors.join(', ')}] vs [${input.foundVisual.primaryColors.join(', ')}])`
      );
      // Strong visual color mismatch on high-confidence images caps score heavily
      hasCriticalContradiction = true;
    }
  }

  return {
    hasCriticalContradiction,
    contradictoryEvidence: contradictions,
    scoreCap: hasCriticalContradiction ? 35 : 100
  };
}
