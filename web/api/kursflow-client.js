import axios from 'axios';

export class KursflowApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = 'KursflowApiError';
    this.status = status;
    this.code = code;
  }
}

export class KursflowClient {
  constructor({ tenantSlug, apiKey }) {
    this.baseURL = `https://${tenantSlug}.kursflow.de/api/v1`;
    this.instance = axios.create({
      baseURL: this.baseURL,
      timeout: 10000,
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });

    // Request logging
    this.instance.interceptors.request.use((config) => {
      console.log(`[kursflow-client] ${config.method.toUpperCase()} ${config.baseURL}${config.url}`);
      return config;
    });

    // 1 Retry on transport-level (network) errors
    this.instance.interceptors.response.use(null, (error) => {
      const config = error.config;
      if (!error.response && config && (config._retryCount || 0) < 1) {
        config._retryCount = (config._retryCount || 0) + 1;
        console.log('[kursflow-client] Retrying request due to network error...');
        return new Promise((resolve) => setTimeout(() => resolve(this.instance.request(config)), 1000));
      }
      console.log(`[kursflow-client] Error: ${error.message}`);
      return Promise.reject(error);
    });
  }

  async getHealth() {
    const start = Date.now();
    try {
      const response = await this.instance.get('/health');
      const latencyMs = Date.now() - start;
      const ok = response.status === 200;
      return { ok, latencyMs };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async getEvents({ limit = 50, since } = {}) {
    try {
      const params = { limit };
      if (since) params.since = since;
      const response = await this.instance.get('/events', { params });
      return response.data;
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async createBooking({ eventId, customerEmail, customerName, externalOrderId, externalOrderSource }) {
    try {
      const body = { eventId, customerEmail, customerName, externalOrderId, externalOrderSource };
      const response = await this.instance.post('/integrations/shopify/order', body);
      return response.data;
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async cancelBooking({ bookingId, reason, externalRefundId }) {
    try {
      const body = { reason, externalRefundId, externalSource: 'shopify' };
      const response = await this.instance.post(`/bookings/${bookingId}/cancel`, body);
      return response.data;
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async upsertCustomer({ externalCustomerId, externalCustomerSource, email, firstName, lastName, phone, acceptsMarketing, address }) {
    try {
      const body = {
        externalCustomerId,
        externalCustomerSource,
        email,
        firstName,
        lastName,
        phone,
        acceptsMarketing,
        address,
      };
      const response = await this.instance.post('/integrations/shopify/customer', body);
      return response.data;
    } catch (error) {
      throw this._handleError(error);
    }
  }

  _handleError(error) {
    if (error.response) {
      return new KursflowApiError(
        error.response.data?.message || error.message,
        error.response.status,
        error.response.data?.code || 'HTTP_ERROR',
      );
    } else if (error.request) {
      return new KursflowApiError(error.message, 0, error.code || 'NETWORK_ERROR');
    } else {
      return new KursflowApiError(error.message, 0, 'REQUEST_SETUP_ERROR');
    }
  }
}
