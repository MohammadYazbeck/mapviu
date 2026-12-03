# Routes

Next.js App Router; all pages use `src/app/layout.tsx`.

| URL | Entry | Main UI |
| --- | --- | --- |
| `/` | `src/app/page.tsx` | Public parcel map; excluded from this redesign |
| `/sign-in` | `src/app/sign-in/page.tsx` | Authentication and broker registration |
| `/broker` | `src/app/broker/page.tsx` | Broker workspace and account state |
| `/broker/listings` | `src/app/broker/listings/page.tsx` | Searchable private portfolio |
| `/broker/listings/new` | `src/app/broker/listings/new/page.tsx` | New listing form |
| `/broker/listings/[id]` | `src/app/broker/listings/[id]/page.tsx` | Listing edit, photos, sharing |
| `/broker/profile` | `src/app/broker/profile/page.tsx` | Contact profile and password |
| `/admin` | `src/app/admin/page.tsx` | Admin metrics, broker review, audit |
| `/admin/brokers/[id]` | `src/app/admin/brokers/[id]/page.tsx` | Broker listing inspection |
| `/admin/brokers/[id]/listings/[listingId]` | `src/app/admin/brokers/[id]/listings/[listingId]/page.tsx` | Read-only listing detail |
| `/s/[token]` | `src/app/s/[token]/page.tsx` | One shared listing for a client |

There is no separate router config. API routes are under `src/app/api/` and are not design targets.
