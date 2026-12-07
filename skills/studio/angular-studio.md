---
name: angular-studio
---

## When to use

The Angular entry point of the Studio pack. Read it whenever the project is an Angular app, before any guide that shows React or Next.js code, and follow its topic table to the Angular file that holds the code for the step at hand.

Detect Angular from the project: `angular.json` at the root, or `@angular/core` in `package.json` dependencies. When there's no project to read (a question, a plan, a review), go by what the user says their app is. Then Studio's Angular SDK, `@contentstack/studio-angular`, is the one to use, never `@contentstack/studio-react`.

Phrases: "Angular", "Angular SSR", "Angular Universal", "@angular/ssr", "standalone component", "studio-angular", "provideContentstackStudio", "injectCompositionData", "cs-studio-component", "cs-studio-canvas", "hydration error NG05", "NG0908".

Do NOT use for React, Next.js, Vue or plain JavaScript projects: the other guides cover React and Next.js, and Studio has no SDK for other frameworks yet.

# Studio in an Angular app

## How the guides and the Angular files work together

Most Studio guides are framework-neutral: sections, templates, bindings, repeaters, provisioning, authoring by API. Follow them as they are. Where a guide shows **code that runs in the app** (React components, hooks, Next.js routes, `studio-react` imports), use the Angular file named in the table below for that step instead.

**Never translate a guide's React code into Angular yourself.** The two SDKs differ in ways a translation misses: components receive props as signal inputs, edit tags arrive as a `cslp` input and go on elements with `[csStudioAttrs]`, slots are placed with `[csStudioSlot]`, the canvas route renders in the browser, and server rendering hands the template to the browser through `TransferState`. A translated hook or JSX spread compiles into code that renders but can't be edited in Studio. If a step's code isn't in an Angular file, say so and point the user to the Angular reference in Studio's documentation instead of improvising.

## Topic table

Every framework the pack supports covers these topics. For Angular, the code lives here:

| # | Topic | Angular file § section | Replaces the code in |
|---|---|---|---|
| 1 | Install the SDKs and the stack's values | [`angular-install-studio`](angular-install-studio.md) § Install and configure | `install-studio` |
| 2 | Start the SDK and add the provider | [`angular-install-studio`](angular-install-studio.md) § Start the SDK | `install-studio`, `convert-project-to-studio` |
| 3 | The template page route (catch-all) | [`angular-routes`](angular-routes.md) § Template page route | `setup-template-preview-routes` |
| 4 | The canvas (section preview) route | [`angular-routes`](angular-routes.md) § Canvas route | `setup-section-preview` |
| 5 | Register a component | [`angular-components`](angular-components.md) § Register a component | `register-component`, `register-component-pitfalls` |
| 6 | Slots | [`angular-components`](angular-components.md) § Slots | `register-component`, `use-section-slot` (component side) |
| 7 | Slot data | [`angular-components`](angular-components.md) § Slot data | `wire-slot-data` |
| 8 | Studio state | [`angular-components`](angular-components.md) § Studio state | `wire-studio-state` |
| 9 | Rich text | [`angular-components`](angular-components.md) § Rich text | `register-json-rte` |
| 10 | Edit tags for Visual Editor | [`angular-components`](angular-components.md) § Edit tags | `register-component-cslp`, `make-visual-editor-editable` |
| 11 | Not-found pages and SEO | [`angular-routes`](angular-routes.md) § Not-found pages and SEO | `handle-404-pages` |
| 12 | Server rendering, hydration and errors | [`angular-ssr-and-troubleshooting`](angular-ssr-and-troubleshooting.md) | `configure-csr-vs-ssr`, `csr-and-ssr-requirements`, `troubleshoot-ssr-rendering`, `troubleshoot-canvas` (app side) |

Also in the Angular files: lazy components, Studio's advanced built-ins, design tokens and breakpoints ([`angular-components`](angular-components.md)), compositions outside template routes, keeping Studio off hand-coded pages, and pinning a template ([`angular-routes`](angular-routes.md)).

## Setup order

**A new Angular app**, in reading order:

