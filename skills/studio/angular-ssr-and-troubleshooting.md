---
name: angular-ssr-and-troubleshooting
---

## When to use

Client vs server rendering for Studio in an Angular app, what the SDK does for server rendering and hydration, what not to add, fetching a page's other data alongside the template, and a symptom table for Angular-specific Studio problems. Topic 12 of [`angular-studio`](angular-studio.md).

Use when the project is an Angular app and the user asks "CSR or SSR", reports a hydration error (`NG05xx`), a blank page (`NG0908`), an empty server HTML, the canvas not connecting or not editable, a 400 from Angular's server, a failing bundle budget, or a slow server response; or when `configure-csr-vs-ssr`, `csr-and-ssr-requirements`, `troubleshoot-ssr-rendering` or `troubleshoot-canvas` reaches app code. Studio-side problems (composition resolution, bindings, provisioning) stay in the general troubleshooting guides.

# Server rendering and troubleshooting in an Angular app

## Client or server rendering

| | Client rendering | Server rendering (`@angular/ssr`) |
|---|---|---|
| First HTML | Empty shell; content after the fetch | Template content, styles, SEO title |
| Search engines and social previews | Only crawlers that run JavaScript | All |
| Extra setup | None | `RenderMode.Server` on templates, `RenderMode.Client` on the canvas, `mustRenderInBrowser()`, `allowedHosts` ([`angular-routes`](angular-routes.md)) |
| Studio's canvas | Renders in the browser | Renders in the browser (the server skips canvas and Live Preview requests) |
| SDK fetch code | Starts downloading early, from `provideContentstackStudio()` | Not downloaded for the first page: the server hands the data over. It loads when the visitor moves to another template |

Pick server rendering when templates must be in the first HTML response.

## What the SDK does for server rendering

Nothing to add for these:

- **Waits for the template.** A running fetch keeps the app unstable (Angular `PendingTasks`), so the server render waits for it, for every lazy component the template uses, and for rich text.
- **Writes styles once.** Template CSS and design-token variables go into one `<style data-studio-ssr>` in `<head>`, with the app's `CSP_NONCE` if provided.
- **Hands the template to the browser** through Angular's `TransferState` (the composition and the settings `cslp`, `contentTypeUid`, `openInStudioButton`; never the stack or its tokens). The browser's first render doesn't fetch again.
- **Hydrates its own markup.** Every element is created by Angular's renderer, so hydration reuses it.

Check a server-rendered page:

```bash
npm run build && npm run serve:ssr:<app>
curl -s http://localhost:4000/<template-address> | grep -oE '<title>[^<]*</title>|<style data-studio-ssr[^>]*>.{0,24}|<h1[^>]*>[^<]*|<script id="ng-state"'
```

Expect a `<title>`, `<style data-studio-ssr>`, the content, and `<script id="ng-state"`. In the browser: no `NG05` errors and no template fetch after load. Under `npm start` (a development build) the console also logs `Angular hydrated … component(s) and … node(s), 0 component(s) were skipped.`; production builds don't print it.

## Don't add

| Don't | Why it bites | Instead |
|---|---|---|
| `ngSkipHydration` on `<cs-studio-component>` or a parent | The browser discards the server HTML and redraws; the page flashes | Nothing: the SDK's markup hydrates |
| A route resolver or own `TransferState` fetching the template | Doubles requests; a hand-built spec loses the fetch options the canvas needs | `injectCompositionData` in the page |
| `@defer` around `<cs-studio-component>` | The server renders the placeholder; the first HTML has no content | Render it directly |
| `RenderMode.Prerender` / `RenderMode.Client` on template routes | Frozen at build time / empty for search engines | `RenderMode.Server` |
| Changing the DOM inside `<cs-studio-component>` from app code | Hydration finds elements it didn't create (`NG05xx`) | Change the template in Studio, or the component's own template |
| A static `import` of `live-preview.ts` in a file the server runs | The server loads Live Preview | Dynamic `import()` in `afterNextRender` |

## Fetch a page's other data with the template

Route resolvers run to completion before the page is created, so the template fetch starts only after them. Start header, footer or other page data in the page and register it with `PendingTasks`, so the server waits for both in parallel:

