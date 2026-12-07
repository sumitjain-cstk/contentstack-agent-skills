---
name: angular-routes
---

## When to use

The routes an Angular app needs for Studio: the catch-all template page (client or server rendering), the canvas route that previews sections, server render modes, allowed hosts, keeping the site's header and footer off the canvas, keeping Studio off hand-coded pages, pinning a template, compositions outside template routes, and not-found pages and SEO. Topics 3, 4 and 11 of [`angular-studio`](angular-studio.md).

Use when the project is an Angular app and the task is a Studio route: "wire the catch-all route", "add the canvas route", "sections don't open", "template URL 404s", "SEO title missing", "return 404 for unknown pages", or when `setup-template-preview-routes`, `setup-section-preview` or `handle-404-pages` reaches a step with app code. Run after [`angular-install-studio`](angular-install-studio.md).

# Studio routes in an Angular app

Two routes do all of Studio's work:

- **One catch-all route** renders every template: `StudioPage` asks Studio which template's Template URL matches the address. No route per template.
- **One canvas route** (the project's **Canvas URL**, usually `/canvas`) previews sections, which have no address of their own.

`app.html` is `<router-outlet />` alone.

## Template page route

### Client rendering

`src/app/studio-page.ts`:

```ts
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { Meta, Title } from "@angular/platform-browser";
import { ActivatedRoute } from "@angular/router";
import { injectCompositionData, StudioComponent } from "@contentstack/studio-angular";
import { environment } from "../environments/environment";

@Component({
  selector: "app-studio-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StudioComponent],
  template: `
    @if (page.specOptions(); as specOptions) {
      <cs-studio-component [specOptions]="specOptions" />
    } @else if (page.error()) {
      <p>This page couldn't load.</p>
    } @else {
      <p>Loading…</p>
    }
  `,
})
export class StudioPage {
  private readonly segments = toSignal(inject(ActivatedRoute).url, { requireSync: true });

  readonly page = injectCompositionData(() => ({
    url: "/" + this.segments().map((segment) => segment.path).join("/"),
  }));

  constructor() {
    const title = inject(Title);
    const meta = inject(Meta);
    effect(() => {
      const seo = this.page.specOptions()?.seo;
      // Empty strings when the template has SEO settings but no title or description: keep the app's own.
      if (seo?.pageTitle) title.setTitle(seo.pageTitle);
      if (seo?.pageDescription) meta.updateTag({ name: "description", content: seo.pageDescription });
    });

    if (environment.contentstack.livePreview) {
      const destroyRef = inject(DestroyRef);
      void import("./studio/live-preview").then(({ startLivePreview }) => {
        const livePreview = startLivePreview();
        const callbackUid = livePreview.onEntryChange(() => this.page.refetchData(), {
          skipInitialRender: true,
        });
        destroyRef.onDestroy(() => livePreview.unsubscribeOnEntryChange(callbackUid));
      });
    }
  }
}
```

`src/app/app.routes.ts`:

```ts
import type { Routes } from "@angular/router";

export const routes: Routes = [
  { path: "canvas", loadComponent: () => import("./canvas-page").then((m) => m.CanvasPage) },
  { path: "**", loadComponent: () => import("./studio-page").then((m) => m.StudioPage) },
];
```

What the page relies on:

- **`injectCompositionData(() => ({ url }))`** fetches the template whose Template URL matches `url`, and the content it binds; the function form follows the route. Studio matches `url` exactly: case and a trailing slash count.
- **The query string** (Studio's canvas parameters, the draft hash) is read by the SDK from the address bar. Don't pass it.
- **`page.specOptions()`** is `null` while loading or on failure; **`page.error()`** holds the error (`ComposableStudioError`, with a stable `code`).
- **`refetchData()`** on `onEntryChange` refreshes bound data when an author edits an entry in the CMS Live Preview panel or Visual Editor; `skipInitialRender: true` avoids a double fetch on load. This needs `ssr: false` in the Live Preview init ([`angular-install-studio`](angular-install-studio.md) § Start the SDK): with `ssr: true` the panel reloads the page instead and never calls `onEntryChange`. Checked with the Angular SDK: an unsaved heading edit in the CMS Live Preview panel showed in the server-rendered page without a reload. If an entry edit doesn't show, check that `livePreview` is `true` in the build that's open and that the console has no "Live Preview init failed", then reload the panel. (Studio's own canvas refreshes edits itself and doesn't depend on this.)

### Server rendering

The whole `src/app/studio-page.ts` for a server-rendered app. It differs from the client-rendered page in three places: the server skips the fetch for Studio's canvas and Live Preview (`mustRenderInBrowser()`), Live Preview starts in `afterNextRender`, and an address with no template answers 404.

```ts
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  REQUEST,
  RESPONSE_INIT,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { Meta, Title } from "@angular/platform-browser";
import { ActivatedRoute } from "@angular/router";
import { injectCompositionData, isCompositionNotFound, StudioComponent } from "@contentstack/studio-angular";
import { environment } from "../environments/environment";

/** On the server: true for Studio's canvas or a Live Preview hash. The browser renders those. */
function mustRenderInBrowser(): boolean {
  const request = inject(REQUEST, { optional: true });
  if (!request) return false;
  const params = new URL(request.url).searchParams;
  return params.has("cs-composable-studio") || params.has("live_preview");
}

@Component({
  selector: "app-studio-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StudioComponent],
  template: `
    @if (page?.specOptions(); as specOptions) {
      <cs-studio-component [specOptions]="specOptions" />
    } @else if (notFound()) {
      <h1>Page not found</h1>
    } @else if (page?.error()) {
      <p>This page couldn't load.</p>
    }
  `,
})
export class StudioPage {
  private readonly segments = toSignal(inject(ActivatedRoute).url, { requireSync: true });

  readonly page = mustRenderInBrowser()
    ? null
    : injectCompositionData(() => ({
        url: "/" + this.segments().map((segment) => segment.path).join("/"),
      }));

  protected notFound(): boolean {
    return isCompositionNotFound(this.page?.error());
  }

  constructor() {
    // The template's SEO title and description, in the server's HTML.
    const title = inject(Title);
    const meta = inject(Meta);
    effect(() => {
      const seo = this.page?.specOptions()?.seo;
      if (seo?.pageTitle) title.setTitle(seo.pageTitle);
      if (seo?.pageDescription) meta.updateTag({ name: "description", content: seo.pageDescription });
    });

    // 404 for an address no template matches (server only; null in the browser).
    const response = inject(RESPONSE_INIT, { optional: true });
    effect(() => {
      if (response && this.notFound()) response.status = 404;
    });

    // Builds with Live Preview on, in the browser only.
    if (environment.contentstack.livePreview) {
      const destroyRef = inject(DestroyRef);
      afterNextRender(() => {
        void import("./studio/live-preview").then(({ startLivePreview }) => {
          const livePreview = startLivePreview();
          const callbackUid = livePreview.onEntryChange(() => this.page?.refetchData(), {
            skipInitialRender: true,
          });
          destroyRef.onDestroy(() => livePreview.unsubscribeOnEntryChange(callbackUid));
        });
      });
    }
  }
}
```

Why `mustRenderInBrowser()`: Studio's canvas and Live Preview put the draft hash and Studio's parameters in the query string, and `injectCompositionData` can't pass the request's query on the server. Without the check, the server renders the published version, the browser hydrates it, and authors can't select or edit anything. Visitors' requests carry neither parameter, so they still render on the server.

`src/app/app.routes.server.ts` renders templates on every request (the `ng new --ssr` default prerenders them, freezing content at build time) and the canvas in the browser:

```ts
import { RenderMode, type ServerRoute } from "@angular/ssr";

export const serverRoutes: ServerRoute[] = [
  { path: "canvas", renderMode: RenderMode.Client },
  { path: "**", renderMode: RenderMode.Server },
];
```

Allow every host the app is served from, or Angular's server answers 400 (`URL with hostname "…" is not allowed`). In `angular.json`, under the build `options`:

```json
"security": { "allowedHosts": ["localhost", "127.0.0.1", "www.example.com"] }
```

Tunnels and preview hosts need adding too; on a server, `NG_ALLOWED_HOSTS` works instead.

## Canvas route

`src/app/canvas-page.ts`:

```ts
import { ChangeDetectionStrategy, Component } from "@angular/core";
import { StudioCanvas } from "@contentstack/studio-angular";

@Component({
  selector: "app-canvas-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StudioCanvas],
  template: `<cs-studio-canvas />`,
})
export class CanvasPage {}
```

- Its route comes **before** `**`, or the catch-all takes `/canvas` and sections show the template page.
- In Studio: project **Settings** → **Configuration** → **Canvas URL** = `/canvas` → **Save**.
- `<cs-studio-canvas />` fetches the section named in Studio's query string and draws it with the editor; outside Studio it draws nothing. With server rendering it must be `RenderMode.Client`.
- Check: opening a section opens `/canvas`, and Studio shows no "Sections Need StudioCanvas" warning.

### Keep the header and footer off the canvas route

Everything the canvas route loads runs inside Studio's canvas. Render the site's header, footer and third-party scripts in a layout that wraps the template route only:

```ts
export const routes: Routes = [
  { path: "canvas", loadComponent: () => import("./canvas-page").then((m) => m.CanvasPage) },
  {
    path: "",
    loadComponent: () => import("./site-layout").then((m) => m.SiteLayout),
    children: [
      { path: "**", loadComponent: () => import("./studio-page").then((m) => m.StudioPage) },
    ],
  },
];
```

```ts
// src/app/site-layout.ts
import { Component } from "@angular/core";
import { RouterOutlet } from "@angular/router";

@Component({
  selector: "app-site-layout",
  imports: [RouterOutlet],
  template: `<header>…</header><router-outlet /><footer>…</footer>`,
})
export class SiteLayout {}
``` To keep a third-party script out of the editor on template pages too, check `isStudioCanvas()` before loading it, or hide it with CSS under the `cs-studio-canvas` class that `provideContentstackStudio()` puts on `<html>` in the canvas.

## Keep Studio off hand-coded pages

With Studio in `app.config.ts`, every route loads the SDK and the registered components (about 80 KB gzip), including pages that never render a template. For an app with such pages (checkout, account):

1. Remove `provideContentstackStudio()` and the `./studio/register-components` import from `app.config.ts`.
2. `src/app/studio.routes.ts`:

   ```ts
   import "./studio/register-components";
   import type { Routes } from "@angular/router";
   import { provideContentstackStudio } from "@contentstack/studio-angular";

   export const studioRoutes: Routes = [
     {
       path: "",
       providers: [provideContentstackStudio()],
       children: [
         { path: "canvas", loadComponent: () => import("./canvas-page").then((m) => m.CanvasPage) },
         { path: "**", loadComponent: () => import("./studio-page").then((m) => m.StudioPage) },
       ],
     },
   ];
   ```

3. `app.routes.ts` lists hand-coded pages first, then `{ path: "", loadChildren: () => import("./studio.routes").then((m) => m.studioRoutes) }`.
4. Hand-coded pages must not import `src/app/studio/contentstack.ts` (it runs `studioSdk.init`): move the stack into its own file and import it from both.

## Pin a template

When several Template URLs can match one address, pin a page to one template with its own route (before `**`) and query:

```ts
readonly page = injectCompositionData(
  { compositionUid: "homepage", url: "/sandbox/home" },
  { extendQuery: { homepage: { includeReferences: ["hero_banner", "featured_posts"] } } },
);
```

`compositionUid` picks the template and `url` resolves its entry (a UID alone shows the content type's first entry). `extendQuery` is deprecated: tick references in Studio instead; use it only for a template whose references aren't ticked yet.

## Compositions outside template routes

- Fetch one composition by UID anywhere: `injectCompositionData({ compositionUid: "site_banner" })`, then `<cs-studio-component [specOptions]="…" />`.
- Render a composition against data the app already has: `<cs-studio-composition [compositionUid]="'site_banner'" [context]="product()" />`.
- Render a spec you already hold, with no fetch and no editing: `<cs-studio-preview [spec]="spec" [data]="data" />`.

## Not-found pages and SEO

**Not found.** `isCompositionNotFound(page.error())` is `true` when no template matches the address, and `false` when the fetch itself failed (bad credentials, region, network). Show a not-found page for the first and an error for the second. With server rendering, the page above also answers 404 through Angular's `RESPONSE_INIT`; the server render waits for the template fetch, so the status is set before the response goes out (checked on Angular 22.3: an unknown address answers 404 with the not-found page, a matching one 200). Check it with `curl -s -o /dev/null -w "%{http_code}" <address>` against the built server. A failed fetch still answers 200 with the error branch: return 5xx for it the same way if your hosting needs that.

In Visual Editor, `<cs-visual-editor-create-composition-button [error]="page.error()">` draws your `ng-template` with a "create composition" action on a not-found page (`injectCreateComposition()` gives the same state for a control of your own).

**SEO.** `page.specOptions()?.seo` holds the template's `pageTitle` and `pageDescription`, or is `null` when the template has no SEO settings. A field bound to the entry resolves to that field's text, and falls back to the typed value when the field is empty; an empty title is `""`, so set the title only when it's non-empty, as in the page above. With server rendering they're in the first HTML; with client rendering only after the page loads, so crawlers that don't run JavaScript miss them. For a composition rendered against your own data, `resolveSeoMetadata(spec, context)` resolves the SEO fields against that data; `getCompositionMetadata(spec)` and `renderMetadataToHtml(metadata)` return the full metadata and its tags.

## Pitfalls

| Pitfall | Why it bites | Fix |
|---|---|---|
| `canvas` route after `**` | The catch-all takes `/canvas`; sections show the template page or nothing | Put `canvas` first |
| `RenderMode.Prerender` (the `ng new --ssr` default) on templates | Content frozen at build time; authors' changes never reach the site | `RenderMode.Server` |
| `RenderMode.Client` on templates | Search engines get an empty page | `RenderMode.Server` |
| No `mustRenderInBrowser()` with server rendering | The canvas hydrates the published version; nothing is selectable | Add it, as above |
| A route resolver or own `TransferState` fetching the template | Double fetch; a hand-built spec loses the fetch options the canvas needs | `injectCompositionData` only |
| Resolvers for header/footer data on the template route | The template fetch waits for them; slower server response | Start them in the page with `PendingTasks` (see [`angular-ssr-and-troubleshooting`](angular-ssr-and-troubleshooting.md)) |
| Header, footer or analytics in `app.html` | They load inside Studio's canvas | A layout route that wraps the template route only |
| Host missing from `allowedHosts` | Angular's server answers 400 | Add it, or set `NG_ALLOWED_HOSTS` |
