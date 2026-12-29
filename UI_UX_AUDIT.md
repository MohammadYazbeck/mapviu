# MAPIVU | UI and UX audit

## 1. Executive summary

MAPIVU serves Syrian real estate brokers, administrators and clients viewing private links. Brokers need to locate, compare, update and share properties quickly. Administrators need to act on requests. Clients need to understand the offer and reach the broker. The redesign gives those tasks priority over dashboard decoration. It retains the existing routes, data model, permissions, prices and map calculations.

| Area | Original Issue | Improvement | Status |
| --- | --- | --- | --- |
| Visual consistency | Repeated header and record treatments diverged | Shared public header, controls and property rows | Implemented |
| Brand identity | Generic workspace title dominated the office identity | Office name and existing aerial imagery lead the broker view | Visually checked |
| Typography | Heavy labels competed with titles and prices | Distinct metadata, headings and numeric emphasis | Checked in both languages |
| Layout quality | Banner, separate tiles and follow-ups pushed properties down | Compact overview and recent inventory first | Compared at 320px |
| Responsiveness | Dense rows left little space for actions | Narrow rows separate price and sharing from details | 432 width checks passed |
| Accessibility | Some visible control labels differed from their accessible names | Native step text, language and filter names, stronger focus treatment | Automated checks passed; manual review remains |
| Performance | Aerial image could arrive after page text | Responsive image selection and early loading | Local sample only |
| User experience | Different row layouts required re-learning where to look | Consistent facts, status, prices and share action | Editor and account checks passed |
| Conversion readiness | Secondary actions competed with registration and listing creation | Clear entry actions, property pricing and contact hierarchy | Not measured with users |

## 2. Original design weaknesses

The broker dashboard spent much of a phone screen introducing the workspace. On the 320px Arabic baseline, follow-ups appeared before the first property. Listing metadata, badges and actions competed for width. Admin settings distracted from pending decisions. Public entry, password recovery and unavailable-link screens used inconsistent navigation. Mobile wizard labels and legacy verification selectors did not consistently reflect the visible workflow.

## 3. Creative direction

Use geography as the identifying visual element. Keep the existing logo, aerial photography, green actions and occasional orange emphasis. Reserve large imagery for introduction and orientation. Use aligned rows and dividers for operational tasks. Give client photographs and commercial terms more prominence than management controls. Do not invent property photos, testimonials or counts.

## 4. Design system

Shared CSS in `src/app/globals.css` and `workspace.css` defines surface, ink, action, border, type, spacing, sizing, focus, layering and motion conventions. Landing, listing flow and shared-listing styles handle their respective layouts. Existing React components and native controls remain the basis of the system; no new UI library. Some legacy utility classes remain.

## 5. Typography

Office and property names lead, supporting facts recede and prices remain distinct from rent terms. Mixed-direction values use isolation where necessary. Form controls retain readable mobile sizing. Numbered wizard steps keep their full accessible text even when the visual layout has room only for numbers.

## 6. Color and spacing

White surfaces sit on a quiet neutral page. Thin rules separate related records instead of repeating elevated cards. Green identifies selected states and principal actions. Orange is reserved for emphasis. Image shading protects text legibility. Shared gutters and smaller vertical gaps bring inventory closer to the top without removing facts.

## 7. Components updated

- PublicHeader, WorkspaceHeader, LocaleSwitcher, WorkspaceLoading, AuthForm and password visibility controls.
- ListingSummaryRow, ListingTabs, ListingFilters, StepNavigation and listing flow styles.
- AdminOrganizations, client listing and collection presentation, and map search controls.
- Shared input, focus, button, dialog, status, empty and loading treatments. Existing special-purpose map and account interactions retained.

## 8. Pages updated

| Journey | Scope |
| --- | --- |
| Public | Landing and welcome, sign-in, registration, password reset and a bilingual not-found page |
| Broker | Overview, inventory, creation and editing, collections, requests, account and authenticated map |
| Admin | Overview and approvals, reports, brokers, organization details and read-only property inspection |
| Client | Listing and collection previews, shared presentation and unavailable links |

Scope includes shared layout and component changes, not a separate rewrite of every route. No storefront checkout applies.

## 9. Responsive improvements

