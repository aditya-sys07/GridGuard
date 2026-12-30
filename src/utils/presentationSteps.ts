import { AttackType } from './gridLogic';

export type CameraFocusPreset = 'wide' | 'targetHouse' | 'scan' | 'substation';

export interface PresentationStep {
  id: number;
  shortLabel: string;
  title: string;
  whatToSay: string;
  physicsFact: string;
  attack: AttackType;
  cameraFocus: CameraFocusPreset;
  scanActive: boolean;
}

export const PRESENTATION_STEPS: readonly PresentationStep[] = [
  {
    id: 1,
    shortLabel: 'Normal Grid',
    title: '1. Meet the 3D mini grid (KCL holds)',
    whatToSay:
      '“Our substation feeds 230 V to four houses. Total current is 18 A (4 + 6 + 5 + 3 A). Because every meter is honest, the sum of house readings equals the feeder current.”',
    physicsFact: 'I_feeder = I₁ + I₂ + I₃ + I₄ (mismatch Δ stays within ±0.50 A)',
    attack: 'none',
    cameraFocus: 'wide',
    scanActive: false,
  },
  {
    id: 2,
    shortLabel: 'Fake Reading',
    title: '2. Cyber-attack: fake low meter reading',
    whatToSay:
      '“Now a hacker spoofs Meter 3 to report only ~1.0 A instead of 5.0 A. Watch the red power bar drop while the real physics bar stays full — Kirchhoff’s Current Law instantly catches a +4.0 A mismatch!”',
    physicsFact: 'Δ = feeder − sum jumps far above the ±0.50 A tolerance band',
    attack: 'fakeReading',
    cameraFocus: 'targetHouse',
    scanActive: false,
  },
  {
    id: 3,
    shortLabel: 'Find the Liar',
    title: '3. Candidate scan isolates the lying meter',
    whatToSay:
      '“To prove which house is lying, GridGuard scans all four meters, adds the mismatch Δ to each one, and compares against V / R. Only Meter 3 matches its true physics current with a score near 0.00 A.”',
    physicsFact: 'Lowest | (reported + Δ) − (V / R) | wins the isolation test',
    attack: 'fakeReading',
    cameraFocus: 'scan',
    scanActive: true,
  },
  {
    id: 4,
    shortLabel: 'Fake Shutdown',
    title: '4. Command guard blocks fake shutdown',
    whatToSay:
      '“Even if the hacker pretends House 3 switched off (0.00 A), physics proves current is still flowing. Watch the red shutdown packet get intercepted mid-air — the breaker stays safely closed.”',
    physicsFact: 'Unexplained 5 A drop triggers breaker-guard command rejection',
    attack: 'fakeShutdown',
    cameraFocus: 'substation',
    scanActive: true,
  },
  {
    id: 5,
    shortLabel: 'Backup & Restore',
    title: '5. Fair billing backup & grid recovery',
    whatToSay:
      '“During the whole attack, billing automatically switched House 3 to its V / R backup (5.00 A) so the Rs. 8/kWh bill stayed accurate. Now we restore Meter 3 and watch the green recovery wave reset the grid.”',
    physicsFact: 'Backup I = V / R protects utility revenue and keeps KCL balanced',
    attack: 'none',
    cameraFocus: 'wide',
    scanActive: false,
  },
] as const;
