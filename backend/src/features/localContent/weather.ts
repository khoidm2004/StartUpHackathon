import { COLD_MIN_C, RAIN_MM } from "./localContent.config.js";
import { localParts } from "./hours.js";
import type { WeatherCondition } from "./localContent.types.js";

type TimeseriesEntry = {
  time?: string;
  data?: {
    instant?: { details?: { air_temperature?: number } };
    next_1_hours?: { details?: { precipitation_amount?: number } };
  };
};

export function toWeatherConditions(metJson: unknown, tz: string): WeatherCondition[] {
  const root = metJson as {
    properties?: { timeseries?: TimeseriesEntry[] };
  };
  const series = root?.properties?.timeseries;
  if (!Array.isArray(series)) return [];

  const byDate = new Map<string, { minTemp: number; precip: number }>();

  for (const entry of series) {
    if (!entry.time) continue;
    const at = new Date(entry.time);
    const { date } = localParts(at, tz);
    const temp = entry.data?.instant?.details?.air_temperature;
    const precip = entry.data?.next_1_hours?.details?.precipitation_amount ?? 0;
    let bucket = byDate.get(date);
    if (!bucket) {
      bucket = { minTemp: temp ?? Infinity, precip: 0 };
      byDate.set(date, bucket);
    }
    if (typeof temp === "number" && temp < bucket.minTemp) bucket.minTemp = temp;
    bucket.precip += precip;
  }

  const sortedDates = [...byDate.keys()].sort().slice(0, 3);
  const out: WeatherCondition[] = [];
  for (const date of sortedDates) {
    const b = byDate.get(date)!;
    const min_temp_c = b.minTemp === Infinity ? 0 : b.minTemp;
  const precip_mm = b.precip;
    if (min_temp_c <= COLD_MIN_C || precip_mm >= RAIN_MM) {
      out.push({ date, min_temp_c, precip_mm });
    }
  }
  return out;
}