import type { Category, Correction, FixStats } from "./types";

export const CATEGORY_LABELS: Record<Category, string> = {
  prefix: "پیشوند فعلی",
  suffix: "پسوند",
  compound: "ترکیب",
  normalization: "یکسان‌سازی",
};

export const CATEGORY_ORDER: Category[] = ["prefix", "suffix", "compound", "normalization"];

export function buildStats(changes: Correction[], suggestions: Correction[]): FixStats {
  const stats: FixStats = {
    total: changes.length,
    uniqueChanges: new Set(changes.map((c) => `${c.original}\u0000${c.corrected}`)).size,
    prefixes: 0,
    suffixes: 0,
    compounds: 0,
    normalization: 0,
    suggestions: suggestions.length,
  };
  for (const c of changes) {
    if (c.category === "prefix") stats.prefixes++;
    else if (c.category === "suffix") stats.suffixes++;
    else if (c.category === "compound") stats.compounds++;
    else stats.normalization++;
  }
  return stats;
}

export interface ReportFilter {
  category?: Category | "all";
  query?: string;
  kind?: "all" | "applied" | "suggested";
}

/** Filters a list of corrections by category, kind (applied/suggestion) and a search query. */
export function filterCorrections(list: Correction[], filter: ReportFilter): Correction[] {
  const query = (filter.query ?? "").trim().toLowerCase();
  return list.filter((c) => {
    if (filter.category && filter.category !== "all" && c.category !== filter.category) return false;
    if (filter.kind === "applied" && !c.applied) return false;
    if (filter.kind === "suggested" && c.applied) return false;
    if (query) {
      const hay = `${c.original} ${c.corrected} ${CATEGORY_LABELS[c.category]}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

/** Plain-text report (tab-separated) for copying. */
export function formatReportText(list: Correction[]): string {
  if (list.length === 0) return "";
  const header = ["قبل", "بعد", "نوع", "وضعیت", "اطمینان", "موقعیت"].join("\t");
  const rows = list.map((c) =>
    [
      c.original,
      c.corrected,
      CATEGORY_LABELS[c.category],
      c.applied ? "اعمال‌شده" : "پیشنهاد",
      `${Math.round(c.confidence * 100)}٪`,
      String(c.position),
    ].join("\t"),
  );
  return [header, ...rows].join("\n");
}
