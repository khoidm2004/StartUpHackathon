import { test } from "node:test";
import assert from "node:assert/strict";
import { toWeatherConditions } from "./weather.js";

test("aggregates 3 local days and thresholds", () => {
  const met = {
    properties: {
      timeseries: [
        {
          time: "2026-12-10T21:00:00Z",
          data: {
            instant: { details: { air_temperature: -3 } },
            next_1_hours: { details: { precipitation_amount: 0.5 } },
          },
        },
        {
          time: "2026-12-10T22:00:00Z",
          data: {
            instant: { details: { air_temperature: -9 } },
            next_1_hours: { details: { precipitation_amount: 1 } },
          },
        },
        {
          time: "2026-12-11T21:00:00Z",
          data: {
            instant: { details: { air_temperature: 2 } },
            next_1_hours: { details: { precipitation_amount: 2.5 } },
          },
        },
        {
          time: "2026-12-12T12:00:00Z",
          data: {
            instant: { details: { air_temperature: 5 } },
            next_1_hours: { details: { precipitation_amount: 0 } },
          },
        },
      ],
    },
  };
  const out = toWeatherConditions(met, "Europe/Helsinki");
  assert.equal(out.length, 1);
  assert.deepEqual(out[0], {
    date: "2026-12-11",
    min_temp_c: -9,
    precip_mm: 3.5,
  });
});