import express from 'express';
import crypto from 'crypto';
import { KursflowClient } from './kursflow-client.js';
import db from '../db/index.js';

const router = express.Router();

const SHOPIFY_WEBHOOK_SECRET = process.env.SHOPIFY_WEBHOOK_SECRET;

function verifyShopifyWebhook(req, rawBody) {
  const hmacHeader = req.get('x-shopify-hmac-sha256');
  if (!hmacHeader) {
    return false;
  }
  const hash = crypto.createHmac('sha256', SHOPIFY_WEBHOOK_SECRET)
    .update(rawBody, 'utf8')
    .digest('base64');
  
  const hashBuffer = Buffer.from(hash, 'utf8');
  const hmacBuffer = Buffer.from(hmacHeader, 'utf8');
  
  return crypto.timingSafeEqual(hashBuffer, hmacBuffer);
}

function decrypt(encryptedText) {
  const algorithm = 'aes-256-cbc';
  const key = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
  const iv = Buffer.from(process.env.ENCRYPTION_IV, 'hex');
  const decipher = crypto.createDecipheriv(algorithm, key, iv);
  let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

async function handleOrderWebhook(req, res) {
  // Extract raw body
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
  } catch (e) {
    return res.status(400).send('Invalid JSON');
  }

  const shopDomain = req.get('x-shopify-shop-domain');
  if (!shopDomain) {
    return res.status(400).send('Missing shop domain');
  }

  const settings = await db.kursflowSettings.findOne({ where: { shopDomain } });
  if (!settings) {
    console.log(`Skipping order webhook for ${shopDomain}: no kursflow settings found`);
    return res.sendStatus(200);
  }

  let apiKey;
  try {
    apiKey = decrypt(settings.apiKey);
  } catch (err) {
    console.error(`Failed to decrypt apiKey for shop ${shopDomain}: ${err.message}`);
    await db.processedOrders.upsert({
      shopDomain,
      shopifyOrderId: String(payload.id),
      kursflowBookingIds: [],
      status: 'failed',
      errorMessage: `Decrypt error: ${err.message}`
    });
    return res.sendStatus(200);
  }

  const client = new KursflowClient({ apiKey });

  const bookingIds = [];
  for (const item of payload.line_items || []) {
    if (item.sku && item.sku.startsWith('kursflow:')) {
      const eventId = item.sku.slice('kursflow:'.length);
      try {
        const booking = await client.createBooking({
          eventId,
          customerEmail: payload.email,
          customerName: `${payload.customer?.first_name ?? ''} ${payload.customer?.last_name ?? ''}`.trim(),
          externalOrderId: String(payload.id),
          externalOrderSource: 'shopify'
        });
        if (booking && booking.id) {
          bookingIds.push(booking.id);
        }
      } catch (err) {
        throw err;
      }
    }
  }

  const status = bookingIds.length > 0 ? 'linked' : 'skipped';

  await db.processedOrders.upsert({
    shopDomain,
    shopifyOrderId: String(payload.id),
    kursflowBookingIds: bookingIds,
    status,
    errorMessage: null
  });

  return res.sendStatus(200);
}

async function safeHandler(req, res) {
  try {
    await handleOrderWebhook(req, res);
  } catch (err) {
    console.error(`Unhandled error in order webhook: ${err.message}`);
    try {
      const shopDomain = req.get('x-shopify-shop-domain') || 'unknown';
      let orderId = 'unknown';
      try {
        const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
        const payload = JSON.parse(rawBody);
        orderId = String(payload.id);
      } catch {}
      await db.processedOrders.upsert({
        shopDomain,
        shopifyOrderId: orderId,
        kursflowBookingIds: [],
        status: 'failed',
        errorMessage: `Unhandled: ${err.message}`
      });
    } catch {}
    res.sendStatus(200);
  }
}

router.post('/orders/create', express.raw({ type: 'application/json' }), safeHandler);
router.post('/orders/paid', express.raw({ type: 'application/json' }), safeHandler);

export default router;