```ts
import { inject, PendingTasks, signal } from "@angular/core";

export class StudioPage {
  protected readonly header = signal<HeaderData | null>(null);
  constructor() {
    void inject(PendingTasks).run(async () => this.header.set(await fetchHeader()));
  }
}
```

If a resolver used `TransferState` to hand its result to the browser, keep that handover in the page, or the browser fetches again while it hydrates. `HttpClient` requests are cached for the browser by `provideClientHydration()`.

## Symptoms

| Symptom | Cause | Fix |
|---|---|---|
| Canvas shows "Studio Can't Connect to Your Site" | `studioSdk.init` doesn't run on the route Studio opened, or the Base URL/app isn't reachable | `app.config.ts` (or `studio.routes.ts`) imports `./studio/register-components`, which imports `./contentstack` first; check the Base URL and that the app runs |
| `page.error()` has `INIT_NOT_COMPLETE` after ~30 s | The page fetched before `studioSdk.init` | Same as above |
| Every page shows the error branch with a not-found code | No Template URL matches, or the template isn't deployed to the environment | Check the Template URL (exact match, case, trailing slash) and deploy; `isCompositionNotFound(error)` is `true` |
| A section shows the catch-all page or nothing | Canvas URL isn't `/canvas`, or `canvas` route is after `**` | Route order and Canvas URL ([`angular-routes`](angular-routes.md) § Canvas route) |
| "Sections Need StudioCanvas" warning | The section opened on a route without `<cs-studio-canvas />` | Open sections on the canvas route |
| "This component is unavailable" / Component Loading Error | `type` not registered or misspelled | Match `type` in `register-components.ts` |
| Bound value has no `data-cslp` | `appendTags` off in this build, or no `[csStudioAttrs]` | `livePreview: true` in the build Studio opens; `[csStudioAttrs]="cslp()?.['<prop>']"` |
| Editing an entry doesn't update Live Preview | `livePreview: false`, `onEntryChange` not wired, or Live Preview init failed | Check the environment file, the page constructor, the console for "Live Preview init failed" |
| Canvas shows the template but nothing is selectable (SSR) | The server rendered the published version for Studio's request | `mustRenderInBrowser()` in the page |
| Server HTML empty inside `<app-studio-page>` | `RenderMode.Prerender`/`Client`, or (expected) a request with `cs-composable-studio`/`live_preview` | `RenderMode.Server`; the canvas case needs nothing |
| The page shows its error branch, the server log has `Couldn't load the composition` (for example `API_KEY_INVALID`), and the browser fetches again after hydration | The server fetch failed; a failed fetch isn't handed to the browser, so it retries | Check `environment.ts` (built server) / `environment.development.ts` (`ng serve`): API key, tokens, environment, `region` |
| Server log `[Contentstack Studio] Could not load a registered component.` | A lazy component's loader failed | Fix its `import()` path |
| Server answers 400, log `URL with hostname "…" is not allowed.` | Host missing from Angular's allowed hosts | `security.allowedHosts` in `angular.json`, or `NG_ALLOWED_HOSTS` |
| `NG05xx` hydration error | Different registrations on server and browser, or app code changing the DOM inside `<cs-studio-component>` | Register from `app.config.ts`; don't touch the rendered DOM |
| Page flashes after load | `ngSkipHydration`, or `provideClientHydration` missing | Remove it; keep `provideClientHydration(withEventReplay())` |
| Blank page, `NG0908: In this configuration Angular requires Zone.js` | `provideZoneChangeDetection` in a zoneless app | Remove that line |
| `npm run build` fails: `bundle initial exceeded maximum budget` | Initial bundle past 1 MB | Raise the budget ([`angular-install-studio`](angular-install-studio.md) § Raise the bundle budget); lazy-register large components |
| Unknown address answers 200 on the server | Not-found status not set, or the fetch failed (a failed fetch isn't a not-found) | `RESPONSE_INIT` status 404 ([`angular-routes`](angular-routes.md) § Server rendering); check the server log for a fetch error |

When a symptom isn't here, check the general guides (`troubleshoot`, `troubleshoot-composition-resolution`, `troubleshoot-data-binding`); they are framework-neutral on the Studio side.