The broker summary becomes a compact two-by-two grid on narrow screens. Property rows respond to their container, including dashboard columns. Price and sharing move below details when necessary. At 320px in Arabic, the first property and its share action are now visible above the navigation. Desktop retains aligned detail columns. Logical alignment and mobile navigation clearance support both reading directions.

## 10. Accessibility

Improved heading order, keyboard focus, control names and reduced-motion handling. The bilingual missing route offers a route home. Tested Escape in the account dialog, Enter in map search, filters, pin placement and step navigation. Automated scans are not certification of WCAG 2.2 AA. Full keyboard traversal, screen readers, text magnification and contrast over variable photography still need manual review.

## 11. Performance

The landing image uses responsive sizing and preload. The final local Chrome run observed a largest-contentful-paint candidate of 224 ms for English at 1280px and 80 ms for Arabic at 390px. Observed early layout-shift sums were zero. Samples ended 500 ms after hero decoding, before synthetic resizing. The same browser context was reused, with no network throttling. These are not comparable cold loads, full-session CLS, field results or evidence of a speed increase. INP and conversion rates were not measured.

## 12. Before and after screenshots

Local test-account screenshots stay under ignored `data/ui-audit`, outside the public folder. These relative links work on the audit machine, not a fresh clone. Do not publish private inventory captures. The final runner waits for hero decoding; an early blank baseline capture alone does not establish an image failure.

| View | Before | After |
| --- | --- | --- |
| Landing desktop | [Before](data/ui-audit/before/landing-en-1280.png) | [After](data/ui-audit/after/landing-en-1280.png) |
| Sign-in mobile | [Before](data/ui-audit/before/signin-en-390.png) | [After](data/ui-audit/after/signin-en-390.png) |
| Broker RTL | [Before](data/ui-audit/before/broker-ar-320.png) | [After](data/ui-audit/after/broker-ar-320.png) |
| Broker desktop | [Before](data/ui-audit/before/broker-en-1280.png) | [After](data/ui-audit/after/broker-en-1280.png) |
| Inventory mobile | [Before](data/ui-audit/before/listings-en-390.png) | [After](data/ui-audit/after/listings-en-390.png) |
| Listing creation RTL | [Before](data/ui-audit/before/newListing-ar-320.png) | [After](data/ui-audit/after/newListing-ar-320.png) |
| Admin desktop | [Before](data/ui-audit/before/admin-en-1280.png) | [After](data/ui-audit/after/admin-en-1280.png) |
| Client preview | [Before](data/ui-audit/before/client-en-390.png) | [After](data/ui-audit/after/client-en-390.png) |

## 13. Verification results

- Production build, ESLint, TypeScript no-emit, Git whitespace checks and 72/72 automated tests passed.
- Playwright in local Chrome: 24 views or states in English and Arabic at 320, 375, 390, 430, 768, 1024, 1280, 1440 and 1920 CSS pixels. No document overflow over 1px on the final pass. This does not detect every clipped child or overlap. Representative screenshots were visually compared.
- `node scripts/review-ui.mjs after`: 48 axe scans (English desktop and Arabic mobile) with no reported violations in the selected WCAG tags. Requires local Chrome and seeded test accounts. Preserve the existing before folder when repeating.
- `npm run test:a11y`: 13 scans clean, including open filters and the pin form. Area conversion and adding a pin passed. Editor, account-layout and map-zoom verification scripts passed. Pinching did not change page scale on either tested map.
- Console/network review: intentional 404 for the missing route; local Google tile session returned HTTP 403. No uncaught page exception recorded by the final matrix. Map UI and gestures were exercised, but successful satellite delivery was not verified.
- No existing order was available for an edit-detail capture. The list and new order were exercised. Authenticated previews and invalid public tokens were checked, not live recipient links. No production deployment performed.

## 14. Remaining recommendations

1. Retest satellite sessions with authorized server access and confirm loading, recovery and placement on a slow connection.
2. Verify a populated request, valid expiring links, long names and varied real property images using authorized staging records.
3. Check installed-app safe areas, keyboard opening and zoom on physical iOS and Android devices. Test VoiceOver and TalkBack in Arabic and English.
4. Measure field LCP, INP and CLS and observe brokers completing their first share before claiming performance or conversion gains.
