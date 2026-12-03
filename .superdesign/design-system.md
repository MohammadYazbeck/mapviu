# MAPVIU Product UI Design System

## Product and audience
MAPVIU is a private real-estate portfolio for Syrian brokers. Brokers create and organize listings, attach photos and an optional manual pin, then share one property with a client through an expiring link. Admins approve broker organizations, manage subscriptions, and inspect listings read-only. The parcel map is public but excluded from this redesign.

## Visual direction
Keep the real MAPVIU `public/logo.png` and the established brand colors: teal `#30776D`, orange `#FF5B04`, ink `#16232B`. Modernize the non-map product as a calm professional operations tool: crisp hierarchy, purposeful white space, organized information density, clear states, and subtle responsive motion. Avoid marketing heroes, giant decorative cards, gradients, or illustrations. The property listing photo is the client view's visual focus; broker/admin screens prioritize efficient work.

## Layout and type
- English: Geist Sans. Arabic: Tahoma/Arial, RTL. Both layouts must fit mobile widths without horizontal scroll.
- Page maximum width about 1120px; forms narrower (700-850px). Use full-width sections with subtle dividers, not cards nested in cards.
- Desktop: compact persistent top navigation, contextual page header with action, horizontal filters, row-based lists. Mobile: wrapped navigation, stacked controls, comfortable touch targets.
- Page headings 26-32px; section headings 17-20px; body 14-16px; metadata 12-13px. No viewport-scaled font sizes or negative tracking.

## Colors and controls
- Background `#f5f8f7`, surface `#ffffff`, foreground `#16232b`, secondary text `#526760`, border `#dce7e4`.
- Primary commands use teal; orange is a restrained action/highlight accent. Semantic states may use muted green, amber, and red with accessible contrast.
- Radius 4-6px. Inputs and buttons have stable dimensions, visible hover and orange focus ring. Icons should use an established library if added to the codebase.
- Avoid one-color monotony: balance teal with ink, neutral surfaces, orange accents, and status color.

## Content and behavior
- Keep all existing labels and workflow semantics; do not invent public listing discovery or subscription billing.
- Preserve Arabic default and English switch; reflect RTL in navigation, list rows, labels, and actions.
- Preserve accessibility: semantic headings, labeled forms, keyboard access, visible focus, high contrast.
- Use restrained transitions for hover/selection and state feedback, honoring reduced-motion preferences.
