# Page Dependency Trees

Local UI imports are traced below. Data/auth/service imports are listed where they determine the rendered branch but are not visual context payloads.

## `/broker`
Entry: `src/app/broker/page.tsx`
- `src/components/broker-header.tsx`
  - `src/components/locale-switcher.tsx`
    - `src/components/locale-provider.tsx`
  - `src/components/sign-out-button.tsx`
    - `src/components/locale-provider.tsx`
- `src/components/broker-setup.tsx`
  - `src/components/locale-provider.tsx`
- `src/lib/locale.ts`
- `src/lib/locale-server.ts`
- `src/lib/broker-access.ts`
- `src/lib/admin-service.ts`
- `src/lib/auth.ts`
- `src/lib/db.ts`

## `/broker/listings`
Entry: `src/app/broker/listings/page.tsx`
- `src/components/broker-header.tsx`
  - `src/components/locale-switcher.tsx`
  - `src/components/sign-out-button.tsx`
- `src/lib/listing-service.ts`
- `src/lib/locale.ts`
- `src/lib/locale-server.ts`
- `src/lib/auth.ts`

## `/broker/listings/new` and `/broker/listings/[id]`
Entries: `src/app/broker/listings/new/page.tsx`, `src/app/broker/listings/[id]/page.tsx`
- `src/components/broker-header.tsx`
- `src/components/listing-form.tsx`
  - `src/components/property-pin-map.tsx`
  - `src/components/locale-provider.tsx`
  - `src/lib/listing-extras.ts`
- detail only: `src/components/photo-manager.tsx`, `src/components/share-manager.tsx`
- `src/lib/listing-service.ts`, `src/lib/broker-profile.ts`, `src/lib/locale-server.ts`, `src/lib/auth.ts`

## `/broker/profile`
Entry: `src/app/broker/profile/page.tsx`
- `src/components/broker-header.tsx`
- `src/components/broker-profile-form.tsx`
- `src/components/change-password-form.tsx`
- `src/lib/broker-profile.ts`, `src/lib/locale.ts`, `src/lib/locale-server.ts`, `src/lib/auth.ts`

## `/sign-in`
Entry: `src/app/sign-in/page.tsx`
- `src/components/auth-form.tsx`
  - `src/components/locale-provider.tsx`
- `src/components/locale-switcher.tsx`
- `src/lib/locale.ts`, `src/lib/locale-server.ts`

## `/admin`
Entry: `src/app/admin/page.tsx`
- `src/components/admin-organizations.tsx`
  - `src/components/locale-provider.tsx`
- `src/components/sign-out-button.tsx`
- `src/components/locale-switcher.tsx`
- `src/lib/admin-service.ts`, `src/lib/locale.ts`, `src/lib/locale-server.ts`, `src/lib/auth.ts`

## `/s/[token]`
Entry: `src/app/s/[token]/page.tsx`
- `src/components/shared-property-pin.tsx`
  - `src/components/property-pin-map.tsx`
- `src/components/locale-switcher.tsx`
- `src/lib/share-service.ts`, `src/lib/listing-extras.ts`, `src/lib/locale.ts`, `src/lib/locale-server.ts`

All pages also use `src/app/layout.tsx`, `src/app/globals.css`, and `src/components/locale-provider.tsx`.
