import { useState, useEffect, useCallback } from 'react';
import { Page, Card, Layout, FormLayout, TextField, Select, Button, Banner, Form } from '@shopify/polaris';
import { useAuthenticatedFetch } from '@shopify/app-bridge-react';

function SettingsPage() {
  const fetch = useAuthenticatedFetch();
  const [tenantSlug, setTenantSlug] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [layout, setLayout] = useState('liste');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastConnectionStatus, setLastConnectionStatus] = useState(null);
  const [lastConnectionMessage, setLastConnectionMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const getSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/settings');
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Unbekannter Fehler' }));
        throw new Error(errorData.message || `HTTP ${response.status}`);
      }
      const data = await response.json();
      setTenantSlug(data.tenantSlug || '');
      setApiKey(data.apiKey || '');
      setLayout(data.layout || 'liste');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [fetch]);

  useEffect(() => {
    getSettings();
  }, [getSettings]);

  if (loading) {
    return (
      <Page title="kursflow Verbindung" subtitle="Lade Einstellungen...">
        <Banner status="info">
          <p>Einstellungen werden geladen...</p>
        </Banner>
      </Page>
    );
  }

  const handleTestConnection = async () => {
    setError(null);
    setLastConnectionStatus(null);
    setLastConnectionMessage('');
    try {
      const response = await fetch('/api/settings/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantSlug, apiKey }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Verbindungstest fehlgeschlagen' }));
        throw new Error(errorData.message || `HTTP ${response.status}`);
      }
      setLastConnectionStatus('success');
      setLastConnectionMessage('Verbindung erfolgreich hergestellt.');
    } catch (err) {
      setLastConnectionStatus('error');
      setLastConnectionMessage(err.message);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    setSaveSuccess(false);
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantSlug, apiKey, layout }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Speichern fehlgeschlagen' }));
        throw new Error(errorData.message || `HTTP ${response.status}`);
      }
      const data = await response.json();
      setSaveSuccess(true);
      if (data.lastConnectionStatus) setLastConnectionStatus(data.lastConnectionStatus);
      if (data.lastConnectionMessage) setLastConnectionMessage(data.lastConnectionMessage);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Page title="kursflow Verbindung" subtitle="Verbinde deinen Shopify-Shop mit kursflow">
      <Layout>
        {error && (
          <Layout.Section>
            <Banner status="critical" onDismiss={() => setError(null)}>
              <p>{error}</p>
            </Banner>
          </Layout.Section>
        )}
        {saveSuccess && (
          <Layout.Section>
            <Banner status="success" onDismiss={() => setSaveSuccess(false)}>
              <p>Einstellungen gespeichert.</p>
            </Banner>
          </Layout.Section>
        )}
        {lastConnectionStatus && (
          <Layout.Section>
            <Banner status={lastConnectionStatus === 'success' ? 'success' : 'critical'}>
              <p>{lastConnectionMessage}</p>
            </Banner>
          </Layout.Section>
        )}

        <Layout.Section>
          <Card title="Verbindung" sectioned>
            <Form onSubmit={handleSubmit}>
              <FormLayout>
                <TextField
                  label="Tenant-Slug"
                  value={tenantSlug}
                  onChange={setTenantSlug}
                  placeholder="meine-fahrschule"
                  helpText="Dein kursflow-Subdomain — z.B. meine-fahrschule für meine-fahrschule.kursflow.de"
                  autoComplete="off"
                />
                <TextField
                  label="API-Key"
                  value={apiKey}
                  onChange={setApiKey}
                  type="password"
                  placeholder="kf_live_..."
                  helpText="Format: kf_live_*"
                  autoComplete="off"
                />
                <Button onClick={handleTestConnection}>Verbindung testen</Button>
                <Button submit primary loading={isSubmitting}>Speichern</Button>
              </FormLayout>
            </Form>
          </Card>
        </Layout.Section>

        <Layout.Section>
          <Card title="Kurs-Anzeige" sectioned>
            <Select
              label="Layout"
              options={[
                { label: 'Liste', value: 'liste' },
                { label: 'Grid', value: 'grid' },
                { label: 'Kompakt', value: 'kompakt' },
              ]}
              value={layout}
              onChange={setLayout}
            />
          </Card>
        </Layout.Section>

        <Layout.Section>
          <Card title="Order-Mapping" sectioned>
            <p>
              Setze in deinen Shopify-Produkten als SKU <code>kursflow:&lt;event-id&gt;</code> damit
              Bestellungen automatisch in Buchungen umgewandelt werden.
            </p>
            <pre style={{ background: '#f6f6f7', padding: '8px', borderRadius: '4px', marginTop: '8px' }}>
              kursflow:evt_abc123
            </pre>
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}

export default SettingsPage;
