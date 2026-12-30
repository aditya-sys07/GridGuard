export type AttackType = 'none' | 'fakeReading' | 'fakeShutdown';

export interface HouseConfig {
  id: number;
  name: string;
  R: number;
}

export interface MeterReading {
  id: number;
  name: string;
  R: number;
  expected: number;
  reported: number;
  claim: 'normal' | 'reporting low' | 'claims breaker open';
  power: number;
}

export interface GridReading {
  feeder: number;
  meters: MeterReading[];
}

export interface CandidateScore {
  id: number;
  corrected: number;
  expected: number;
  score: number;
}

export interface BackupReading {
  id: number;
  current: number;
  source: string;
}

export interface BillingEntry {
  id: number;
  current: number;
  backup: boolean;
}

export interface GridAnalysis {
  sum: number;
  delta: number;
  detected: boolean;
  candidates: CandidateScore[];
  culprit: number | null;
  backup: BackupReading | null;
  billing: BillingEntry[];
}

export interface MismatchPoint {
  t: number;
  delta: number;
}

export const GRID = {
  V: 230,
  houses: [
    { id: 1, name: 'House 1', R: 230 / 4 },
    { id: 2, name: 'House 2', R: 230 / 6 },
    { id: 3, name: 'House 3', R: 230 / 5 },
    { id: 4, name: 'House 4', R: 230 / 3 },
  ] as readonly HouseConfig[],
  TOL: 0.5,
  FAKE_READING_A: 1.0,
  DEFAULT_TARGET_ID: 3,
  TARIFF_RS_PER_KWH: 8,
  SIM_SPEED: 60,
  WINDOW_SECONDS: 60,
} as const;

export function trueCurrents(): number[] {
  return GRID.houses.map((h) => GRID.V / h.R);
}

export function makeReading(
  attack: AttackType,
  rnd: () => number,
  targetId: number = GRID.DEFAULT_TARGET_ID,
): GridReading {
  const currents = trueCurrents();
  const feeder = currents.reduce((a, b) => a + b, 0) + (rnd() - 0.5) * 0.1;

  const meters: MeterReading[] = GRID.houses.map((h, i) => {
    let reported = currents[i] + (rnd() - 0.5) * 0.1;
    let claim: MeterReading['claim'] = 'normal';

    if (attack === 'fakeReading' && h.id === targetId) {
      reported = GRID.FAKE_READING_A + (rnd() - 0.5) * 0.1;
      claim = 'reporting low';
    } else if (attack === 'fakeShutdown' && h.id === targetId) {
      reported = 0.0;
      claim = 'claims breaker open';
    }

    return {
      id: h.id,
      name: h.name,
      R: h.R,
      expected: currents[i],
      reported,
      claim,
      power: GRID.V * reported,
    };
  });

  return { feeder, meters };
}

export function analyse(reading: GridReading): GridAnalysis {
  const sum = reading.meters.reduce((a, m) => a + m.reported, 0);
  const delta = reading.feeder - sum;
  const detected = Math.abs(delta) > GRID.TOL;

  let candidates: CandidateScore[] = [];
  let culprit: number | null = null;
  let backup: BackupReading | null = null;

  if (detected) {
    candidates = reading.meters
      .map((m) => {
        const corrected = m.reported + delta;
        return {
          id: m.id,
          corrected,
          expected: m.expected,
          score: Math.abs(corrected - m.expected),
        };
      })
      .sort((a, b) => a.score - b.score);

    culprit = candidates[0].id;
    const culpritMeter = reading.meters.find((m) => m.id === culprit);
    if (culpritMeter) {
      backup = {
        id: culprit,
        current: culpritMeter.expected,
        source: 'V / R physics model',
      };
    }
  }

  const billing: BillingEntry[] = reading.meters.map((m) => {
    const useBackup = culprit === m.id;
    return {
      id: m.id,
      current: useBackup ? m.expected : m.reported,
      backup: useBackup,
    };
  });

  return {
    sum,
    delta,
    detected,
    candidates,
    culprit,
    backup,
    billing,
  };
}

export function fmt(value: number, decimals = 2): string {
  return Number(value).toFixed(decimals);
}

export function formatClock(simSeconds: number): string {
  const total = Math.max(0, Math.floor(simSeconds));
  const hh = Math.floor(total / 3600);
  const mm = Math.floor((total % 3600) / 60);
  const ss = total % 60;
  return [hh, mm, ss].map((part) => String(part).padStart(2, '0')).join(':');
}
