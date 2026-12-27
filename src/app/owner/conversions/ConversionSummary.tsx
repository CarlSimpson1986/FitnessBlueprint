import { DonutChart } from "@/components/DonutChart";
import { conversionStats } from "@/lib/conversion-stats";
import type { ProgrammeRow } from "@/lib/conversions";

/** Conversion rate as a donut, plus a percentage bar per programme. */
export function ConversionSummary({ rows }: { rows: ProgrammeRow[] }) {
  const { overall, byProgramme } = conversionStats(rows);
  if (byProgramme.length === 0) return null;

  return (
    <div className="mb-10">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="fb-card">
          <h2 className="text-blueprint-ink font-medium text-sm mb-4">Conversion rate</h2>
          {overall.percent === null ? (
            <p className="text-blueprint-muted text-sm">Nobody has finished a programme yet, so there&apos;s no rate to show.</p>
          ) : (
            <DonutChart
              centerLabel="converted"
              centerValue={`${overall.percent}%`}
              valueFormat="count"
              segments={[
                { label: "Converted", value: overall.converted, color: "var(--fb-series-1)" },
                { label: "Not converted", value: overall.notConverted, color: "var(--fb-series-2)" },
              ]}
            />
          )}
        </div>

        <div className="fb-card">
          <h2 className="text-blueprint-ink font-medium text-sm mb-4">By programme</h2>
          <ul className="space-y-4">
            {byProgramme.map((p) => (
              <li key={p.name}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-blueprint-ink min-w-0">{p.name}</span>
                  <span className="text-blueprint-ink font-medium shrink-0">{p.percent === null ? "—" : `${p.percent}%`}</span>
                </div>
                <div className="h-2 rounded bg-blueprint-line mt-1.5 overflow-hidden" aria-hidden="true">
                  <div className="h-full rounded" style={{ width: `${p.percent ?? 0}%`, backgroundColor: "var(--fb-series-1)" }} />
                </div>
                <p className="text-xs text-blueprint-muted mt-1.5">
                  {p.decided ? `${p.converted} of ${p.decided} converted` : "Nobody finished yet"}
                  {p.inProgress > 0 && ` · ${p.inProgress} in progress`}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="text-xs text-blueprint-muted mt-3">
        Converted means they moved onto any other plan, including a drop-in or session pack. People still mid-programme
        aren&apos;t counted in the percentages until they finish or move onto a plan.
      </p>
    </div>
  );
}
