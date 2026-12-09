import { readVendorError } from "./httpError.js";

function round4(n: number): string {
  return n.toFixed(4);
}

/** MET Norway locationforecast compact. Requires a contactable User-Agent. */
export async function fetchForecast(
  lat: number,
  lon: number,
  userAgent: string,
): Promise<unknown> {
  const url =
    `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${round4(lat)}&lon=${round4(lon)}`;
  const res = await fetch(url, {
    headers: { "User-Agent": userAgent, Accept: "application/json" },
  });
  if (!res.ok) throw await readVendorError("met.no", res);
  return res.json();
}
