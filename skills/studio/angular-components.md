---
name: angular-components
---

## When to use

Everything on the component side of Studio in an Angular app: registering a component, how Studio's props reach inputs, `wrap: false` and the host element, edit tags for Visual Editor, slots and slot data, lazy components, Studio's advanced built-ins, Studio state, rich text, design tokens, design classes and breakpoints, and the per-node helpers (`injectData`, `injectSelected`, hidden-element notifications). Topics 5 to 10 of [`angular-studio`](angular-studio.md).

Use when the project is an Angular app and the user wants to register or fix a component for Studio, or when `register-component`, `register-component-cslp`, `make-visual-editor-editable`, `wire-slot-data`, `wire-studio-state`, `register-json-rte`, `register-breakpoints` or `import-design-tokens` reaches a step with app code. What to register (atoms, layouts, sections, prop contracts) stays in those guides and in `decompose-jsx-to-atomics` / `design-component-library`: they apply to Angular unchanged. Run after [`angular-install-studio`](angular-install-studio.md).

# Studio components in an Angular app

## Register a component

A registration takes the same fields as in the React SDK (`type`, `displayName`, `props`, `thumbnailUrl`, `wrap`, `sections`, …; see `register-component` and `register-component-prop-contracts`), with an Angular component class as `component`.

```ts
// src/app/components/blog-hero.ts
import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { StudioAttrsDirective } from "@contentstack/studio-angular";

@Component({
  selector: "app-blog-hero",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StudioAttrsDirective],
  template: `
    @if (image()) {
      <img [src]="image()" alt="" />
    }
    <h1 [csStudioAttrs]="cslp()?.['title']">{{ title() }}</h1>
    <p [csStudioAttrs]="cslp()?.['summary']">{{ summary() }}</p>
  `,
  styles: `:host { display: block; }`,
})
export class BlogHero {
  readonly title = input<string>();
  readonly summary = input<string>();
  readonly image = input<string>();
  /** The Live Preview edit tag of every bound prop, by prop name. */
  readonly cslp = input<Record<string, Record<string, string>>>();
}
```

```ts
// src/app/studio/register-components.ts
import "./contentstack";
import { registerComponents } from "@contentstack/studio-angular";
import { BlogHero } from "../components/blog-hero";

registerComponents([
  {
    type: "blog-hero",
    component: BlogHero,
    displayName: "Blog Hero",
    thumbnailUrl: "https://…/blog-hero.png",
    wrap: false,
    props: {
      title: { type: "string", displayName: "Title" },
      summary: { type: "string", displayName: "Summary", control: "large" },
      image: { type: "imageurl", displayName: "Image" },
    },
  },
]);
```

How Studio reaches the component:

| Input | What it gets |
|---|---|
| An input named after a prop (`title`) | The prop's resolved value |
| `cslp` | Every bound prop's edit tag, keyed by prop name |
| An input aliased `$title`: `input(undefined, { alias: "$title" })` | That one prop's edit tag |
| `studioAttributes`, `className` | Studio's builder attributes and design classes. Declare neither and the SDK puts them on the host element |

**`wrap: false`** makes the component's host element the element authors select. Angular host elements are `display: inline` by default, so give it a layout in `:host`, or it collapses and can't be selected. Leave `wrap` out and the SDK wraps the component in a `<div>` instead.

**Change detection**: `OnPush` is the default from Angular 22; the explicit line keeps it on 20 and 21. Inputs are signals: read them as `title()` in templates.

**Lazy components** keep a component out of the initial bundle; its code loads the first time a template uses it, and the server render and hydration wait for it:

```ts
import { registerLazyComponent } from "@contentstack/studio-angular";

registerLazyComponent(
  { type: "blog-faq", displayName: "FAQ", props: { topics: { type: "array", displayName: "Topics", items: { type: "any" } } } },
  () => import("../components/blog-faq.component").then((m) => m.BlogFaqComponent),
);
// Same inside registerComponents: component: () => import("…").then((m) => m.BlogFaqComponent)
```

**Studio's advanced built-ins** (Card, Tooltip, Menubar, …): `registerComponents([...getAdvancedComponents(), ...yourComponents])`, or only some with `getAdvancedComponents(undefined, ["card", "tooltip"])`. Basic built-ins (Box, Text, Image, Repeater…) need nothing.

## Edit tags

Visual Editor edits a value in place only when its element carries the value's edit tag as `data-cslp`. In Angular:

1. `cslp: { appendTags: settings.livePreview }` in `studioSdk.init` ([`angular-install-studio`](angular-install-studio.md) § Start the SDK). Without it the `cslp` input stays empty.
2. A `cslp` input on the component (or `$<prop>` aliased inputs).
3. `[csStudioAttrs]="cslp()?.['<prop>']"` on the element that shows that prop's value.

Only props **bound to an entry field** have a tag (`homepage.<entry_uid>.en-us.title`); a value typed in Studio has none. Use the SDK's directive only: never write `[attr.data-cslp]` or build tag strings by hand. To hand a tag to a child component, pass `cslp()?.['<prop>']` to a child input and spread it there with `[csStudioAttrs]`.

