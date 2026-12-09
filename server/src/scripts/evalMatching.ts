import type { MatchableItemInput } from '../services/matching/hybridMatcher.js';
import { evaluateHybridMatch } from '../services/matching/hybridMatcher.js';

interface BenchmarkCase {
  id: string;
  scenarioType: string;
  label: boolean;
  lost: MatchableItemInput;
  found: MatchableItemInput;
}

const BASE_TIME = new Date('2026-12-01T10:00:00.000Z');
const hoursAfter = (h: number) => new Date(BASE_TIME.getTime() + h * 3600000);

const BENCHMARK_CASES: BenchmarkCase[] = [
  {
    id: 'M1_sony_earbuds_exact',
    scenarioType: 'genuine_match',
    label: true,
    lost: {
      id: 'L1',
      title: 'Black Sony WF-1000XM5 Earbuds Case',
      category: 'ELECTRONICS',
      description: 'Matte black Sony wireless earbuds charging case with tiny scratch near USB-C port',
      locationLabel: 'Aurora Library Reading Room 2F',
      geoCoordinates: { lat: 17.445, lng: 78.349 },
      occurredAt: BASE_TIME,
      visionConfidence: 0.92,
      visualAttributes: {
        objectCategory: 'ELECTRONICS',
        subCategory: 'wireless earbuds case',
        primaryColors: ['black'],
        secondaryColors: ['silver'],
        brandOrLogo: 'Sony',
        visibleMarkings: ['scuff near charging port'],
        material: 'matte plastic',
        shape: 'oval pill',
        condition: 'good',
        distinctiveFeatures: ['small scratch near USB-C'],
        textOnObject: ['SONY'],
        descriptionSummary: 'Black Sony wireless earbuds charging case with minor bottom scuff',
        uncertaintyNotes: []
      }
    },
    found: {
      id: 'F1',
      title: 'Sony black earbuds charging case',
      category: 'ELECTRONICS',
      description: 'Found Sony matte black earbuds case on reading desk second floor library',
      locationLabel: 'Aurora University Library 2nd Floor',
      geoCoordinates: { lat: 17.4452, lng: 78.3491 },
      occurredAt: hoursAfter(3),
      visionConfidence: 0.9,
      visualAttributes: {
        objectCategory: 'ELECTRONICS',
        subCategory: 'earbuds charging case',
        primaryColors: ['black'],
        secondaryColors: [],
        brandOrLogo: 'Sony',
        visibleMarkings: ['light scratch on bottom'],
        material: 'matte plastic',
        shape: 'oval',
        condition: 'good',
        distinctiveFeatures: ['scratch near USB-C'],
        textOnObject: ['SONY'],
        descriptionSummary: 'Black Sony earbuds case with minor scratch near port',
        uncertaintyNotes: []
      }
    }
  },
  {
    id: 'M2_leather_wallet_delayed_report',
    scenarioType: 'different_reporting_times',
    label: true,
    lost: {
      id: 'L2',
      title: 'Brown Fossil Leather Bifold Wallet',
      category: 'WALLET_AND_CARDS',
      description: 'Dark brown leather wallet with worn corner stitching near cafeteria',
      locationLabel: 'Main Campus Cafeteria',
      geoCoordinates: { lat: 17.444, lng: 78.348 },
      occurredAt: BASE_TIME,
      visionConfidence: 0.88,
      visualAttributes: {
        objectCategory: 'WALLET_AND_CARDS',
        subCategory: 'bifold wallet',
        primaryColors: ['brown'],
        secondaryColors: [],
        brandOrLogo: 'Fossil',
        visibleMarkings: ['worn corner stitching'],
        material: 'leather',
        shape: 'rectangular',
        condition: 'worn',
        distinctiveFeatures: ['embossed logo', 'worn stitching'],
        textOnObject: ['FOSSIL'],
        descriptionSummary: 'Dark brown Fossil leather bifold wallet',
        uncertaintyNotes: []
      }
    },
    found: {
      id: 'F2',
      title: 'Dark brown leather wallet',
      category: 'WALLET_AND_CARDS',
      description: 'Found brown Fossil wallet under table outside cafeteria',
      locationLabel: 'Cafeteria Courtyard',
      geoCoordinates: { lat: 17.4443, lng: 78.3482 },
      occurredAt: hoursAfter(72), // 3 days later
      visionConfidence: 0.85,
      visualAttributes: {
        objectCategory: 'WALLET_AND_CARDS',
        subCategory: 'leather wallet',
        primaryColors: ['brown'],
        secondaryColors: [],
        brandOrLogo: 'Fossil',
        visibleMarkings: ['frayed corner thread'],
        material: 'leather',
        shape: 'rectangular',
        condition: 'used',
        distinctiveFeatures: ['Fossil stamp'],
        textOnObject: ['FOSSIL'],
        descriptionSummary: 'Brown Fossil leather wallet',
        uncertaintyNotes: []
      }
    }
  },
  {
    id: 'M3_blue_hydroflask_missing_attributes',
    scenarioType: 'missing_attributes_no_gps',
    label: true,
    lost: {
      id: 'L3',
      title: 'Navy Blue Insulated Water Bottle with Mountain Sticker',
      category: 'SPORTS_AND_PERSONAL',
      description: 'Navy blue stainless bottle 32oz with white mountain decal on side',
      locationLabel: 'Basketball Court Bleachers',
      occurredAt: BASE_TIME,
      visionConfidence: 0.86,
      visualAttributes: {
        objectCategory: 'SPORTS_AND_PERSONAL',
        subCategory: 'water bottle',
        primaryColors: ['blue'],
        secondaryColors: ['white'],
        brandOrLogo: 'Hydro Flask',
        visibleMarkings: ['mountain sticker'],
        material: 'stainless steel',
        shape: 'cylindrical',
        condition: 'good',
        distinctiveFeatures: ['white mountain sticker'],
        textOnObject: [],
        descriptionSummary: 'Navy blue insulated steel bottle with white mountain decal',
        uncertaintyNotes: []
      }
    },
    found: {
      id: 'F3',
      title: 'Blue metal water bottle with decal',
      category: 'SPORTS_AND_PERSONAL',
      description: 'Found blue Hydro Flask bottle near sports complex bleachers with mountain sticker',
      locationLabel: 'Sports Complex Basketball Bleachers',
      occurredAt: hoursAfter(5),
      visionConfidence: 0.84,
      visualAttributes: {
        objectCategory: 'SPORTS_AND_PERSONAL',
        subCategory: 'water bottle',
        primaryColors: ['blue'],
        secondaryColors: ['white'],
        brandOrLogo: 'Hydro Flask',
        visibleMarkings: ['white mountain sticker'],
        material: 'stainless steel',
        shape: 'cylinder',
        condition: 'good',
        distinctiveFeatures: ['mountain decal'],
        textOnObject: [],
        descriptionSummary: 'Blue Hydro Flask water bottle with mountain sticker',
        uncertaintyNotes: []
      }
    }
  },
  {
    id: 'M4_rayban_glasses_low_quality_photo',
    scenarioType: 'low_quality_photo',
    label: true,
    lost: {
      id: 'L4',
      title: 'Tortoiseshell Ray-Ban Eyeglasses in Hard Case',
      category: 'EYEWEAR',
      description: 'Prescription tortoiseshell frame glasses inside black hard snap case',
      locationLabel: 'Auditorium Row C',
      geoCoordinates: { lat: 17.446, lng: 78.35 },
      occurredAt: BASE_TIME,
      visionConfidence: 0.42,
      visualAttributes: {
        objectCategory: 'EYEWEAR',
        subCategory: 'eyeglasses',
        primaryColors: ['brown'],
        secondaryColors: [],
        brandOrLogo: null,
        visibleMarkings: [],
        material: 'acetate',
        shape: 'rectangular',
        condition: null,
        distinctiveFeatures: ['tortoiseshell pattern'],
        textOnObject: [],
        descriptionSummary: 'Blurry dark photo of brown eyeglasses',
        uncertaintyNotes: ['Low lighting and slight motion blur; brand logo unreadable']
      }
    },
    found: {
      id: 'F4',
      title: 'Ray-Ban prescription glasses in black case',
      category: 'EYEWEAR',
      description: 'Found tortoiseshell glasses in black hard case in main auditorium',
      locationLabel: 'Main Auditorium',
      geoCoordinates: { lat: 17.4461, lng: 78.3501 },
      occurredAt: hoursAfter(1.5),
      visionConfidence: 0.8,
      visualAttributes: {
        objectCategory: 'EYEWEAR',
        subCategory: 'eyeglasses',
        primaryColors: ['brown', 'black'],
        secondaryColors: [],
        brandOrLogo: 'Ray-Ban',
        visibleMarkings: [],
        material: 'acetate',
        shape: 'rectangular',
        condition: 'good',
        distinctiveFeatures: ['tortoiseshell frame'],
        textOnObject: ['Ray-Ban'],
        descriptionSummary: 'Tortoiseshell Ray-Ban eyeglasses inside hard case',
        uncertaintyNotes: []
      }
    }
  },
  {
    id: 'NM1_different_brand_similar_item',
    scenarioType: 'different_brands',
    label: false,
    lost: {
      id: 'L5',
      title: 'Black Sony Earbuds Case',
      category: 'ELECTRONICS',
      description: 'Black wireless earbuds charging case lost in library',
      locationLabel: 'Aurora Library',
      geoCoordinates: { lat: 17.445, lng: 78.349 },
      occurredAt: BASE_TIME,
      visionConfidence: 0.9,
      visualAttributes: {
        objectCategory: 'ELECTRONICS',
        subCategory: 'earbuds case',
        primaryColors: ['black'],
        secondaryColors: [],
        brandOrLogo: 'Sony',
        visibleMarkings: [],
        material: 'plastic',
        shape: 'oval',
        condition: 'good',
        distinctiveFeatures: [],
        textOnObject: ['SONY'],
        descriptionSummary: 'Black Sony earbuds case',
        uncertaintyNotes: []
      }
    },
    found: {
      id: 'F5',
      title: 'Black Apple AirPods Case',
      category: 'ELECTRONICS',
      description: 'Black wireless earbuds charging case found in library',
      locationLabel: 'Aurora Library',
      geoCoordinates: { lat: 17.445, lng: 78.349 },
      occurredAt: hoursAfter(2),
      visionConfidence: 0.91,
      visualAttributes: {
        objectCategory: 'ELECTRONICS',
        subCategory: 'earbuds case',
        primaryColors: ['black'],
        secondaryColors: [],
        brandOrLogo: 'Apple',
        visibleMarkings: [],
        material: 'plastic',
        shape: 'oval',
        condition: 'good',
        distinctiveFeatures: [],
        textOnObject: ['Apple'],
        descriptionSummary: 'Black Apple wireless earbuds case',
        uncertaintyNotes: []
      }
    }
  },
  {
    id: 'NM2_temporal_contradiction',
    scenarioType: 'contradictory_time',
    label: false,
    lost: {
      id: 'L6',
      title: 'Brown Fossil Leather Wallet',
      category: 'WALLET_AND_CARDS',
      description: 'Brown leather wallet lost near cafeteria',
      locationLabel: 'Main Cafeteria',
      geoCoordinates: { lat: 17.444, lng: 78.348 },
      occurredAt: BASE_TIME,
      visionConfidence: 0.85,
      visualAttributes: {
        objectCategory: 'WALLET_AND_CARDS',
        subCategory: 'wallet',
        primaryColors: ['brown'],
        secondaryColors: [],
        brandOrLogo: 'Fossil',
        visibleMarkings: [],
        material: 'leather',
        shape: 'rectangular',
        condition: 'good',
        distinctiveFeatures: [],
        textOnObject: [],
        descriptionSummary: 'Brown Fossil wallet',
        uncertaintyNotes: []
      }
    },
    found: {
      id: 'F6',
      title: 'Brown Fossil Leather Wallet',
      category: 'WALLET_AND_CARDS',
      description: 'Brown leather wallet found near cafeteria',
      locationLabel: 'Main Cafeteria',
      geoCoordinates: { lat: 17.444, lng: 78.348 },
      occurredAt: hoursAfter(-96),
      visionConfidence: 0.85,
      visualAttributes: {
        objectCategory: 'WALLET_AND_CARDS',
        subCategory: 'wallet',
        primaryColors: ['brown'],
        secondaryColors: [],
        brandOrLogo: 'Fossil',
        visibleMarkings: [],
        material: 'leather',
        shape: 'rectangular',
        condition: 'good',
        distinctiveFeatures: [],
        textOnObject: [],
        descriptionSummary: 'Brown Fossil wallet',
        uncertaintyNotes: []
      }
    }
  },
  {
    id: 'NM3_visually_similar_unrelated',
    scenarioType: 'visually_similar_unrelated',
    label: false,
    lost: {
      id: 'L7',
      title: 'Black Anker 20000mAh Power Bank',
      category: 'ELECTRONICS',
      description: 'Matte black rectangular portable battery bank with dual USB ports',
      locationLabel: 'Science Block Lab 3',
      geoCoordinates: { lat: 17.448, lng: 78.353 },
      occurredAt: BASE_TIME,
      visionConfidence: 0.89,
      visualAttributes: {
        objectCategory: 'ELECTRONICS',
        subCategory: 'power bank',
        primaryColors: ['black'],
        secondaryColors: [],
        brandOrLogo: 'Anker',
        visibleMarkings: [],
        material: 'matte plastic',
        shape: 'rectangular brick',
        condition: 'good',
        distinctiveFeatures: ['4 LED dots'],
        textOnObject: ['ANKER'],
        descriptionSummary: 'Black Anker rectangular power bank',
        uncertaintyNotes: []
      }
    },
    found: {
      id: 'F7',
      title: 'Black Logitech Wireless Presenter Remote',
      category: 'ELECTRONICS',
      description: 'Matte black slim presentation clicker remote found in lecture hall',
      locationLabel: 'Lecture Hall 1',
      geoCoordinates: { lat: 17.446, lng: 78.351 },
      occurredAt: hoursAfter(10),
      visionConfidence: 0.88,
      visualAttributes: {
        objectCategory: 'ELECTRONICS',
        subCategory: 'presentation remote',
        primaryColors: ['black'],
        secondaryColors: [],
        brandOrLogo: 'Logitech',
        visibleMarkings: [],
        material: 'matte plastic',
        shape: 'slim bar',
        condition: 'good',
        distinctiveFeatures: ['laser button'],
        textOnObject: ['Logitech'],
        descriptionSummary: 'Black Logitech presenter remote',
        uncertaintyNotes: []
      }
    }
  },
  {
    id: 'NM4_different_locations_distant',
    scenarioType: 'different_locations',
    label: false,
    lost: {
      id: 'L8',
      title: 'Silver Keychain with Honda Key',
      category: 'KEYS_AND_ACCESS',
      description: 'Silver keyring with car key and blue fob',
      locationLabel: 'Hyderabad Campus Gate',
      geoCoordinates: { lat: 17.445, lng: 78.349 },
      occurredAt: BASE_TIME,
      visionConfidence: 0.88,
      visualAttributes: {
        objectCategory: 'KEYS_AND_ACCESS',
        subCategory: 'keys',
        primaryColors: ['silver'],
        secondaryColors: ['blue'],
        brandOrLogo: 'Honda',
        visibleMarkings: [],
        material: 'metal',
        shape: 'irregular',
        condition: 'good',
        distinctiveFeatures: ['blue fob'],
        textOnObject: [],
        descriptionSummary: 'Silver Honda car key with blue fob',
        uncertaintyNotes: []
      }
    },
    found: {
      id: 'F8',
      title: 'Silver Honda Keychain',
      category: 'KEYS_AND_ACCESS',
      description: 'Silver Honda key with blue tag found at Bengaluru airport',
      locationLabel: 'Bengaluru Airport Terminal',
      geoCoordinates: { lat: 13.1986, lng: 77.7066 },
      occurredAt: hoursAfter(4),
      visionConfidence: 0.87,
      visualAttributes: {
        objectCategory: 'KEYS_AND_ACCESS',
        subCategory: 'keys',
        primaryColors: ['silver'],
        secondaryColors: ['blue'],
        brandOrLogo: 'Honda',
        visibleMarkings: [],
        material: 'metal',
        shape: 'irregular',
        condition: 'good',
        distinctiveFeatures: ['blue tag'],
        textOnObject: [],
        descriptionSummary: 'Silver Honda key with blue tag',
        uncertaintyNotes: []
      }
    }
  },
  {
    id: 'NM5_contradictory_color_description',
    scenarioType: 'contradictory_attributes',
    label: false,
    lost: {
      id: 'L9',
      title: 'Red Herschel Backpack',
      category: 'BAGS_AND_LUGGAGE',
      description: 'Bright red canvas backpack with laptop sleeve',
      locationLabel: 'Engineering Block B',
      geoCoordinates: { lat: 17.447, lng: 78.352 },
      occurredAt: BASE_TIME,
      visionConfidence: 0.92,
      visualAttributes: {
        objectCategory: 'BAGS_AND_LUGGAGE',
        subCategory: 'backpack',
        primaryColors: ['red'],
        secondaryColors: [],
        brandOrLogo: 'Herschel',
        visibleMarkings: [],
        material: 'canvas',
        shape: 'rectangular',
        condition: 'good',
        distinctiveFeatures: [],
        textOnObject: [],
        descriptionSummary: 'Red Herschel canvas backpack',
        uncertaintyNotes: []
      }
    },
    found: {
      id: 'F9',
      title: 'Green Herschel Backpack',
      category: 'BAGS_AND_LUGGAGE',
      description: 'Olive green canvas backpack with laptop sleeve',
      locationLabel: 'Engineering Block B',
      geoCoordinates: { lat: 17.447, lng: 78.352 },
      occurredAt: hoursAfter(1),
      visionConfidence: 0.91,
      visualAttributes: {
        objectCategory: 'BAGS_AND_LUGGAGE',
        subCategory: 'backpack',
        primaryColors: ['green'],
        secondaryColors: [],
        brandOrLogo: 'Herschel',
        visibleMarkings: [],
        material: 'canvas',
        shape: 'rectangular',
        condition: 'good',
        distinctiveFeatures: [],
        textOnObject: [],
        descriptionSummary: 'Green Herschel canvas backpack',
        uncertaintyNotes: []
      }
    }
  }
];

