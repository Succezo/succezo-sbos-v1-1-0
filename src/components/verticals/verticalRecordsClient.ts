import { useCallback, useEffect, useState } from 'react';
import { VerticalDomainId, VerticalOperationalRecord, WorkspaceDataMode } from '../../types';
import { authorizedFetch } from '../../utils/apiClient';

export function useVerticalDomainRecords(params: {
  tenantId: string;
  domain: VerticalDomainId;
  dataMode?: WorkspaceDataMode;
  starterSamples: Array<Omit<VerticalOperationalRecord, 'tenantId' | 'createdAt' | 'updatedAt'>>;
}) {
  const { tenantId, domain, dataMode = 'demo_sandbox', starterSamples } = params;
  const [records, setRecords] = useState<VerticalOperationalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authorizedFetch(`/api/verticals/records?domain=${encodeURIComponent(domain)}`, {
        headers: { 'x-tenant-id': tenantId },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const serverList = Array.isArray(data?.records) ? (data.records as VerticalOperationalRecord[]) : [];
      if (serverList.length > 0 || dataMode === 'clean_production') {
        setRecords(serverList);
      } else {
        const nowIso = new Date().toISOString();
        setRecords(
          starterSamples.map((s) => ({
            ...s,
            tenantId,
            createdAt: nowIso,
            updatedAt: nowIso,
          }))
        );
      }
    } catch {
      if (dataMode === 'clean_production') {
        setRecords([]);
      } else {
        const nowIso = new Date().toISOString();
        setRecords(
          starterSamples.map((s) => ({
            ...s,
            tenantId,
            createdAt: nowIso,
            updatedAt: nowIso,
          }))
        );
      }
    } finally {
      setLoading(false);
    }
  }, [dataMode, domain, starterSamples, tenantId]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const createRecord = useCallback(
    async (payload: {
      subType: string;
      referenceCode?: string;
      title: string;
      partyName: string;
      status: string;
      amountINR: number;
      taxRatePercent?: number;
      metadata?: Record<string, string | number | boolean>;
      postInvoice?: boolean;
    }): Promise<{ record: VerticalOperationalRecord; postedInvoice?: unknown } | null> => {
      setSaving(true);
      setError(null);
      const nowIso = new Date().toISOString();
      const optimistic: VerticalOperationalRecord = {
        id: `vrt-${Date.now().toString(36)}`,
        tenantId,
        domain,
        subType: payload.subType,
        referenceCode:
          payload.referenceCode || `${domain.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-5)}`,
        title: payload.title,
        partyName: payload.partyName,
        status: payload.status,
        amountINR: Number(payload.amountINR || 0),
        taxRatePercent: payload.taxRatePercent ?? 18,
        metadata: payload.metadata || {},
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      try {
        const res = await authorizedFetch('/api/verticals/records', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenantId,
          },
          body: JSON.stringify({
            ...payload,
            id: optimistic.id,
            domain,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const saved = (data?.record as VerticalOperationalRecord) || optimistic;
          setRecords((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
          return { record: saved, postedInvoice: data?.postedInvoice };
        }
        setRecords((prev) => [optimistic, ...prev]);
        return { record: optimistic };
      } catch (err: any) {
        setError(err?.message || 'Saved locally offline');
        setRecords((prev) => [optimistic, ...prev]);
        return { record: optimistic };
      } finally {
        setSaving(false);
      }
    },
    [domain, tenantId]
  );

  const updateRecord = useCallback(
    async (id: string, patch: Partial<Pick<VerticalOperationalRecord, 'status' | 'title' | 'partyName' | 'amountINR' | 'metadata'>>) => {
      setRecords((prev) =>
        prev.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: new Date().toISOString() } : r))
      );
      try {
        await authorizedFetch(`/api/verticals/records/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenantId,
          },
          body: JSON.stringify(patch),
        });
      } catch {
        // Retain updated local state gracefully
      }
    },
    [tenantId]
  );

  const removeRecord = useCallback(
    async (id: string) => {
      setRecords((prev) => prev.filter((r) => r.id !== id));
      try {
        await authorizedFetch(`/api/verticals/records/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { 'x-tenant-id': tenantId },
        });
      } catch {
        // Ignored on synthetic local rows
      }
    },
    [tenantId]
  );

  return {
    records,
    loading,
    saving,
    error,
    reload: loadRecords,
    createRecord,
    updateRecord,
    removeRecord,
  };
}
