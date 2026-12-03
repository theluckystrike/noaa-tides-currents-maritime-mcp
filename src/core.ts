// Core NOAA CO-OPS Tides and Currents datagetter API client and normalizers.
import type { FetchText } from './types.js';

export const REPO = 'noaa-tides-currents-maritime-mcp';
export const COOPS_URL = 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

export type Units = 'english' | 'metric';
export type TimeZone = 'gmt' | 'lst' | 'lst_ldt';
export type Datum = 'MLLW' | 'MSL' | 'MHHW' | 'NAVD' | 'STND';

function normalizeStation(station: string): string {
  const s = station?.trim();
  if (!s || !/^[A-Za-z0-9]{6,10}$/.test(s)) {
    throw new InputError('station must be a valid NOAA CO-OPS station ID (e.g. "9414290" for San Francisco or "8518750" for The Battery NY).');
  }
  return s;
}

function validateDateOpt(date?: string): string {
  const d = (date ?? 'latest').trim().toLowerCase();
  if (d === 'latest' || d === 'today' || d === 'recent') return d;
  throw new InputError('date must be "latest", "today", or "recent" (or pass beginDate and endDate as YYYYMMDD).');
}

function validateYmd(val: string, field: string): string {
  const v = val.trim();
  if (!/^\d{8}$/.test(v)) throw new InputError(`${field} must be formatted as YYYYMMDD (e.g. "20261203").`);
  return v;
}

async function queryCoops(
  fetchText: FetchText,
  params: Record<string, string>,
  cacheTtl = 180
): Promise<Record<string, any>> {
  const qs = new URLSearchParams({
    format: 'json',
    application: 'mcpstamp',
    ...params,
  });
  const text = await fetchText(`${COOPS_URL}?${qs.toString()}`, { cacheTtl, timeoutMs: 15000 });
  const parsed = JSON.parse(text) as Record<string, any>;
  if (parsed.error?.message) {
    throw new InputError(`NOAA CO-OPS: ${String(parsed.error.message)}`);
  }
  return parsed;
}

export async function getTidePredictions(
  fetchText: FetchText,
  args: {
    station: string;
    date?: 'today' | 'recent';
    beginDate?: string;
    endDate?: string;
    datum?: Datum;
    interval?: 'hilo' | 'h' | '6';
    units?: Units;
    timeZone?: TimeZone;
  }
) {
  const station = normalizeStation(args.station);
  const datum = args.datum ?? 'MLLW';
  const units = args.units ?? 'english';
  const timeZone = args.timeZone ?? 'gmt';
  const interval = args.interval ?? 'hilo';

  const params: Record<string, string> = {
    station,
    product: 'predictions',
    datum,
    units,
    time_zone: timeZone,
    interval,
  };
  if (args.beginDate && args.endDate) {
    params.begin_date = validateYmd(args.beginDate, 'beginDate');
    params.end_date = validateYmd(args.endDate, 'endDate');
  } else {
    params.date = args.date ?? 'today';
  }

  const raw = await queryCoops(fetchText, params, 300);
  const predictions = (Array.isArray(raw.predictions) ? raw.predictions : []).map((p: Record<string, any>) => ({
    time: String(p.t ?? ''),
    height: Number(p.v),
    type: p.type === 'H' ? 'high' : p.type === 'L' ? 'low' : null,
  }));

  const unitLabel = units === 'metric' ? 'm' : 'ft';
  const first = predictions[0];
  return {
    summary: first
      ? `Retrieved ${predictions.length} tide predictions for station ${station} (${datum}, ${unitLabel}); first event ${first.type ?? 'level'} ${first.height} ${unitLabel} at ${first.time} ${timeZone.toUpperCase()}.`
      : `No tide predictions returned for station ${station}.`,
    station,
    datum,
    units: unitLabel,
    timeZone,
    interval,
    count: predictions.length,
    predictions,
  };
}

export async function getWaterLevel(
  fetchText: FetchText,
  args: { station: string; date?: 'latest' | 'today' | 'recent'; datum?: Datum; units?: Units; timeZone?: TimeZone }
) {
  const station = normalizeStation(args.station);
  const datum = args.datum ?? 'MLLW';
  const units = args.units ?? 'english';
  const timeZone = args.timeZone ?? 'gmt';
  const date = validateDateOpt(args.date);

  const raw = await queryCoops(fetchText, {
    station,
    product: 'water_level',
    datum,
    units,
    time_zone: timeZone,
    date,
  });
  const data = (Array.isArray(raw.data) ? raw.data : []).map((d: Record<string, any>) => ({
    time: String(d.t ?? ''),
    level: Number(d.v),
    sigma: d.s ? Number(d.s) : null,
    quality: d.q ? String(d.q) : null,
  }));
  const latest = data[data.length - 1] ?? null;
  const unitLabel = units === 'metric' ? 'm' : 'ft';
  const meta = raw.metadata ?? {};

  return {
    summary: latest
      ? `Station ${meta.name ?? station} (${station}) water level is ${latest.level} ${unitLabel} (${datum}) at ${latest.time} ${timeZone.toUpperCase()}.`
      : `No water level observations returned for station ${station}.`,
    station: {
      id: String(meta.id ?? station),
      name: meta.name ? String(meta.name) : null,
      lat: meta.lat ? Number(meta.lat) : null,
      lon: meta.lon ? Number(meta.lon) : null,
    },
    datum,
    units: unitLabel,
    timeZone,
    count: data.length,
    latest,
    observations: data.slice(-24),
  };
}