1. [`angular-install-studio`](angular-install-studio.md): create the app, install, environment files, `contentstack.ts`, `live-preview.ts`, an empty `register-components.ts`, `app.config.ts`, bundle budget.
2. [`angular-routes`](angular-routes.md): `studio-page.ts` (the client- or server-rendering version), `canvas-page.ts`, `app.routes.ts`, a layout for the header and footer, `app.html`; with server rendering, `app.routes.server.ts` and `allowedHosts`.
3. [`angular-components`](angular-components.md): register the components, after `plan-studio-architecture` and the router's atomic rule decide which ones.
4. The Studio-side steps from the general guides (`configure-studio` for the Canvas URL, provisioning, templates), then `complete-the-build`, read through § The build checklist in Angular below.

**An existing Angular app** ("make my project Studio ready", "add Studio without touching my pages"): run `convert-project-to-studio` for its scoping gate and plan, which apply to Angular unchanged. Its minimal option means Studio's template route catches only the addresses the app's own routes don't: put the app's routes first and the Studio routes from [`angular-routes`](angular-routes.md) last, or load Studio only on its routes as in § Keep Studio off hand-coded pages there. Take every step's code from the Angular files, not from that guide's Next.js and React examples.

## The build checklist in Angular

The router's **Definition of done** (`SKILL.md` § 5) and `complete-the-build` list deliverables in React terms. In an Angular app they mean:

| Deliverable as written | In Angular |
|---|---|
| `cslp: { appendTags: true }` in the SDK init | `cslp: { appendTags: settings.livePreview }` in `studioSdk.init`: on in builds with Live Preview, off in production builds, because a server-rendered page writes every tag into its HTML. |
| `studioAttributes` on the root + `wrap: false` + `$prop` twins | `wrap: false` in the registration, a layout for the host element in `:host`, a `cslp` input, and `[csStudioAttrs]="cslp()?.['<prop>']"` on each element that shows a bound value. The SDK puts the builder attributes on the host element itself. |
| `thumbnailUrl` on every registration | Unchanged: `thumbnailUrl` in each `registerComponents` entry. |
| Live Preview enabled, preview token read on preview environments only | `livePreview: true` only in the environment file of builds Studio or the CMS opens (`environment.development.ts`, or a preview build's own file). Live Preview loads with a dynamic `import()`. |
| The canvas route mounted at the Canvas URL | A `canvas` route with `<cs-studio-canvas />`, before the catch-all route; with server rendering, `RenderMode.Client` for it. |
| Published, Composed of Sections, `ui_preview` | Unchanged: these are Studio-side. |

## Versions and app shapes

- **Angular 20 or later, standalone components.** The SDK's peer dependencies are `@angular/core`, `@angular/common` and `@angular/platform-browser`, 20.0.0 or later. An app still on `NgModule` bootstrapping isn't covered by the guides: say so, and don't invent a module setup.
- **Zoneless or zone.js.** `ng new` makes zoneless apps from Angular 21. Both work; never add `provideZoneChangeDetection(...)` to a zoneless app (`NG0908`).
- **Client or server rendering.** Ask which the user wants, or read it from the app: `"outputMode": "server"` and `src/server.ts` mean server rendering. Server rendering puts each template in the first HTML response for search engines and social previews.

## Security

Inherits the `studio` router's Security section. Angular-specific:

### Defaults

- Environment files ship in the browser bundle. Put only the delivery and preview tokens there, which are read-only, and set `livePreview: false` in the production file.

### Destructive Actions

Replacing `app.config.ts`, `app.routes.ts`, `app.routes.server.ts` or `app.html` overwrites the user's code. Show the diff and get confirmation before replacing a file that isn't fresh from `ng new`.

### Secrets

Never write a management token, an authtoken or an OAuth token into an Angular environment file or `angular.json`.

### Environment Variables

Use placeholders such as `your_stack_api_key`, `your_delivery_token` and `your_preview_token` in environment files, and keep the real files out of git when the team requires it (see [`angular-install-studio`](angular-install-studio.md) § Keep tokens out of git).
