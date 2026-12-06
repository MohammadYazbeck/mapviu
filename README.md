# MAPVIU

Production deployment preparation and verification: [DEPLOYMENT.md](DEPLOYMENT.md).

Next.js parcel map prototype and broker-platform work in progress. The full map
requires sign-in; client share links show only their authorized property pin
and selected parcel. Approved brokers can manage private listings in their own
organization; registration starts with an access request.

## Local setup

Use Node.js 22.16 or later. From `web/`:

```powershell
npm install
npm run setup:local
npm run db:migrate
npm run seed:test-accounts
npm run seed:admin
npm run dev
```

Open `http://localhost:3000`. `setup:local` creates an ignored `.env.local`
with a random authentication secret. The ignored SQLite database is
`data/mapviu.sqlite`; back it up before replacing it. Set `BETTER_AUTH_URL`
to the exact public origin if using another port or domain.
For Google satellite tiles, set the server-only `GOOGLE_MAP_TILES_API_KEY` to a
key restricted to Map Tiles API and the server IP. For place autocomplete, set the server-only
`GOOGLE_PLACES_API_KEY` to a separate server-only key restricted to Places API
(New) and Geocoding API. Duplicate parcel numbers and selected parcels look up
an estimated locality on demand; no returned address is saved.
The map uses Google satellite by default when its tile key is configured,
and falls back to Esri if Google is unavailable. Parcel-number search remains
separate from place search. Both APIs require billing and
quotas. The map and place endpoints have local in-memory request limits;
set Google Cloud daily quotas before public deployment.
Local account credentials are written to the Git-ignored
`TEST_ACCOUNTS.local.md` by the seed commands. The admin can approve, suspend,
reinstate, and ban broker organizations at `/admin`; suspension and bans require
a reason and all status changes are audited. The admin can inspect broker
listings read-only; each detail inspection is audited. Approval starts a
30-day trial. Admins may extend subscriptions by 1, 3, 6, or 12 calendar
months. An expired broker can still view their own listings, but cannot edit,
upload, or create links. Existing client links continue until their own expiry;
suspension or ban blocks them immediately.
Approved brokers can create, search, edit, and change the status of listings at
`/broker/listings`. New listings support sale, rent, both, or an ownership
share. Shares use a sale price and can be marked sold. Sale and rent have separate
SYP/USD prices and rent terms of 1, 3, 6, 12, 24, or 36 months. Area can be
entered in square meters or Syrian donums (1 donum = 1,000 square meters);
the form converts between them and stores square meters. The form
requires Syrian governorate, city/town, and neighborhood, as well as essential
property-type details. Existing JOD listings are preserved for manual review;
they are not converted automatically. Broker contact details can be saved at
`/broker/profile` and are inherited by new listings. Listings can also store
optional owner name and phone details for broker/admin use; client share pages
do not expose these fields.
Broker orders at `/broker/orders` record a listing/property name, long-form
request, owner name, and owner phone. Orders are private to the broker
organization, searchable, editable, and deletable. A listing detail can prefill
a new order; orders can also be created without an existing listing. Expired
brokers may view orders but cannot change them.
Brokers can upload a private profile photo (JPEG, PNG, or WebP, up to 5 MB).
Changing it replaces the stored image and deletes the previous file; removing
it deletes the current file. Expired brokers can view but not change the photo.
They can add up to 10 private JPEG, PNG, or WebP photos per listing (5 MB each).
Listings start as drafts and can be published after adding a photo; only
published listings can be shared. Optional type-specific details and a manual
map pin are supported; the pin is placed or dragged on the map without manual
coordinate fields. After placing the pin, a broker may explicitly attach one
nearby parcel or keep the pin alone. Attached parcels show a single highlighted
border on shared listing maps. These DXF-based links are provisional and should
be reviewed after the map geometry is verified. Links expire after
1 hour, 1 day, or 7 days, allow unlimited visits, and can hide price and
contact details independently. Brokers can change their password in Profile.
For a local manual reset, an admin with machine access can run:

```powershell
npm run reset:broker-password -- <admin-email> <broker-email>
```

The command prints a temporary password once, revokes the broker's sessions,
and records an audit event. Pass the password privately; the broker can change
it after signing in. Do not put it in the repository or a support ticket.

```powershell
npm test
npm run lint
npm run build
```

With the local server running, Chrome installed, and test accounts seeded,
run `npm run test:a11y` for the automated English/Arabic accessibility check.
`node scripts/verify-sharing.mjs` audits the client share page, and
`node scripts/verify-orders.mjs` checks the broker order workflow. These
checks do not replace manual keyboard and screen-reader review.

## Boundaries

- Broker registration does not grant access. Organization requests start pending
  and must be approved by a super-admin.
- Tenant-scoped queries must derive organization access from the server session.
- Do not use this local SQLite setup for production deployment. Persistent
  storage, secret management, media storage, and security
  review remain open work.
- Parcel geometry is provisional; see `../IMPLEMENTATION_ROADMAP.md` for the
  remaining product and map verification work.
- Arabic is the default RTL language, with an English switch. Automated billing
  is not yet implemented. Parcel attachments are broker-selected and provisional;
  a manual pin alone does not imply a verified parcel boundary. Map imagery
  requires access to its tile provider.
- The manual password-reset command is local-only. Email verification and
  self-service email password reset are deferred until an email provider is chosen.
- Local photos are written to ignored `data/uploads`. Production needs durable
  object storage and an upload gateway that enforces request size at the edge.
  The app caps multipart request bodies at 6 MB before parsing and individual
  images at 5 MB. Auth rate limiting is enabled, but the local in-memory store
  must be replaced with a shared store for multi-instance deployment.
- A share-link view is counted on each successful page load, including reloads.
  `HEAD`, prefetch, and photo requests do not count. A view grant lasts at most
  30 minutes and stops working immediately if the link is revoked, expires, or
  the broker/listing is disabled.
- The production build excludes local credentials, SQLite, and uploads from
  file tracing. A production deployment must supply durable external storage.
- `npm audit --omit=dev` currently reports no production dependency advisories.
  Development lint dependencies still have moderate advisories; review them
  before release rather than treating the production audit as a full security review.
