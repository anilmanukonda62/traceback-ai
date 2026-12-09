export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface LocationEvalResult {
  score: number; // 0-100
  distanceKm: number | null;
  supportingNote?: string;
  contradictionNote?: string;
  uncertaintyNote?: string;
}

export interface TimeEvalResult {
  score: number; // 0-100
  hoursDelta: number; // foundAt - lostAt in hours
  supportingNote?: string;
  contradictionNote?: string;
  uncertaintyNote?: string;
}

const EARTH_RADIUS_KM = 6371;

export function haversineDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function tokenizeLocation(label: string): Set<string> {
  return new Set(
    label
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3)
  );
}

export function evaluateLocationRelevance(
  lostCoords: GeoPoint | undefined,
  foundCoords: GeoPoint | undefined,
  lostLabel: string,
  foundLabel: string
): LocationEvalResult {
  if (lostCoords && foundCoords) {
    const distanceKm = Number(haversineDistanceKm(lostCoords, foundCoords).toFixed(2));
    if (distanceKm <= 0.5) {
      return {
        score: 100,
        distanceKm,
        supportingNote: `Same immediate vicinity (${distanceKm} km apart)`
      };
    }
    if (distanceKm <= 2) {
      return {
        score: 90,
        distanceKm,
        supportingNote: `Very close locations (${distanceKm} km apart)`
      };
    }
    if (distanceKm <= 10) {
      return {
        score: 70,
        distanceKm,
        supportingNote: `Within local area (${distanceKm} km apart)`
      };
    }
    if (distanceKm <= 35) {
      return {
        score: 40,
        distanceKm,
        supportingNote: `Same metro radius (${distanceKm} km apart)`
      };
    }
    if (distanceKm <= 200) {
      return {
        score: 15,
        distanceKm,
        uncertaintyNote: `Locations are ${distanceKm} km apart`
      };
    }
    return {
      score: 0,
      distanceKm,
      contradictionNote: `Reported locations are ${distanceKm} km apart (critical distance mismatch)`
    };
  }

  const lostTokens = tokenizeLocation(lostLabel);
  const foundTokens = tokenizeLocation(foundLabel);
  if (lostTokens.size === 0 || foundTokens.size === 0) {
    return {
      score: 40,
      distanceKm: null,
      uncertaintyNote: 'Precise GPS coordinates unavailable; location comparison limited'
    };
  }

  let overlap = 0;
  for (const token of lostTokens) {
    if (foundTokens.has(token)) overlap++;
  }
  const union = new Set([...lostTokens, ...foundTokens]).size;
  const jaccard = union > 0 ? overlap / union : 0;

  if (jaccard >= 0.4) {
    return {
      score: 80,
      distanceKm: null,
      supportingNote: `Location labels share area keywords ("${lostLabel}" vs "${foundLabel}")`,
      uncertaintyNote: 'Based on text location labels; GPS coordinates not provided for both items'
    };
  }
  if (jaccard > 0) {
    return {
      score: 55,
      distanceKm: null,
      supportingNote: `Partial location label overlap ("${lostLabel}" vs "${foundLabel}")`,
      uncertaintyNote: 'GPS coordinates missing for at least one report'
    };
  }

  return {
    score: 25,
    distanceKm: null,
    uncertaintyNote: `No clear location overlap ("${lostLabel}" vs "${foundLabel}") and GPS missing`
  };
}

export function evaluateTimeRelevance(lostAt: Date, foundAt: Date): TimeEvalResult {
  const hoursDelta = Number(((foundAt.getTime() - lostAt.getTime()) / 3600000).toFixed(1));

  // Found significantly BEFORE lost (> 48h earlier) is a temporal contradiction.
  if (hoursDelta < -48) {
    return {
      score: 0,
      hoursDelta,
      contradictionNote: `Found timestamp is ${Math.abs(hoursDelta)} hours BEFORE reported lost time`
    };
  }

  // Minor clock/estimate skew within 48h before lostAt
  if (hoursDelta < 0) {
    return {
      score: 50,
      hoursDelta,
      uncertaintyNote: `Found timestamp precedes lost timestamp by ${Math.abs(hoursDelta)}h (possible time estimate variance)`
    };
  }

  if (hoursDelta <= 24) {
    return {
      score: 100,
      hoursDelta,
      supportingNote: `Found within ${hoursDelta} hours after reported loss`
    };
  }
  if (hoursDelta <= 24 * 7) {
    return {
      score: 80,
      hoursDelta,
      supportingNote: `Found ${Math.round(hoursDelta / 24)} day(s) after reported loss`
    };
  }
  if (hoursDelta <= 24 * 30) {
    return {
      score: 55,
      hoursDelta,
      supportingNote: `Found ${Math.round(hoursDelta / 24)} days after reported loss`
    };
  }

  return {
    score: 30,
    hoursDelta,
    uncertaintyNote: `Long gap (${Math.round(hoursDelta / 24)} days) between loss and recovery`
  };
}
