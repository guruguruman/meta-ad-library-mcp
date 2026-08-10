# meta-ad-library-mcp

Thin CLI and MCP wrapper for the official Meta Ad Library API.

This project is intentionally small: `src/client.ts` owns Graph API access,
while the CLI and MCP server share the same client and tool modules.

## Scope

- Uses the official Graph API `ads_archive` endpoint.
- Requires `META_AD_LIBRARY_ACCESS_TOKEN` for upstream calls.
- Supports keyword search and Facebook Page ID search.
- Does not scrape the Ad Library UI, call private Ads Insights, mutate ads, or
  claim exact spend/impression data where Meta only returns ranges or omits it.
- Direct official lookup by `ad_archive_id` is not reliable/available, so
  `get` returns a clear limitation note instead of falling back to scraping.

Official docs and help:

- [Meta Ad Library](https://www.facebook.com/ads/library/)
- [Meta Ad Library API access](https://www.facebook.com/ads/library/api/)
- [Meta Ad Library help](https://www.facebook.com/help/259468828226154)
- [Graph API ads_archive reference](https://developers.facebook.com/docs/marketing-api/reference/ads_archive/)

## Setup

```bash
bun install
cp .env.example .env
bun run check
bun run test
```

Required `.env` for upstream calls:

```bash
META_AD_LIBRARY_API_BASE_URL=https://graph.facebook.com/v23.0/
META_AD_LIBRARY_ACCESS_TOKEN=
META_AD_LIBRARY_USER_AGENT=meta-ad-library-mcp/0.1.0
META_AD_LIBRARY_REQUEST_TIMEOUT_MS=15000
```

## CLI

```bash
bun run cli -- config
bun run cli -- health
bun run cli -- search --query "openai" --countries US --limit 10
bun run cli -- list --page-ids <facebook-page-id> --countries US --limit 10
bun run cli -- get --id ad:<ad-archive-id>
```

CLI output is JSON on stdout. Diagnostics and errors go to stderr.

## MCP

Local stdio transport:

```bash
bun run mcp:stdio
```

Streamable HTTP transport for local/remote testing:

```bash
PORT=3000 bun run mcp:http
```

Inspector:

```bash
bun run inspect
```

## Tools

- `config`: inspect local wrapper settings without upstream calls.
- `health`: small API reachability check when an access token is set.
- `search`: search ads by keyword with country/status/type/date filters.
- `list`: search ads by Facebook Page ID using `search_page_ids`.
- `get`: explains direct lookup limitations for `ad_archive_id`.

## Testing

```bash
bun run check
bun run test
```

Mock tests cover request construction, normalization, validation, and MCP server
creation. Live smoke needs `META_AD_LIBRARY_ACCESS_TOKEN` and should stay tiny.

## Container runtime

The HTTP server binds to loopback by default. A container bind to all interfaces
requires an explicit `MCP_ALLOWED_HOSTS` boundary. Runtime probes are available
at `GET /health/live` and `GET /health/ready`.

The digest-pinned Dockerfile builds a `linux/amd64` production image and runs as
a non-root user. Edo deployment is owned by `private-mcp-gateway-ops`; dormant
services publish no host port and receive no production credential.

Provider credentials may be supplied as an exact file path using `<NAME>_FILE`
(for example, `META_AD_LIBRARY_ACCESS_TOKEN_FILE=/run/secrets/META_AD_LIBRARY_ACCESS_TOKEN`). Direct and
file inputs are mutually exclusive, and empty credential files fail closed.

Local container smoke:

```bash
docker buildx build --platform linux/amd64 --load -t meta-ad-library-mcp:local .
docker run --rm --read-only --tmpfs /tmp:rw,noexec,nosuid,size=16m \\
  -e MCP_ALLOWED_HOSTS=localhost,127.0.0.1 \\
  -p 127.0.0.1:3000:3000 meta-ad-library-mcp:local
```
