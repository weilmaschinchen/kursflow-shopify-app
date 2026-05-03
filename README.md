# kursflow Shopify App

Embedded Shopify-App die Bestellungen aus Shopify in Kurs-Buchungen bei [kursflow](https://kursflow.de) übersetzt.

## Status

**v0.1.0** — Foundation. Inbound Order-Sync (Shopify → kursflow), Polaris-Settings-UI, Theme-App-Extension.

## Architektur

```
Shopify Store ──► orders/create webhook
                       │
                       ▼
                 web/api/webhook-orders.js  (HMAC-Verify + Idempotenz)
                       │
                       ▼
                 web/api/kursflow-client.js  (Axios-Client)
                       │
                       ▼
            https://<tenant>.kursflow.de/api/v1/integrations/shopify/order
```

Frontend (embedded Polaris):
- `/settings` → kursflow-Verbindung konfigurieren (Tenant-Slug + API-Key)
- Theme-App-Extension `kursflow-courses` → Storefront-Widget für Kursliste

## Setup

```bash
shopify app init kursflow-shopify-app --template=node
cd kursflow-shopify-app
# Files aus diesem Repo drüberlegen
npm install axios
```

## Wiring (siehe README-CUSTOM.md)

1. `web/index.js` ergänzen:
   ```js
   import settingsRouter from './api/settings.js';
   import webhookOrdersRouter from './api/webhook-orders.js';
   app.use('/api/settings', settingsRouter);
   app.use('/api/webhooks', webhookOrdersRouter);
   ```

2. `shopify.app.toml` Webhook-Subscriptions:
   ```toml
   [webhooks]
   api_version = "2024-10"
   [[webhooks.subscriptions]]
   topics = ["orders/create", "orders/paid"]
   uri = "/api/webhooks"
   ```

3. Migration: `cd web && npx sequelize-cli db:migrate`

4. Theme-Extension: `shopify app deploy`

## ENV

- `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET` — Standard Shopify-CLI
- `SHOPIFY_WEBHOOK_SECRET` — für HMAC-Verify
- `ENCRYPTION_KEY` (32-byte hex), `ENCRYPTION_IV` (16-byte hex) — AES-256-CBC für API-Key-Storage

## License

MIT