export async function getWindObservations(
  fetchText: FetchText,
  args: { station: string; date?: 'latest' | 'today' | 'recent'; units?: Units; timeZone?: TimeZone }
) {
  const station = normalizeStation(args.station);
  const units = args.units ?? 'english';
  const timeZone = args.timeZone ?? 'gmt';
  const date = validateDateOpt(args.date);

  const raw = await queryCoops(fetchText, {
    station,
    product: 'wind',
    units,
    time_zone: timeZone,
    date,
  });
  const data = (Array.isArray(raw.data) ? raw.data : []).map((d: Record<string, any>) => ({
    time: String(d.t ?? ''),
    speed: d.s !== '' && d.s !== undefined ? Number(d.s) : null,
    directionDeg: d.d !== '' && d.d !== undefined ? Number(d.d) : null,
    directionCardinal: d.dr ? String(d.dr) : null,
    gust: d.g !== '' && d.g !== undefined ? Number(d.g) : null,
  }));
  const latest = data[data.length - 1] ?? null;
  const speedUnit = units === 'metric' ? 'm/s' : 'knots';
  const meta = raw.metadata ?? {};

  return {
    summary: latest
      ? `Station ${meta.name ?? station} (${station}) wind is ${latest.speed ?? 'N/A'} ${speedUnit} from ${latest.directionCardinal ?? ''} (${latest.directionDeg ?? 'N/A'} deg), gusts ${latest.gust ?? 'N/A'} ${speedUnit} at ${latest.time}.`
      : `No wind observations returned for station ${station}.`,
    station: {
      id: String(meta.id ?? station),
      name: meta.name ? String(meta.name) : null,
      lat: meta.lat ? Number(meta.lat) : null,
      lon: meta.lon ? Number(meta.lon) : null,
    },
    units: speedUnit,
    timeZone,
    count: data.length,
    latest,
    observations: data.slice(-24),
  };
}

export async function getWaterTemperature(
  fetchText: FetchText,
  args: { station: string; date?: 'latest' | 'today' | 'recent'; units?: Units; timeZone?: TimeZone }
) {
  const station = normalizeStation(args.station);
  const units = args.units ?? 'english';
  const timeZone = args.timeZone ?? 'gmt';
  const date = validateDateOpt(args.date);

  const raw = await queryCoops(fetchText, {
    station,
    product: 'water_temperature',
    units,
    time_zone: timeZone,
    date,
  });
  const data = (Array.isArray(raw.data) ? raw.data : []).map((d: Record<string, any>) => ({
    time: String(d.t ?? ''),
    temperature: d.v !== '' && d.v !== undefined ? Number(d.v) : null,
  }));
  const latest = data[data.length - 1] ?? null;
  const tempUnit = units === 'metric' ? 'C' : 'F';
  const meta = raw.metadata ?? {};

  return {
    summary: latest
      ? `Station ${meta.name ?? station} (${station}) water temperature is ${latest.temperature ?? 'N/A'} ${tempUnit} at ${latest.time} ${timeZone.toUpperCase()}.`
      : `No water temperature observations returned for station ${station}.`,
    station: {
      id: String(meta.id ?? station),
      name: meta.name ? String(meta.name) : null,
      lat: meta.lat ? Number(meta.lat) : null,
      lon: meta.lon ? Number(meta.lon) : null,
    },
    units: tempUnit,
    timeZone,
    count: data.length,
    latest,
    observations: data.slice(-24),
  };
}

export async function getAirPressureVisibility(
  fetchText: FetchText,
  args: {
    station: string;
    product?: 'air_pressure' | 'visibility';
    date?: 'latest' | 'today' | 'recent';
    units?: Units;
    timeZone?: TimeZone;
  }
) {
  const station = normalizeStation(args.station);
  const product = args.product ?? 'air_pressure';
  if (product !== 'air_pressure' && product !== 'visibility') {
    throw new InputError('product must be "air_pressure" or "visibility".');
  }
  const units = args.units ?? 'english';
  const timeZone = args.timeZone ?? 'gmt';
  const date = validateDateOpt(args.date);

  const raw = await queryCoops(fetchText, {
    station,
    product,
    units,
    time_zone: timeZone,
    date,
  });
  const data = (Array.isArray(raw.data) ? raw.data : []).map((d: Record<string, any>) => ({
    time: String(d.t ?? ''),
    value: d.v !== '' && d.v !== undefined ? Number(d.v) : null,
  }));
  const latest = data[data.length - 1] ?? null;
  const unitLabel = product === 'air_pressure' ? 'mb' : units === 'metric' ? 'km' : 'nmi';
  const meta = raw.metadata ?? {};

  return {
    summary: latest
      ? `Station ${meta.name ?? station} (${station}) ${product.replace('_', ' ')} is ${latest.value ?? 'N/A'} ${unitLabel} at ${latest.time} ${timeZone.toUpperCase()}.`
      : `No ${product} observations returned for station ${station}.`,
    station: {
      id: String(meta.id ?? station),
      name: meta.name ? String(meta.name) : null,
      lat: meta.lat ? Number(meta.lat) : null,
      lon: meta.lon ? Number(meta.lon) : null,
    },
    product,
    units: unitLabel,
    timeZone,
    count: data.length,
    latest,
    observations: data.slice(-24),
  };
}
