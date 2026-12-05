/*
  Seasonal touches: small decorations that appear on their own for a few weeks
  a year. Each season is a date window; members can switch them all off under
  Settings > Appearance. Add a season here and give it a decoration in
  src/components/seasonal/.
*/

export type SeasonId = "christmas";

type Window = { from: [month: number, day: number]; to: [month: number, day: number] };

// Months are 1-12. Windows are inclusive and must not cross New Year.
export const SEASONS: Record<SeasonId, Window> = {
  christmas: { from: [12, 1], to: [12, 26] },
};

export const SEASONAL_STORAGE_KEY = "seasonalTouches";

const key = (month: number, day: number) => month * 100 + day;

export function seasonForDate(date: Date): SeasonId | null {
  const today = key(date.getMonth() + 1, date.getDate());
  for (const [id, w] of Object.entries(SEASONS) as [SeasonId, Window][]) {
    if (today >= key(...w.from) && today <= key(...w.to)) return id;
  }
  return null;
}

/**
 * The season to show. Off when the member switched touches off. Outside
 * production, ?season=christmas previews one and ?season=none hides them.
 */
export function resolveSeason({
  date,
  stored,
  search = "",
  production = false,
}: {
  date: Date;
  stored: string | null;
  search?: string;
  production?: boolean;
}): SeasonId | null {
  if (stored === "off") return null;
  if (!production) {
    const preview = new URLSearchParams(search).get("season");
    if (preview === "none") return null;
    if (preview && Object.prototype.hasOwnProperty.call(SEASONS, preview)) return preview as SeasonId;
  }
  return seasonForDate(date);
}
