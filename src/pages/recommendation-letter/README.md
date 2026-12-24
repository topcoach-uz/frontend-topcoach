# Teacher recommendation letter page

Anonymous page behind the emailed link `/recommendation-letter#TOKEN`. It is a
separate Vite entry (`recommendation-letter/index.html`), not an SPA route, so
the main app's analytics, Sentry, cookies and session code never run on it.

## Privacy rules

- `token.ts` clears the fragment before the first render. The token lives only
  in memory, so a refresh asks the teacher to reopen the emailed link.
- No browser storage. Requests omit credentials and referrer.
- Do not import app clients, stores, layouts or analytics here.
- Builds add a CSP that allows only this origin and the API origin.

## Routing

The build writes `dist/recommendation-letter/index.html`. The URL without a
trailing slash must serve that file:

| Host | Handling |
| --- | --- |
| Docker/nginx | dedicated location in `nginx.conf`, with `no-store` |
| Vercel | rewrite and headers in `vercel.json` |
| Vite dev/preview | middleware in `vite.config.ts` (with or without a trailing slash), with `no-store` and `no-referrer` |
| Dev previews (Caddy) | may fall back to the SPA shell; see below |

The Caddy config is not in this repository. As a safety net, `vite.config.ts`
puts a small guard first in the main `index.html`. On this path it clears the
fragment, moves to `/recommendation-letter/index.html` and stops parsing the
shell, so its analytics never execute. The browser may still preload the shell's
external fonts, so serve the file directly. For Caddy, before the SPA fallback:

```caddy
rewrite /recommendation-letter /recommendation-letter/index.html
header /recommendation-letter* Cache-Control "no-store"
header /recommendation-letter* Referrer-Policy "no-referrer"
```

Any proxy in front must respect `no-store` and must not inject scripts.

## Browser smoke test

`tools/recommendations-qa/smoke.cjs` opens the emailed URL with a mocked API and
fails on any external request. Its header lists the commands for the dev server
and, with `PREVIEW=1`, for this page alone on the production build.

## API

Uses `baseUrl` from `src/app/services/api/const.ts` (`VITE_API_HOST` + `/api`).
If the page and API origins differ, the API must allow the page's origin through
CORS for JSON `POST` requests.

Saves are serialised and versioned. After a 409 the page reopens the letter: it
continues if the server holds text it had sent itself, otherwise the teacher
chooses a version. 401, 403, 404 and 410 show the closed view.
