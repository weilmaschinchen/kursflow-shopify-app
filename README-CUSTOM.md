# kursflow-Custom-Wiring

Anleitung für Entwickler, die diese Custom-Files in ein bestehendes Shopify-CLI-Scaffold (`shopify app init --template=node`) integrieren.

## 1. Web-Server (web/index.js)

```js
import settingsRouter from './api/settings.js';
import webhookOrdersRouter from './api/webhook-orders.js';

// nach den Standard-Auth-Middlewares:
app.use('/api/settings', settingsRouter);
app.use('/api/webhooks', webhookOrdersRouter);
```

## 2. Shopify-Webhooks (shopify.app.toml)

```toml
[webhooks]
api_version = "2024-10"

[[webhooks.subscriptions]]
topics = ["orders/create"]
uri = "/api/webhooks/orders/create"

[[webhooks.subscriptions]]
topics = ["orders/paid"]
uri = "/api/webhooks/orders/paid"
```

## 3. Migration

```bash
cd web
npx sequelize-cli db:migrate
```

Erstellt Tabellen `kursflow_settings` und `processed_orders`.

## 4. Frontend-Routes (web/frontend/Routes.jsx)

```jsx
import SettingsPage from './pages/Settings';

<Route path="/settings" element={<SettingsPage />} />
```

## 5. Theme-Extension veröffentlichen

```bash
shopify app deploy
```

Storefront-Block `kursflow-courses` ist dann im Theme-Editor verfügbar.

## 6. ENV-Vars

| Variable | Zweck |
|---|---|
| `SHOPIFY_API_KEY` | Shopify-CLI Standard |
| `SHOPIFY_API_SECRET` | Shopify-CLI Standard |
| `SHOPIFY_WEBHOOK_SECRET` | HMAC-Verify |
| `ENCRYPTION_KEY` | 32-byte hex (AES-256-CBC für API-Key-Storage) |
| `ENCRYPTION_IV` | 16-byte hex (AES-256-CBC IV) |

Generate Keys:
```bash
openssl rand -hex 32  # für ENCRYPTION_KEY
openssl rand -hex 16  # für ENCRYPTION_IV
```

## 7. SKU-Pattern für Mapping

Setze in deinen Shopify-Produkten als SKU:
```
kursflow:<event-id>
```

z.B. `kursflow:evt_abc123` — bei Bestellung wird automatisch eine Buchung in kursflow erstellt.
