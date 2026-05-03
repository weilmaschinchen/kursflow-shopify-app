import express from 'express';
import crypto from 'crypto';
import { KursflowClient } from './kursflow-client.js';
import db from '../db/index.js';

const router = express.Router();
const SHOPIFY_WEBHOOK_SECRET = process.env.SHOPIFY_WEBHOOK_SECRET;

function verifyShopifyWebhook(req, rawBody) {
  const hmacHeader = req.get('x-shopify-hmac-sha256');
  if (!hmacHeader) return false;
  const computed = crypto.createHmac('sha256', SHOPIFY_WEBHOOK_SECRET).update(rawBody, 'utf8').digest('base64');
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(hmacHeader, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function decrypt(encryptedText) {
  const decipher = crypto.createDecipheriv(
    'aes-256-cbc',
    Buffer.from(process.env.ENCRYPTION_KEY, 'hex'),
    Buffer.from(process.env.ENCRYPTION_IV, 'hex'),
  );
  return decipher.update(encryptedText, 'hex', 'utf8') + decipher.final('utf8');
}

async function handleCustomerWebhook(req, res) {
  let rawBody;
  if (Buffer.isBuffer(req.body)) {
    rawBody = req.body.toString('utf8');
  } else if (typeof req.body === 'string') {
    rawBody = req.body;
  } else {
    rawBody = JSON.stringify(req.body);
  }

  if (!verifyShopifyWebhook(req, rawBody)) {
    return res.status(401).send('HMAC mismatch');
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return res.status(400).send('Invalid JSON');
  }

  const shopDomain = req.get('x-shopify-shop-domain');
  if (!shopDomain) return res.status(400).send('Missing shop domain');

  const settings = await db.kursflowSettings.findOne({ where: { shopDomain } });
  if (!settings) {
    return res.sendStatus(200);
  }

  let apiKey;
  try {
    apiKey = decrypt(settings.encryptedApiKey);
  } catch (err) {
    console.error(`[customer-sync] decrypt error for ${shopDomain}: ${err.message}`);
    return res.sendStatus(200);
  }

  const client = new KursflowClient({ tenantSlug: settings.tenantSlug, apiKey });

  try {
    const result = await client.upsertCustomer({
      externalCustomerId: String(payload.id),
      externalCustomerSource: 'shopify',
      email: payload.email,
      firstName: payload.first_name,
      lastName: payload.last_name,
      phone: payload.phone,
      acceptsMarketing: !!payload.accepts_marketing,
      address: payload.default_address || null,
    });

    await db.processedCustomers.upsert({
      shopDomain,
      shopifyCustomerId: String(payload.id),
      kursflowCustomerId: result?.customerId || null,
      status: 'synced',
      errorMessage: null,
    });
  } catch (err) {
    console.error(`[customer-sync] upsert failed for ${payload.id}: ${err.message}`);
    await db.processedCustomers.upsert({
      shopDomain,
      shopifyCustomerId: String(payload.id),
      kursflowCustomerId: null,
      status: 'failed',
      errorMessage: err.message,
    });
  }

  return res.sendStatus(200);
}

async function safeHandler(req, res) {
  try {
    await handleCustomerWebhook(req, res);
  } catch (err) {
    console.error(`[customer-sync] unhandled error: ${err.message}`);
    res.sendStatus(200);
  }
}

router.post('/customers/create', express.raw({ type: 'application/json' }), safeHandler);
router.post('/customers/update', express.raw({ type: 'application/json' }), safeHandler);

export default router;
