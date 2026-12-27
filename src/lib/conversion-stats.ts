import { isInternalAddress } from "@/lib/internal-address";
import type { ProgrammeRow } from "@/lib/conversions";

export type ConversionCount = {
  converted: number;
  notConverted: number;
  /** converted + notConverted: everyone with an outcome. */
  decided: number;
  inProgress: number;
  /** Whole %, or null when nobody has an outcome yet. */
  percent: number | null;
};

function count(rows: ProgrammeRow[]): ConversionCount {
  const converted = rows.filter((r) => r.converted).length;
  const notConverted = rows.filter((r) => !r.converted && r.daysSinceEnd > 0).length;
  const decided = converted + notConverted;
  return {
    converted,
    notConverted,
    decided,
    inProgress: rows.length - decided,
    percent: decided ? Math.round((converted / decided) * 100) : null,
  };
}

/**
 * Conversion rate overall and per programme, for /owner/conversions.
 * People still mid-programme aren't in the rate: they'd drag it down
 * before they've had the chance to choose. Test accounts (.invalid) are
 * left out; beta testers named "TEST" are real members and stay in.
 */
export function conversionStats(rows: ProgrammeRow[]) {
  const real = rows.filter((r) => !r.email || !isInternalAddress(r.email));
  const names = [...new Set(real.map((r) => r.planName))].sort();
  return {
    overall: count(real),
    byProgramme: names.map((name) => ({ name, ...count(real.filter((r) => r.planName === name)) })),
  };
}
