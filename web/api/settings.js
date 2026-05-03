import express from 'express';
import crypto from 'crypto';
import db from './db.js';
import { KursflowClient } from './kursflow-client.js';

const router = express.Router();

const ENCRYPTION_KEY = crypto.createHash('sha256').update(process.env.SHOPIFY_APP_SECRET).digest();

function encryptApiKey(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  let encrypted = cipher.update(plain, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

function decryptApiKey(cipherText) {
  const parts = cipherText.split(':');
  if (parts.length !== 3) throw new Error('Invalid encrypted data format');
  const iv = Buffer.from(parts[0], 'hex');
  const authTag = Buffer.from(parts[1], 'hex');
  const encrypted = parts[2];
  const decipher = crypto.createDecipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

function maskApiKey(plain) {
  if (!plain || plain.length < 4) return 'kf_live_***';
  return `kf_live_***${plain.slice(-4)}`;
}

// GET /api/settings
router.get('/', async (req, res) => {
  const shop = res.locals.shopify?.shop || req.session?.shop;
  if (!shop) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const record = await db.kursflowSettings.findOne({ where: { shop } });
    if (!record) {
      return res.json({
        tenantSlug: null,
        apiKey: null,
        layout: null,
        lastConnectionStatus: null,
        lastConnectionAt: null,
      });
    }

    let apiKeyPlain = null;
    if (record.apiKey) {
      try {
        apiKeyPlain = decryptApiKey(record.apiKey);
      } catch (err) {
        // decryption failed, treat as no key
      }
    }

    return res.json({
      tenantSlug: record.tenantSlug,
      apiKey: apiKeyPlain ? maskApiKey(apiKeyPlain) : null,
      layout: record.layout,
      lastConnectionStatus: record.lastConnectionStatus,
      lastConnectionAt: record.lastConnectionAt,
    });
  } catch (err) {
    console.error('GET settings error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/settings
router.post('/', async (req, res) => {
  const shop = res.locals.shopify?.shop || req.session?.shop;
  if (!shop) return res.status(401).json({ error: 'Unauthorized' });

  const { tenantSlug, apiKey, layout } = req.body;
  if (!tenantSlug || !apiKey) {
    return res.status(400).json({ error: 'tenantSlug and apiKey are required' });
  }

  try {
    const encryptedKey = encryptApiKey(apiKey);
    await db.kursflowSettings.upsert({
      shop,
      tenantSlug,
      apiKey: encryptedKey,
      layout: layout || null,
    });

    // Trigger health check
    const client = new KursflowClient({ tenantSlug, apiKey });
    let connectionStatus = 'unknown';
    let connectionAt = null;
    try {
      const health = await client.getHealth();
      connectionStatus = health?.status || 'healthy';
      connectionAt = new Date();
    } catch (err) {
      connectionStatus = 'error';
      connectionAt = new Date();
      console.error('Health check failed:', err.message);
    }

    await db.kursflowSettings.update(
      { lastConnectionStatus: connectionStatus, lastConnectionAt: connectionAt },
      { where: { shop } }
    );

    const updatedRecord = await db.kursflowSettings.findOne({ where: { shop } });
    if (!updatedRecord) {
      return res.status(500).json({ error: 'Settings lost after update' });
    }

    let apiKeyPlain = null;
    if (updatedRecord.apiKey) {
      try {
        apiKeyPlain = decryptApiKey(updatedRecord.apiKey);
      } catch (err) {}
    }

    return res.json({
      tenantSlug: updatedRecord.tenantSlug,
      apiKey: apiKeyPlain ? maskApiKey(apiKeyPlain) : null,
      layout: updatedRecord.layout,
      lastConnectionStatus: updatedRecord.lastConnectionStatus,
      lastConnectionAt: updatedRecord.lastConnectionAt,
    });
  } catch (err) {
    console.error('POST settings error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/settings/test-connection
router.post('/test-connection', async (req, res) => {
  const shop = res.locals.shopify?.shop || req.session?.shop;
  if (!shop) return res.status(401).json({ error: 'Unauthorized' });

  const { tenantSlug, apiKey } = req.body;
  if (!tenantSlug || !apiKey) {
    return res.status(400).json({ error: 'tenantSlug and apiKey are required' });
  }

  try {
    const client = new KursflowClient({ tenantSlug, apiKey });
    const health = await client.getHealth();
    return res.json({
      success: true,
      status: health?.status || 'healthy',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(400).json({
      success: false,
      error: err.message,
    });
  }
});

export default router;
