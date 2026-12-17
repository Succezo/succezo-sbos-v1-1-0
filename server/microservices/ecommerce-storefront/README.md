# Ecommerce Storefront Microservice (`ecommerce-storefront`)

Owns **Blueprint Module #04 (`ecommerce`)** cleanly separated from authoritative order/payment settlement (`commerce-orders`).

## Responsibilities
- Full storefront customization (headline/kicker, custom categories, modality tabs, enabled currencies, promo banner, tax/shipping zones, configurable product customizer attribute groups, checkout & feature toggles).
- Faceted catalog filtering backed by authoritative stock counts.
- Server-validated coupon campaigns, persisted wishlists, and recoverable saved carts.

## API Contract (`/api/v1/ecommerce/*`)
- `GET /ecommerce/config` (Public) — Fetch active storefront customization.
- `PUT /ecommerce/config` (Authenticated) — Save storefront customization.
- `POST /ecommerce/config/reset` (Authenticated) — Restore defaults.
- `GET /ecommerce/catalog` (Public) — Query faceted catalog with live pricing & stock.
- `POST /ecommerce/coupons/validate` (Public, rate-limited) — Validate coupon rule server-side.
- `GET/POST /ecommerce/wishlists` (Authenticated) — Toggle persisted wishlist items.
- `GET/PUT /ecommerce/saved-carts` (Authenticated) — Persist recoverable carts.
