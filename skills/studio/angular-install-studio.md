---
name: angular-install-studio
---

## When to use

Install and start Studio's Angular SDK in an Angular app: packages, the stack's values in Angular environment files, `studioSdk.init`, Live Preview, component registration file, `provideContentstackStudio()`, the bundle budget, and the first checks. Topics 1 and 2 of [`angular-studio`](angular-studio.md).

Use when the project is an Angular app (`angular.json`, or `@angular/core` in `package.json`) and the user wants to install Studio, add the Studio SDK, or set Studio up, or when `install-studio` or `convert-project-to-studio` reaches a step with app code. Routes and the canvas page are in [`angular-routes`](angular-routes.md).

> **Auth preflight**: this guide writes app code only. Any call to Contentstack's APIs (provisioning, publishing) follows the `studio` router's § Auth preflight first.

# Install Studio in an Angular app

Requirements: Angular 20 or later with standalone components; Node.js 22.22.3+ or 24.15+ for Angular 22.3. The stack's API key, a delivery token, its preview token, an environment name, the region, and the project's Compositions content type UID (Studio → project **Settings** → **General** → **Integration Code**). A Studio project whose environment's Base URL is the app's address (`http://localhost:4200` for `ng serve`).

## Install and configure

1. New app only (skip for an existing one):

   ```bash
   ng new blog --ssr=false --style=css --defaults   # client rendering
   ng new blog --ssr --style=css --defaults         # server rendering
   ```

   For an existing app that should render on the server, run `ng add @angular/ssr` and check `"outputMode": "server"` in `angular.json`.

2. Install the four packages:

   ```bash
   npm install @contentstack/delivery-sdk @contentstack/utils @contentstack/studio-angular @contentstack/live-preview-utils
   ```

   `@contentstack/studio-angular` brings Studio's other packages with it. Never install `@contentstack/studio-react` in an Angular app.

3. `ng generate environments`, then put the same object in `src/environments/environment.ts` (used by `ng build`) and `environment.development.ts` (used by `ng serve`). Only `livePreview` differs: `true` in `environment.development.ts`, `false` in `environment.ts`.

   ```ts
   export const environment = {
     contentstack: {
       apiKey: "your_stack_api_key",
       deliveryToken: "your_delivery_token",
       previewToken: "your_preview_token",
       environment: "production",
       // us, eu, au, azure-na, azure-eu, gcp-na or gcp-eu
       region: "us",
       compositionsContentTypeUid: "compositions",
       // false in environment.ts: production builds never load Live Preview.
       livePreview: true,
     },
   };
   ```

   `environment` is the Contentstack publishing environment the site reads (the one templates are deployed to); `ng serve` and preview builds usually read the same one, with drafts on top through Live Preview.

   Why `livePreview` is per build: production visitors never need drafts, so their build doesn't download Live Preview (about 115 KB gzip) or use the preview token. Studio's canvas and the CMS Live Preview panel open the app from `ng serve`, or from a preview deployment built with its own environment file where `livePreview` is `true`.

### Keep tokens out of git

If the team doesn't commit tokens: add both environment files to `.gitignore`, commit `src/environments/environment.example.ts` with placeholders, and have CI write the real files from its secrets before `ng build`.

## Start the SDK

1. `src/app/studio/contentstack.ts` creates the stack and starts the SDK:

   ```ts
   import contentstack from "@contentstack/delivery-sdk";
   import { getContentstackEndpoint } from "@contentstack/utils";
   import { studioSdk } from "@contentstack/studio-angular";
   import { environment } from "../../environments/environment";

   const settings = environment.contentstack;

   /** Every Contentstack host for your stack's region: delivery, preview and the app. */
   export const endpoints = getContentstackEndpoint(settings.region, "", true) as Record<string, string>;

   export const stack = contentstack.stack({
     apiKey: settings.apiKey,
     deliveryToken: settings.deliveryToken,
     environment: settings.environment,
     region: settings.region,
     live_preview: {
       enable: settings.livePreview,
       preview_token: settings.previewToken,
       host: endpoints["preview"],
     },
   });

   studioSdk.init({
     stackSdk: stack,
     contentTypeUid: settings.compositionsContentTypeUid,
     // Edit tags on bound values, for Visual Editor: only in builds with Live Preview on.
     cslp: { appendTags: settings.livePreview },
   });
   ```

   `cslp.appendTags` follows `livePreview` on purpose: visitors never edit, and a server-rendered page writes every tag into its HTML.

