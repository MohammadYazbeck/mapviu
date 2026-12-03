# Theme

## Compact Tokens
- Brand: deep teal `#30776d`, vivid orange `#ff5b04`, ink `#16232b`.
- Surfaces: white `#ffffff`, pale gray-green `#f5f8f7`; borders `#dce7e4` and `#cbdcd7`.
- Text: ink `#16232b`, secondary `#57716c`, muted `#526760`.
- Typography: Geist Sans on English; Tahoma/Arial on Arabic RTL. Most UI text is 12-16px, page headings 24-30px.
- Radius: mostly 6px (`rounded-md`), individual status labels 4px (`rounded`).
- Spacing: Tailwind 4px scale, max page width 5xl for broker and 6xl for admin, mobile padding 16px and desktop 32px.
- Motion: hover underline/color only; no transitions established.
- Breakpoints: Tailwind `sm` at 640px. Layouts stack on mobile.

## Raw `src/app/globals.css`

```css
@import "tailwindcss";

:root {
  --background: #ffffff;
  --foreground: #16232b;
  --brand-green: #30776d;
  --brand-orange: #ff5b04;
  --brand-navy: #16232b;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
}

body {
  background: var(--background);
  color: var(--foreground);
  font-family: var(--font-geist-sans), Arial, Helvetica, sans-serif;
}

button,
input {
  font: inherit;
}

:where(a, button, input, select, textarea, [tabindex]):focus-visible {
  outline: 3px solid #ff5b04;
  outline-offset: 2px;
}

.leaflet-control-zoom {
  border: 0 !important;
  box-shadow: 0 10px 25px rgba(22, 35, 43, 0.16) !important;
}

.leaflet-control-zoom a {
  border-color: rgba(48, 119, 109, 0.16) !important;
  color: var(--brand-navy) !important;
}

.leaflet-control-attribution {
  border-top-left-radius: 6px;
  color: rgba(22, 35, 43, 0.72);
}

.leaflet-control-attribution a {
  color: #245c54 !important;
  text-decoration: underline !important;
}

.parcel-number-label {
  background: transparent;
  border: 0;
}

.parcel-number-label div {
  transform: translate(-50%, -135%);
  white-space: nowrap;
  border: 1px solid rgba(22, 35, 43, 0.22);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 2px 8px rgba(22, 35, 43, 0.16);
  color: var(--brand-navy);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
  padding: 2px 6px;
}

.parcel-dimension-label {
  background: transparent;
  border: 0;
  pointer-events: none;
}

.parcel-dimension-label div {
  --angle: 0deg;
  position: absolute;
  left: 0;
  top: 0;
  transform: translate(-50%, -50%) rotate(var(--angle));
  transform-origin: center;
  white-space: nowrap;
  border: 1px solid rgba(255, 91, 4, 0.38);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 4px 12px rgba(22, 35, 43, 0.18);
  color: var(--brand-navy);
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
  padding: 4px 6px;
}
html[dir="rtl"] body { font-family: Tahoma, Arial, sans-serif; }
.property-pin-icon { background: transparent; border: 0; }
.property-pin-dot { display: block; width: 24px; height: 24px; border: 4px solid white; border-radius: 50%; background: #ff5b04; box-shadow: 0 2px 9px rgba(22, 35, 43, .45); }
```

There is no `tailwind.config` file; Tailwind 4 uses the CSS-first configuration above.
