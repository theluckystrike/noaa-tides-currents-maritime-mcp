# noaa-tides-currents-maritime-mcp

Live NOAA CO-OPS tide predictions, real-time water levels, harbor wind observations, sea surface temperatures, and barometric pressure over Model Context Protocol (MCP). Port authorities, maritime dispatchers, tug operators, and coastal engineers can query live US tide gauge data with zero API keys and zero sign-up. It works right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://noaa-tides-currents-maritime-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `get_tide_predictions` | Fetch high/low or hourly tide predictions for any NOAA CO-OPS coastal or port station |
| `get_water_level` | Retrieve real-time observed water levels against MLLW, MSL, or NAVD datums |
| `get_wind_observations` | Pull live port and coastal wind speed, direction, and gusts from NOAA maritime stations |
| `get_water_temperature` | Check current sea surface and harbor water temperature observations by station ID |
| `get_air_pressure_visibility` | Read live barometric air pressure or harbor visibility observations at a NOAA station |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "noaa-tides-currents-maritime": {
      "url": "https://noaa-tides-currents-maritime-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `api.tidesandcurrents.noaa.gov/api/prod/datagetter` with a polite `User-Agent` header (`mcpstamp-tides-currents/1.0 (hello@mcpstamp.com)`) and automatic retry on transient network or 5xx errors. Cloudflare edge caching applies only to HTTP 2xx responses, so upstream faults don't linger in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates protocol version `2026-07-28` down to the SDK version cleanly.

## More MCP Servers and Readiness Check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.noaa-tides-currents-maritime-mcp) with hosted commercial servers and priority endpoints.