2. `src/app/studio/live-preview.ts` starts Live Preview once, in the browser only:

   ```ts
   import ContentstackLivePreview, { type IStackSdk } from "@contentstack/live-preview-utils";
   import { environment } from "../../environments/environment";
   import { endpoints, stack } from "./contentstack";

   let started = false;

   /** Starts Live Preview once, and returns it. Call it in the browser only. */
   export function startLivePreview(): typeof ContentstackLivePreview {
     if (!started) {
       started = true;
       try {
         ContentstackLivePreview.init({
           enable: true,
           ssr: false,
           mode: "builder",
           stackSdk: stack.config as IStackSdk,
           stackDetails: {
             apiKey: environment.contentstack.apiKey,
             environment: environment.contentstack.environment,
           },
           clientUrlParams: { host: endpoints["application"] },
           editButton: { enable: true },
         });
       } catch (error) {
         console.warn("Live Preview init failed. Continuing without it.", error);
       }
     }
     return ContentstackLivePreview;
   }
   ```

   Only ever load this file with a dynamic `import()` from the page (see [`angular-routes`](angular-routes.md) § Template page route). A static import puts Live Preview in production bundles and, with server rendering, on the server.

3. `src/app/studio/register-components.ts` imports `./contentstack` **first**, so the SDK starts before anything registers, then registers the components (see [`angular-components`](angular-components.md) § Register a component):

   ```ts
   import "./contentstack";
   import { registerComponents } from "@contentstack/studio-angular";

   registerComponents([
     // One entry per component, added in angular-components.
   ]);
   ```

4. `src/app/app.config.ts` loads the registrations and adds the provider. Keep the providers the app already has; with server rendering, replace the `provideClientHydration()` that `ng new --ssr` wrote with `provideClientHydration(withEventReplay())`:

   ```ts
   import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from "@angular/core";
   import { provideClientHydration, withEventReplay } from "@angular/platform-browser";
   import { provideRouter } from "@angular/router";
   import { provideContentstackStudio } from "@contentstack/studio-angular";
   import { routes } from "./app.routes";
   import "./studio/register-components";

   export const appConfig: ApplicationConfig = {
     providers: [
       provideBrowserGlobalErrorListeners(),
       provideRouter(routes),
       provideClientHydration(withEventReplay()), // server rendering only
       provideContentstackStudio(),
     ],
   };
   ```

   With server rendering, leave `app.config.server.ts` as `ng new --ssr` wrote it: it merges `appConfig`, so the server registers the same components. Different registrations on the two sides cause `NG05xx` hydration errors.

   `provideContentstackStudio()` sets Studio up for the app: it registers Studio's built-ins, marks the page in Studio's canvas (`cs-studio-canvas` class on `<html>`), and in a client-rendered app starts downloading the SDK's fetch code early. Don't call `studioSdk.init` from a component or `APP_INITIALIZER` instead: the template fetch can start before it, and fails after about 30 s with `INIT_NOT_COMPLETE`.

5. Never add `provideZoneChangeDetection(...)` to a zoneless app (the default from Angular 21): the page stays blank with `NG0908`.

## Raise the bundle budget

An app with Studio's SDK and a few components is about 880–920 kB before compression: past `ng new`'s 500 kB warning at once, and past its 1 MB error (the build fails) as more components and their libraries are added. Raise it up front, in `angular.json` under the production build configuration:

```json
"budgets": [
  { "type": "initial", "maximumWarning": "1.5MB", "maximumError": "2MB" },
  { "type": "anyComponentStyle", "maximumWarning": "4kB", "maximumError": "8kB" }
]
```

CommonJS warnings are expected. To quiet them, add `allowedCommonJsDependencies` under the build `options`: `@contentstack/advanced-post-message`, `@contentstack/utils`, `classnames`, `dayjs`, `get-xpath`, `humps`, `lodash`, `qs`.

## Check that it works

1. `npm start` (answer `N` to the Angular CLI analytics prompt, or set `NG_CLI_ANALYTICS=false`). The console shows no `@contentstack/*` errors and no `NG0` errors.
2. `npm run build` succeeds.
3. Replacing `app.html` (see [`angular-routes`](angular-routes.md)) breaks the "should render title" test `ng new` wrote in `app.spec.ts`; update or remove it.
4. With the routes from [`angular-routes`](angular-routes.md) in place: Studio's canvas shows the app, not "Studio Can't Connect to Your Site"; registered components are under **Registered Components** in the palette; a bound value's element carries a `data-cslp` attribute.

## Pitfalls

| Pitfall | Why it bites | Fix |
|---|---|---|
| `register-components.ts` doesn't import `./contentstack` first | Components register before `studioSdk.init`; the canvas can't connect | Import `./contentstack` on the first line |
| `studioSdk.init` called in a component or route | The fetch starts first and fails with `INIT_NOT_COMPLETE` after ~30 s | Run it at module load from `contentstack.ts`, imported by `app.config.ts` |
| `livePreview: true` in `environment.ts` | Production ships Live Preview and the edit tags; server HTML grows by tens of KB | `false` in the production file |
| Management token or authtoken in an environment file | It ships to every visitor's browser | Delivery and preview tokens only |
| `@contentstack/studio-react` installed or imported | It pulls React into the app and renders nothing Angular can host | `@contentstack/studio-angular` only |
