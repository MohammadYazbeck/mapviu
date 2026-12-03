# Extractable Components

## BrokerHeader
- Source: `src/components/broker-header.tsx`
- Category: layout
- Description: White top navigation with the exact MAPVIU logo, Listings/Profile/Map links, language switch, and sign-out.
- Extractable props: `activeItem` (`listings` or `profile` or `none`)
- Hardcoded: logo position and size, navigation destinations, brand colors, compact mobile wrapping.

The app has no shared sidebar, footer, or primitive component library. LocaleSwitcher and SignOutButton are behavioral controls inside BrokerHeader, not standalone design components to extract.
