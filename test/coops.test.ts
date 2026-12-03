import { describe, expect, it } from 'vitest';
import {
  getAirPressureVisibility,
  getTidePredictions,
  getWaterLevel,
  getWaterTemperature,
  getWindObservations,
  InputError,
} from '../src/core.js';
import { TOOL_INFO } from '../src/tools.js';
import { normalizeProtocolVersion } from '../src/worker.js';
import type { FetchText } from '../src/types.js';

const PREDICTIONS_JSON = JSON.stringify({
  predictions: [
    { t: '2026-12-03 02:36', v: '4.142', type: 'H' },
    { t: '2026-12-03 08:15', v: '1.223', type: 'L' },
  ],
});

const WATER_LEVEL_JSON = JSON.stringify({
  metadata: { id: '9414290', name: 'San Francisco', lat: '37.8063', lon: '-122.4659' },
  data: [{ t: '2026-12-03 10:30', v: '3.384', s: '0.213', f: '1,0,0,0', q: 'p' }],
});

const WIND_JSON = JSON.stringify({
  metadata: { id: '9414290', name: 'San Francisco', lat: '37.8063', lon: '-122.4659' },
  data: [{ t: '2026-12-03 10:30', s: '12.4', d: '222.0', dr: 'SW', g: '16.5', f: '0,0' }],
});

const TEMP_JSON = JSON.stringify({
  metadata: { id: '8518750', name: 'The Battery', lat: '40.7006', lon: '-74.0142' },
  data: [{ t: '2026-12-03 10:30', v: '51.8', f: '0,0,0' }],
});

const PRESSURE_JSON = JSON.stringify({
  metadata: { id: '9414290', name: 'San Francisco', lat: '37.8063', lon: '-122.4659' },
  data: [{ t: '2026-12-03 10:30', v: '1014.2', f: '0,0,0' }],
});

const mockFetch: FetchText = async (url) => {
  if (url.includes('product=predictions')) return PREDICTIONS_JSON;
  if (url.includes('product=water_level')) return WATER_LEVEL_JSON;
  if (url.includes('product=wind')) return WIND_JSON;
  if (url.includes('product=water_temperature')) return TEMP_JSON;
  if (url.includes('product=air_pressure')) return PRESSURE_JSON;
  if (url.includes('product=visibility')) return JSON.stringify({ error: { message: 'No data was found.' } });
  throw new Error(`Unexpected URL: ${url}`);
};

describe('noaa-tides-currents-maritime-mcp', () => {
  it('registers all 5 expected tools', () => {
    expect(TOOL_INFO.map((t) => t.name)).toEqual([
      'get_tide_predictions',
      'get_water_level',
      'get_wind_observations',
      'get_water_temperature',
      'get_air_pressure_visibility',
    ]);
  });

  it('getTidePredictions parses high and low tide events', async () => {
    const res = await getTidePredictions(mockFetch, { station: '9414290' });
    expect(res.count).toBe(2);
    expect(res.predictions[0].type).toBe('high');
    expect(res.predictions[0].height).toBe(4.142);
  });

  it('getTidePredictions rejects invalid station IDs', async () => {
    await expect(getTidePredictions(mockFetch, { station: '123' })).rejects.toThrow(InputError);
  });

  it('getTidePredictions rejects malformed beginDate', async () => {
    await expect(
      getTidePredictions(mockFetch, { station: '9414290', beginDate: '2026-12-03', endDate: '20261204' })
    ).rejects.toThrow(InputError);
  });

  it('getWaterLevel returns latest reading and station metadata', async () => {
    const res = await getWaterLevel(mockFetch, { station: '9414290' });
    expect(res.station.name).toBe('San Francisco');
    expect(res.latest?.level).toBe(3.384);
  });

  it('getWindObservations parses wind speed, direction, and gusts', async () => {
    const res = await getWindObservations(mockFetch, { station: '9414290' });
    expect(res.latest?.speed).toBe(12.4);
    expect(res.latest?.directionCardinal).toBe('SW');
    expect(res.latest?.gust).toBe(16.5);
  });

  it('getWaterTemperature parses water temperature reading', async () => {
    const res = await getWaterTemperature(mockFetch, { station: '8518750' });
    expect(res.station.name).toBe('The Battery');
    expect(res.latest?.temperature).toBe(51.8);
  });

  it('getAirPressureVisibility parses barometric pressure', async () => {
    const res = await getAirPressureVisibility(mockFetch, { station: '9414290', product: 'air_pressure' });
    expect(res.latest?.value).toBe(1014.2);
    expect(res.units).toBe('mb');
  });

  it('getAirPressureVisibility surfaces NOAA CO-OPS error messages cleanly', async () => {
    await expect(
      getAirPressureVisibility(mockFetch, { station: '9414290', product: 'visibility' })
    ).rejects.toThrow(InputError);
  });

  it('normalizeProtocolVersion downgrades 2026-07-28 to SDK latest', () => {
    const req = new Request('https://example.com/mcp', {
      method: 'POST',
      headers: { 'mcp-protocol-version': '2026-07-28' },
    });
    const out = normalizeProtocolVersion(req);
    expect(out.headers.get('mcp-protocol-version')).not.toBe('2026-07-28');
  });
});
