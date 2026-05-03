import express from 'express';
import crypto from 'crypto';
import { KursflowClient } from './kursflow-client.js';
import db from '../db/index.js';

const router = express.Router();
const SHOPIFY_WEBHOOK_SECRET = process.env.SHOPIFY_WEBHOOK_SECRET;

function decrypt(encryptedText) {
  const decipher = crypto.createDecipheriv(
    'aes-256-cbc',
    Buffer.from(process.env.ENCRYPTION_KEY, 'hex'),
    Buffer.from(process.env.ENCRYPTION_IV, 'hex')
  );
  return decipher.update(encryptedText, 'hex', 'utf8') + decipher.final('utf8');
}

router.post('/refunds/create', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const rawBody = req.body.toString();
    const hmac = req.get('x-shopify-hmac-sha256');
    const computed = crypto.createHmac('sha256', SHOPIFY_WEBHOOK_SECRET).update(rawBody).digest('base64');
    if (!hmac || !crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(computed))) {
      return res.status(401).send('Invalid HMAC');
    }

    const payload = JSON.parse(rawBody);
    const shopDomain = req.get('x-shopify-shop-domain');

    const settings = await db.kursflowSettings.findOne({ where: { shopDomain } });
    if (!settings) {
      return res.status(200).json({ skipped: true, reason: 'settings_not_found' });
    }

    const apiKey = decrypt(settings.encryptedApiKey);
    const client = new KursflowClient({ apiKey });

    const processed = await db.processedOrders.findOne({ where: { shopDomain, shopifyOrderId: String(payload.order_id) } });
    if (!processed) {
      return res.status(200).json({ skipped: true, reason: 'unmapped_order' });
    }

    if (!processed.kursflowBookingIds || !Array.isArray(processed.kursflowBookingIds)) {
      return res.status(200).json({ skipped: true, reason: 'no_bookings' });
    }

    // TODO: cancelBooking client method (current stub – logs only)
    for (const bookingId of processed.kursflowBookingIds) {
      try {
        await client.cancelBooking({ bookingId, reason: 'shopify_refund', externalRefundId: String(payload.id) });
      } catch (err) {
        console.error(`Cancel booking ${bookingId} failed:`, err.message);
      }
    }

    // Idempotency: store refund id in kursflowRefundIds JSON array
    // TODO: later replace with dedicated processedRefunds table
    const refundIds = Array.isArray(processed.kursflowRefundIds) ? processed.kursflowRefundIds : [];
    if (!refundIds.includes(String(payload.id))) {
      refundIds.push(String(payload.id));
      // TODO: refunded_at column needs migration, stored as meta for now
      await processed.update({ status: 'refunded', kursflowRefundIds: refundIds, refundedAt: new Date() });
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Webhook refund/create error:', error);
    // TODO: persist failure maybe via processedOrders update? Not yet.
    return res.status(200).json({ error: 'internal', message: 'Refund processing failed, logged' });
  }
});

export default router;