## Slots

A `slot` prop arrives as a `StudioSlot`; place it with `[csStudioSlot]`:

```ts
import { Component, input } from "@angular/core";
import { StudioSlotDirective, type StudioSlot } from "@contentstack/studio-angular";

@Component({
  selector: "app-card-row",
  imports: [StudioSlotDirective],
  template: `<div class="card-row"><ng-container [csStudioSlot]="cards()" /></div>`,
})
export class CardRowComponent {
  readonly cards = input<StudioSlot>();
}
```

Register it with `cards: { type: "slot", displayName: "Cards" }`. In the canvas an empty slot shows its drop target. `isStudioSlot(value)` tells a slot from other input values. Sections and section slots need no registration: a placed section renders with the template.

## Slot data

Give a slot's children data of the component's own (the React SDK's `<Slot data>`); authors bind the children to it as slot data (Component Data → External Data in the binding picker):

```html
<ng-container [csStudioSlot]="cards()" [csStudioSlotData]="{ product: product() }" />
```

The children see it as `component_props`, merged over inherited data; the nearest slot wins. Slot data, bindings and naming rules are otherwise as in `wire-slot-data`.

## Studio state

Declare variables as in `wire-studio-state` (`registerGlobalStateVariables`, `registerComponentStateVariable`, `registerStudioFunctions`), then read and write them in a component with `injectStudioState`, a signal:

```ts
import { injectStudioState } from "@contentstack/studio-angular";

export class Greeting {
  readonly greeting = injectStudioState<string>("site:greeting");
  // template: {{ greeting() }}   update: this.greeting.set("Hi") or .set((prev) => prev + "!")
}
```

Every reader updates together. The server render and hydration draw the declared default; the live value follows after hydration.

## Rich text

```ts
import { injectStudioRichText } from "@contentstack/studio-angular";

readonly body = input<unknown>();
readonly html = injectStudioRichText(() => ({ text: this.body() }));
// template: <div [innerHTML]="html()"></div>
```

It returns sanitized HTML for JSON RTE, HTML and Markdown values. `[csStudioRichText]` does the same in a template. Custom element rendering and embedded entries use `registerJSONRTE`, `registerRTERenderer` and `registerEmbeddedEntryRenderer` exactly as in `register-json-rte` (shared functions).

## Design tokens, classes and breakpoints

Register them after `studioSdk.init` and before `registerComponents`, for example in `register-components.ts`:

```ts
import { registerBreakpoints, registerDesignClasses, registerDesignTokens } from "@contentstack/studio-angular";

export const tokens = registerDesignTokens({ colorTokens: { brand: "#6c5ce7", ink: "#1b1b1f" } });
registerDesignClasses([{ name: "card-shadow", displayName: "Card shadow" }]); // CSS lives in your stylesheet
registerBreakpoints([
  { id: "default", displayName: "Desktop", previewSize: { width: 1280, height: 800 } },
  { id: "tablet", displayName: "Tablet", query: "(max-width: 900px)", previewSize: { width: 768, height: 1024 } },
]);
```

Options and shapes are the same as in `import-design-tokens` and `register-breakpoints`. `registerDesignTokens` returns the tokens as CSS-variable references grouped by style property, such as `tokens.background.color.brand` (`var(--token-background_color_brand)`), for components' default styles. A registered design class reaches the component through `className` (or the host element when it declares none).

## Per-node helpers

| API | What it gives |
|---|---|
| `injectData()` | The data in scope where the component sits (page, Repeater item, section), as a signal |
| `injectSelected()` | `true` while this node, or one inside it, is selected in the canvas; `false` outside Studio and on the server |
| `injectHiddenElementNotification()` | `openHiddenElementNotification` / `closeHiddenElementNotification`, to tell Studio a hidden element (menu, popover) opened or closed |

## Pitfalls

| Pitfall | Why it bites | Fix |
|---|---|---|
| `wrap: false` and no `:host` layout | Host is `display: inline`; it collapses and authors can't select it | `:host { display: block; }` (or the layout the component needs) |
| No `cslp` input or no `[csStudioAttrs]` on the value's element | No `data-cslp`; Visual Editor can't edit the value in place | Both, on every element showing a bound value |
| `[attr.data-cslp]` written by hand | Breaks when tag shapes change; not the SDK contract | `[csStudioAttrs]` only |
| `appendTags` off in the build Studio opens | `cslp` stays empty | `livePreview: true` in that build's environment file |
| Registration `type` differs from the type Studio saved | "This component is unavailable" in the canvas | Match `type` exactly |
| Different registrations on server and browser | `NG05xx` hydration error | Register in `register-components.ts`, imported from `app.config.ts` |
| A component that renders a whole page or several headings/images | Authors can't rearrange it; bindings break | Decompose first (`decompose-jsx-to-atomics` applies to Angular templates too) |
| `useSlot`, `<Slot>`, hooks or JSX copied from a React guide | Doesn't exist in Angular; compiles into nothing editable | The Angular APIs above |