async function runBenchmark() {
  const THRESHOLD = 55;
  const startedAt = Date.now();
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  const results = [];
  for (const item of BENCHMARK_CASES) {
    const evalResult = await evaluateHybridMatch(item.lost, item.found, {
      useGeminiRefinement: false
    });
    const predictedMatch =
      evalResult.overallScore >= THRESHOLD && !evalResult.hasCriticalContradiction;

    if (item.label && predictedMatch) tp++;
    else if (!item.label && predictedMatch) fp++;
    else if (!item.label && !predictedMatch) tn++;
    else if (item.label && !predictedMatch) fn++;

    results.push({
      id: item.id,
      scenario: item.scenarioType,
      expected: item.label,
      predicted: predictedMatch,
      score: evalResult.overallScore,
      contradiction: evalResult.hasCriticalContradiction,
      confidence: evalResult.confidenceLevel
    });
  }

  // Top-K ranking check: for each true lost item, rank against ALL found items in pool
  const allFound = BENCHMARK_CASES.map((c) => c.found);
  let top1Hits = 0;
  let top3Hits = 0;
  const positiveCases = BENCHMARK_CASES.filter((c) => c.label);

  for (const pos of positiveCases) {
    const ranked = await Promise.all(
      allFound.map(async (f) => ({
        foundId: f.id,
        eval: await evaluateHybridMatch(pos.lost, f, { useGeminiRefinement: false })
      }))
    );
    ranked.sort((a, b) => b.eval.overallScore - a.eval.overallScore);
    if (ranked[0]?.foundId === pos.found.id) top1Hits++;
    if (ranked.slice(0, 3).some((r) => r.foundId === pos.found.id)) top3Hits++;
  }

  const totalMs = Date.now() - startedAt;
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  const fpr = fp + tn === 0 ? 0 : fp / (fp + tn);

  console.log('\n=== TRACEBACK AI — Synthetic Hybrid Matching Benchmark (Deterministic Rules) ===');
  console.table(results);
  console.log({
    totalCases: BENCHMARK_CASES.length,
    threshold: THRESHOLD,
    tp,
    fp,
    tn,
    fn,
    precision: Number(precision.toFixed(3)),
    recall: Number(recall.toFixed(3)),
    f1Score: Number(f1.toFixed(3)),
    falsePositiveRate: Number(fpr.toFixed(3)),
    top1Accuracy: Number((top1Hits / positiveCases.length).toFixed(3)),
    top3Accuracy: Number((top3Hits / positiveCases.length).toFixed(3)),
    totalProcessingMs: totalMs,
    avgMsPerPair: Number((totalMs / BENCHMARK_CASES.length).toFixed(2))
  });
}

runBenchmark().catch((err) => {
  console.error(err);
  process.exit(1);
});
