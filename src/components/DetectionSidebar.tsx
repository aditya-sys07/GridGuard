import { CheckCircle2, ShieldAlert, TriangleAlert } from 'lucide-react';
import {
  AttackType,
  GRID,
  GridAnalysis,
  GridReading,
  fmt,
  formatClock,
} from '../utils/gridLogic';

interface DetectionSidebarProps {
  reading: GridReading;
  analysis: GridAnalysis;
  attack: AttackType;
  simTime: number;
  energyKwh: number[];
}

export function DetectionSidebar({
  reading,
  analysis,
  attack,
  simTime,
  energyKwh,
}: DetectionSidebarProps) {
  const compromised = analysis.detected ? analysis.culprit : null;
  const sumPowerKw = reading.meters.reduce((a, m) => a + m.power, 0) / 1000;
  const feederPowerKw = (GRID.V * reading.feeder) / 1000;

  let totalKw = 0;
  let totalKwh = 0;
  const billRows = analysis.billing.map((b, i) => {
    const kw = (GRID.V * b.current) / 1000;
    const kwh = energyKwh[i] ?? 0;
    totalKw += kw;
    totalKwh += kwh;
    return {
      ...b,
      kw,
      kwh,
      cost: kwh * GRID.TARIFF_RS_PER_KWH,
    };
  });

  return (
    <aside id="detection" className="grid gap-4">
      <section className="rounded-2xl border border-[#d8e1dd] bg-white p-5">
        <h2 className="text-base font-bold tracking-tight text-[#132e34]">
          KCL check (physics)
        </h2>
        <div className="mt-3 grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-[13.5px]">
          <span className="text-[#51686a]">Feeder current (measured)</span>
          <span className="font-mono font-semibold tabular-nums text-[#132e34]">
            {fmt(reading.feeder)} A
          </span>
          <span className="text-[#51686a]">Sum of house meter reports</span>
          <span className="font-mono font-semibold tabular-nums text-[#132e34]">
            {fmt(analysis.sum)} A
          </span>
          <span className="text-[#51686a]">Mismatch Δ = feeder − sum</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              analysis.detected ? 'text-[#b52424]' : 'text-[#0a7d74]'
            }`}
          >
            {analysis.delta >= 0 ? '+' : ''}
            {fmt(analysis.delta)} A
          </span>
          <span className="text-[#51686a]">Tolerance band</span>
          <span className="font-mono font-semibold tabular-nums text-[#132e34]">
            ±{fmt(GRID.TOL)} A
          </span>
        </div>

        <div className="mt-4 border-t border-[#e5ece9] pt-3">
          <div className="text-xs font-semibold text-[#51686a]">
            Power balance check (V × I)
          </div>
          <div className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-[13.5px]">
            <span className="text-[#51686a]">
              Feeder power V × I<sub>f</sub>
            </span>
            <span className="font-mono font-semibold tabular-nums text-[#132e34]">
              {fmt(feederPowerKw)} kW
            </span>
            <span className="text-[#51686a]">Sum of house powers</span>
            <span className="font-mono font-semibold tabular-nums text-[#132e34]">
              {fmt(sumPowerKw)} kW
            </span>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#d8e1dd] bg-white p-5">
        <h2 className="text-base font-bold tracking-tight text-[#132e34]">
          Detection logic — live
        </h2>
        <div className="mt-3 space-y-2.5 text-[12.5px] leading-relaxed">
          <div
            className={`rounded-xl border p-3 ${
              analysis.detected
                ? 'border-[#e8b4b4] bg-[#fdf0f0] text-[#7c1d1d]'
                : 'border-[#b9e1c9] bg-[#eff9f3] text-[#145534]'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold">
              {analysis.detected ? (
                <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>Step 1 — KCL check</span>
            </div>
            <p className="mt-1">
              Feeder {fmt(reading.feeder)} A, sum of meters {fmt(analysis.sum)} A, mismatch{' '}
              {fmt(Math.abs(analysis.delta))} A.{' '}
              {analysis.detected
                ? `Above ${fmt(GRID.TOL)} A tolerance → attack detected.`
                : `Inside ${fmt(GRID.TOL)} A tolerance → KCL holds.`}
            </p>
          </div>

          <div className="rounded-xl border border-[#d8e1dd] bg-[#f4f8f6] p-3 text-[#2a454a]">
            <div className="font-bold text-[#132e34]">Step 2 — Candidate test</div>
            <p className="mt-1">
              {analysis.detected
                ? 'Add mismatch Δ to each meter report in turn and compare against its physics baseline V / R.'
                : 'Not needed while KCL holds within the tolerance band.'}
            </p>
          </div>

          <div
            className={`rounded-xl border p-3 ${
              analysis.detected
                ? 'border-[#e8b4b4] bg-[#fdf0f0] text-[#7c1d1d]'
                : 'border-[#b9e1c9] bg-[#eff9f3] text-[#145534]'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold">
              {analysis.detected ? (
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>Step 3 — Verdict</span>
            </div>
            <p className="mt-1">
              {analysis.detected && analysis.backup
                ? `Meter ${compromised} has the lowest residual score. Backup reading = ${fmt(
                    analysis.backup.current,
                  )} A from ${analysis.backup.source}.`
                : 'Grid operating normally. Smart meter reports are trusted for billing.'}
            </p>
          </div>

          {analysis.detected && attack === 'fakeShutdown' && (
            <div className="gg-animate-in rounded-xl border border-[#e8b4b4] bg-[#fdf0f0] p-3 text-[#7c1d1d]">
              <div className="font-bold">Command guard active</div>
              <p className="mt-1">
                Shutdown command for Meter {compromised} rejected. Physical breaker remains closed.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-[#d8e1dd] bg-white p-5">
        <h2 className="text-base font-bold tracking-tight text-[#132e34]">
          Candidate test (find the liar)
        </h2>
        {analysis.detected ? (
          <div className="gg-animate-in">
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-[#dce6e2] text-left text-[11px] font-semibold text-[#2a6f6a]">
                    <th className="px-2 py-2">If lying</th>
                    <th className="px-2 py-2">Corrected I</th>
                    <th className="px-2 py-2">Physics V/R</th>
                    <th className="px-2 py-2 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {analysis.candidates.map((c) => {
                    const isCulprit = c.id === compromised;
                    return (
                      <tr
                        key={c.id}
                        className={
                          isCulprit
                            ? 'bg-[#fde4e4] font-bold text-[#8f1c1c]'
                            : 'border-b border-[#eef3f1] text-[#1d393f]'
                        }
                      >
                        <td className="px-2 py-2 whitespace-nowrap">
                          Meter {c.id}
                          {isCulprit ? ' *' : ''}
                        </td>
                        <td className="px-2 py-2 font-mono">{fmt(c.corrected)} A</td>
                        <td className="px-2 py-2 font-mono">{fmt(c.expected)} A</td>
                        <td className="px-2 py-2 text-right font-mono">{fmt(c.score)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-[#537174]">
              Lowest residual score wins: Meter {compromised}. A score near 0.00 A means the
              corrected current matches V / R within sensor noise (±0.05 A).
            </p>
          </div>
        ) : (
          <p className="mt-2.5 text-[13px] leading-relaxed text-[#537174]">
            No mismatch detected. Candidate isolation runs automatically whenever KCL fails.
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-[#d8e1dd] bg-white p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-bold tracking-tight text-[#132e34]">
            Billing ledger
          </h2>
          <span className="font-mono text-xs font-medium tabular-nums text-[#537174]">
            {formatClock(simTime)}
          </span>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-[#dce6e2] text-left text-[11px] font-semibold text-[#2a6f6a]">
                <th className="px-1.5 py-2">House</th>
                <th className="px-1.5 py-2">I (A)</th>
                <th className="px-1.5 py-2">kW</th>
                <th className="px-1.5 py-2">kWh</th>
                <th className="px-1.5 py-2 text-right">Rs.</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {billRows.map((row) => (
                <tr
                  key={row.id}
                  className={`border-b border-[#eef3f1] ${
                    row.backup ? 'bg-[#ecf8f1] font-semibold text-[#0c6c46]' : 'text-[#1d393f]'
                  }`}
                >
                  <td className="px-1.5 py-2 whitespace-nowrap">
                    House {row.id}
                    {row.backup ? ' (backup)' : ''}
                  </td>
                  <td className="px-1.5 py-2 font-mono">{fmt(row.current)}</td>
                  <td className="px-1.5 py-2 font-mono">{fmt(row.kw)}</td>
                  <td className="px-1.5 py-2 font-mono">{fmt(row.kwh, 3)}</td>
                  <td className="px-1.5 py-2 text-right font-mono">{fmt(row.cost)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="tabular-nums">
              <tr className="font-bold text-[#132e34]">
                <td className="px-1.5 pt-2.5">Total</td>
                <td className="px-1.5 pt-2.5" />
                <td className="px-1.5 pt-2.5 font-mono">{fmt(totalKw)}</td>
                <td className="px-1.5 pt-2.5 font-mono">{fmt(totalKwh, 3)}</td>
                <td className="px-1.5 pt-2.5 text-right font-mono">
                  {fmt(totalKwh * GRID.TARIFF_RS_PER_KWH)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-2.5 text-xs leading-relaxed text-[#537174]">
          {analysis.detected
            ? `Meter ${compromised} report is bypassed for billing. Physics backup V / R keeps the bill accurate.`
            : `Tariff Rs. ${GRID.TARIFF_RS_PER_KWH} per kWh. Uses meter report, or physics backup when compromised.`}
        </p>
      </section>
    </aside>
  );
}
