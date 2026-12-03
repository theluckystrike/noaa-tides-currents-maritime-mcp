// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getAirPressureVisibility,
  getTidePredictions,
  getWaterLevel,
  getWaterTemperature,
  getWindObservations,
  InputError,
  REPO,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.0';

export const META = {
  alias: 'noaa-tides-currents-maritime',
  metaDescription:
    'Live NOAA CO-OPS tide predictions, water levels, maritime wind observations, water temperatures, and air pressure or visibility over MCP.',
  intro:
    'Live NOAA CO-OPS tide predictions, verified water levels, port wind observations, sea surface temperatures, and barometric pressure.',
};

export const TOOL_INFO = [
  {
    name: 'get_tide_predictions',
    blurb: 'Fetch high/low or hourly tide predictions for any NOAA CO-OPS coastal or port station.',
  },
  {
    name: 'get_water_level',
    blurb: 'Retrieve real-time observed water levels against MLLW, MSL, or NAVD datums.',
  },
  {
    name: 'get_wind_observations',
    blurb: 'Pull live port and coastal wind speed, direction, and gusts from NOAA maritime stations.',
  },
  {
    name: 'get_water_temperature',
    blurb: 'Check current sea surface and harbor water temperature observations by station ID.',
  },
  {
    name: 'get_air_pressure_visibility',
    blurb: 'Read live barometric air pressure (mb) or harbor visibility observations at a NOAA station.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream NOAA CO-OPS API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'get_tide_predictions',
    {
      title: 'Get NOAA tide predictions',
      description:
        'Fetch official NOAA CO-OPS high/low or interval tide predictions for a coastal or port station ID (e.g. "9414290" San Francisco, "8518750" New York).',
      inputSchema: {
        station: z.string().min(6).max(10).describe('NOAA CO-OPS station ID (e.g. "9414290", "8518750", "8443970").'),
        date: z.enum(['today', 'recent']).optional().describe('Quick date window: "today" (default) or "recent".'),
        beginDate: z.string().optional().describe('Optional start date YYYYMMDD (use with endDate).'),
        endDate: z.string().optional().describe('Optional end date YYYYMMDD (use with beginDate).'),
        datum: z.enum(['MLLW', 'MSL', 'MHHW', 'NAVD', 'STND']).optional().describe('Vertical datum (default "MLLW").'),
        interval: z.enum(['hilo', 'h', '6']).optional().describe('Prediction interval: "hilo" (high/low, default), "h" (hourly), or "6" (6-min).'),
        units: z.enum(['english', 'metric']).optional().describe('Units: "english" (feet, default) or "metric" (meters).'),
        timeZone: z.enum(['gmt', 'lst', 'lst_ldt']).optional().describe('Time zone: "gmt" (default), "lst", or "lst_ldt".'),
      },
      annotations: { title: 'Get NOAA tide predictions', ...RO },
    },
    wrap((a: any) => getTidePredictions(fetchText, a))
  );

  server.registerTool(
    'get_water_level',
    {
      title: 'Get NOAA real-time water level',
      description:
        'Retrieve live NOAA CO-OPS water level observations for a tide gauge station.',
      inputSchema: {
        station: z.string().min(6).max(10).describe('NOAA CO-OPS station ID (e.g. "9414290").'),
        date: z.enum(['latest', 'today', 'recent']).optional().describe('Window: "latest" (default), "today", or "recent".'),
        datum: z.enum(['MLLW', 'MSL', 'MHHW', 'NAVD', 'STND']).optional().describe('Vertical datum (default "MLLW").'),
        units: z.enum(['english', 'metric']).optional().describe('Units: "english" (feet, default) or "metric" (meters).'),
        timeZone: z.enum(['gmt', 'lst', 'lst_ldt']).optional().describe('Time zone (default "gmt").'),
      },
      annotations: { title: 'Get NOAA real-time water level', ...RO },
    },
    wrap((a: any) => getWaterLevel(fetchText, a))
  );

  server.registerTool(
    'get_wind_observations',
    {
      title: 'Get NOAA maritime wind observations',
      description:
        'Fetch live NOAA CO-OPS wind speed, direction, and gusts at a coastal or harbor meteorological station.',
      inputSchema: {
        station: z.string().min(6).max(10).describe('NOAA CO-OPS station ID (e.g. "9414290").'),
        date: z.enum(['latest', 'today', 'recent']).optional().describe('Window: "latest" (default), "today", or "recent".'),
        units: z.enum(['english', 'metric']).optional().describe('Units: "english" (knots, default) or "metric" (m/s).'),
        timeZone: z.enum(['gmt', 'lst', 'lst_ldt']).optional().describe('Time zone (default "gmt").'),
      },
      annotations: { title: 'Get NOAA maritime wind observations', ...RO },
    },
    wrap((a: any) => getWindObservations(fetchText, a))
  );

  server.registerTool(
    'get_water_temperature',
    {
      title: 'Get NOAA water temperature',
      description:
        'Fetch live NOAA CO-OPS water temperature readings at a coastal or harbor station (e.g. "8518750" New York, "8724580" Key West).',
      inputSchema: {
        station: z.string().min(6).max(10).describe('NOAA CO-OPS station ID (e.g. "8518750", "8724580").'),
        date: z.enum(['latest', 'today', 'recent']).optional().describe('Window: "latest" (default), "today", or "recent".'),
        units: z.enum(['english', 'metric']).optional().describe('Units: "english" (F, default) or "metric" (C).'),
        timeZone: z.enum(['gmt', 'lst', 'lst_ldt']).optional().describe('Time zone (default "gmt").'),
      },
      annotations: { title: 'Get NOAA water temperature', ...RO },
    },
    wrap((a: any) => getWaterTemperature(fetchText, a))
  );

  server.registerTool(
    'get_air_pressure_visibility',
    {
      title: 'Get NOAA air pressure or visibility',
      description:
        'Fetch live NOAA CO-OPS barometric air pressure (millibars) or harbor visibility observations at a maritime station.',
      inputSchema: {
        station: z.string().min(6).max(10).describe('NOAA CO-OPS station ID (e.g. "9414290").'),
        product: z.enum(['air_pressure', 'visibility']).optional().describe('Product: "air_pressure" (default) or "visibility".'),
        date: z.enum(['latest', 'today', 'recent']).optional().describe('Window: "latest" (default), "today", or "recent".'),
        units: z.enum(['english', 'metric']).optional().describe('Units for visibility: "english" (nmi, default) or "metric" (km).'),
        timeZone: z.enum(['gmt', 'lst', 'lst_ldt']).optional().describe('Time zone (default "gmt").'),
      },
      annotations: { title: 'Get NOAA air pressure or visibility', ...RO },
    },
    wrap((a: any) => getAirPressureVisibility(fetchText, a))
  );

  return server;
}
