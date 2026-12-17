import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { CustomerProfile360, SalesPipelineStage } from '../types';
import {
  autoDetectCsvColumnMapping,
  buildSampleBulkLeadCsvTemplate,
  BULK_LEAD_TARGET_FIELDS,
  CustomerImportFieldKey,
  evaluateBulkLeadCsvImport,
  parseBulkLeadCsvText,
} from '../utils/bulkLeadImport';
import { triggerBlobDownload } from '../utils/dataPortability';

interface BulkLeadImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCustomers: CustomerProfile360[];
  industryPackId?: string;
  accentColor: string;
  onImportValidatedCustomers: (customersToImport: CustomerProfile360[]) => void;
}

export const BulkLeadImportModal: React.FC<BulkLeadImportModalProps> = ({
  isOpen,
  onClose,
  existingCustomers,
  industryPackId,
  accentColor,
  onImportValidatedCustomers,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csvRawText, setCsvRawText] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [parsedRows, setParsedRows] = useState<Record<string, string>[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, CustomerImportFieldKey>>({});
  const [defaultTier, setDefaultTier] = useState<CustomerProfile360['tier']>('Prospect');
  const [defaultStage, setDefaultStage] = useState<SalesPipelineStage>('lead');
  const [previewFilter, setPreviewFilter] = useState<'all' | 'ready' | 'issues'>('all');
  const [parseError, setParseError] = useState<string | null>(null);
  const [showPasteBox, setShowPasteBox] = useState(false);

  const loadCsvContent = (text: string, sourceName: string) => {
    setParseError(null);
    const parsed = parseBulkLeadCsvText(text);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      setParseError('No header and data rows were detected. Verify comma-delimited CSV formatting.');
      setHeaders([]);
      setParsedRows([]);
      setColumnMapping({});
      return;
    }
    setFileName(sourceName);
    setCsvRawText(text);
    setHeaders(parsed.headers);
    setParsedRows(parsed.rows);
    setColumnMapping(autoDetectCsvColumnMapping(parsed.headers));
    setPreviewFilter('all');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      loadCsvContent(text, file.name);
    } catch {
      setParseError('Unable to read the selected CSV file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleDropFile = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      loadCsvContent(text, file.name);
    } catch {
      setParseError('Unable to read the dropped CSV file.');
    }
  };

  const evaluation = useMemo(
    () =>
      evaluateBulkLeadCsvImport({
        rows: parsedRows,
        mapping: columnMapping,
        existingCustomers,
        industryPackId,
        defaultTier,
        defaultStage,
      }),
    [parsedRows, columnMapping, existingCustomers, industryPackId, defaultTier, defaultStage]
  );

  const visiblePreviewRows = useMemo(() => {
    if (previewFilter === 'ready') {
      return evaluation.rows.filter((r) => r.status === 'ready');
    }
    if (previewFilter === 'issues') {
      return evaluation.rows.filter((r) => r.status !== 'ready');
    }
    return evaluation.rows;
  }, [evaluation.rows, previewFilter]);

  if (!isOpen) return null;

  const hasNameMapping = Object.values(columnMapping).includes('name');
  const hasContactMapping =
    Object.values(columnMapping).includes('email') ||
    Object.values(columnMapping).includes('phone');

  const handleDownloadSample = () => {
    const csv = buildSampleBulkLeadCsvTemplate();
    triggerBlobDownload('succezo-crm-bulk-leads-template.csv', csv, 'text/csv;charset=utf-8;');
  };

  const handleConfirmImport = () => {
    if (evaluation.readyCustomers.length === 0) return;
    onImportValidatedCustomers(evaluation.readyCustomers);
    onClose();
  };

  return (
    <div
      data-testid="bulk-lead-import-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
    >
      <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-semibold text-neutral-950 dark:text-white truncate">
                Bulk Lead Import · CSV to CustomerProfile360
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                Upload lead spreadsheets, verify schema mapping, and validate email/phone contact formatting prior to CRM sync.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Bulk Lead Import Modal"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Step 1: CSV Upload & Template */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDropFile}
            className="p-4 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50/80 dark:bg-neutral-900/40 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                {fileName ? `Loaded File: ${fileName} (${parsedRows.length} rows)` : '01. Select or Drop Lead CSV File'}
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Accepts standard UTF-8 `.csv` exports from Excel, Google Sheets, Trade Shows, or CRM tools.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                data-testid="bulk-lead-csv-input"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleDownloadSample}
                data-testid="download-bulk-lead-template-btn"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sample CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{showPasteBox ? 'Hide Paste' : 'Paste CSV'}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                data-testid="upload-bulk-lead-csv-btn"
                style={{ backgroundColor: accentColor }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Choose CSV File</span>
              </button>
            </div>
          </div>

          {showPasteBox && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Paste CSV Text (First row must contain column headers)
              </label>
              <textarea
                rows={4}
                value={csvRawText}
                onChange={(e) => setCsvRawText(e.target.value)}
                placeholder={'Full Name,Email,Phone,Company,Deal Value\n"Asha Menon","asha@menon.in","+91 98200 12345","Menon Works","180000"'}
                className="w-full p-3 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 font-mono text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => loadCsvContent(csvRawText, 'pasted-leads.csv')}
                  className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold cursor-pointer"
                >
                  Parse &amp; Validate CSV
                </button>
              </div>
            </div>
          )}

          {parseError && (
            <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {headers.length > 0 && (
            <>
              {/* Step 2: Column Schema Mapping */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                      02. Map CSV Columns to CustomerProfile360 Schema
                    </h4>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Auto-matched by header name. Adjust any column dropdown before importing.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-[11px] text-neutral-600 dark:text-neutral-400 flex items-center gap-1.5">
                      <span>Default Tier:</span>
                      <select
                        value={defaultTier}
                        onChange={(e) => setDefaultTier(e.target.value as CustomerProfile360['tier'])}
                        className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
                      >
                        <option value="Prospect">Prospect</option>
                        <option value="VIP">VIP</option>
                        <option value="Enterprise">Enterprise</option>
                        <option value="Patron">Patron</option>
                      </select>
                    </label>
                    <label className="text-[11px] text-neutral-600 dark:text-neutral-400 flex items-center gap-1.5">
                      <span>Default Stage:</span>
                      <select
                        value={defaultStage}
                        onChange={(e) => setDefaultStage(e.target.value as SalesPipelineStage)}
                        className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
                      >
                        <option value="lead">Lead</option>
                        <option value="discovery">Discovery</option>
                        <option value="proposal">Proposal</option>
                        <option value="negotiation">Negotiation</option>
                        <option value="won">Won</option>
                      </select>
                    </label>
                  </div>
                </div>

                {(!hasNameMapping || !hasContactMapping) && (
                  <div className="p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      Map at least <strong>Full Name (name)</strong> and either <strong>Email Address</strong> or <strong>Phone</strong> to validate rows.
                    </span>
                  </div>
                )}

                <div
                  data-testid="bulk-lead-mapping-grid"
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
                >
                  {headers.map((header) => (
                    <div
                      key={header}
                      className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 flex flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                        <span className="truncate font-semibold text-neutral-900 dark:text-neutral-200">
                          {header}
                        </span>
                        <span className="truncate max-w-[110px] text-neutral-400">
                          e.g. {parsedRows[0]?.[header] || '—'}
                        </span>
                      </div>
                      <select
                        aria-label={`Map CSV column ${header}`}
                        value={columnMapping[header] || 'ignore'}
                        onChange={(e) =>
                          setColumnMapping((prev) => ({
                            ...prev,
                            [header]: e.target.value as CustomerImportFieldKey,
                          }))
                        }
                        className="w-full px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none"
                      >
                        {BULK_LEAD_TARGET_FIELDS.map((field) => (
                          <option key={field.key} value={field.key}>
                            {field.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Step 3: Contact Validation Summary & Preview Table */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                    <span className="text-neutral-700 dark:text-neutral-300">
                      Total: <strong>{evaluation.totalRows}</strong>
                    </span>
                    <span className="text-neutral-300 dark:text-neutral-700">·</span>
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Ready: <strong>{evaluation.readyCount}</strong>
                    </span>
                    <span className="text-neutral-300 dark:text-neutral-700">·</span>
                    <span className="text-amber-700 dark:text-amber-400">
                      Duplicates Skipped: <strong>{evaluation.duplicateCount}</strong>
                    </span>
                    <span className="text-neutral-300 dark:text-neutral-700">·</span>
                    <span className="text-rose-700 dark:text-rose-400">
                      Invalid Contacts: <strong>{evaluation.invalidCount}</strong>
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 self-start">
                    <button
                      type="button"
                      onClick={() => setPreviewFilter('all')}
                      className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                        previewFilter === 'all'
                          ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                          : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      All ({evaluation.totalRows})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewFilter('ready')}
                      className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                        previewFilter === 'ready'
                          ? 'bg-white dark:bg-neutral-800 text-emerald-700 dark:text-emerald-400 shadow-sm'
                          : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      Valid ({evaluation.readyCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewFilter('issues')}
                      className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                        previewFilter === 'issues'
                          ? 'bg-white dark:bg-neutral-800 text-rose-700 dark:text-rose-400 shadow-sm'
                          : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      Issues ({evaluation.duplicateCount + evaluation.invalidCount})
                    </button>
                  </div>
                </div>

                <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-x-auto max-h-64">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-100 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-mono text-neutral-600 dark:text-neutral-400 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Row</th>
                        <th className="py-2 px-3">Validation</th>
                        <th className="py-2 px-3">Name</th>
                        <th className="py-2 px-3">Email</th>
                        <th className="py-2 px-3">Phone</th>
                        <th className="py-2 px-3">Company / Stage</th>
                        <th className="py-2 px-3 text-right">Deal Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {visiblePreviewRows.slice(0, 100).map((row) => (
                        <tr
                          key={row.rowIndex}
                          className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50"
                        >
                          <td className="py-2 px-3 font-mono tabular-nums text-neutral-500">
                            #{row.rowIndex}
                          </td>
                          <td className="py-2 px-3">
                            {row.status === 'ready' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Ready</span>
                              </span>
                            ) : row.status === 'duplicate' ? (
                              <span
                                className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium"
                                title={row.duplicateReason}
                              >
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>{row.duplicateReason}</span>
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-medium"
                                title={row.validation.errors.join(' ')}
                              >
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>{row.validation.errors[0] || 'Invalid contact row'}</span>
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-medium text-neutral-900 dark:text-neutral-100">
                            {row.validation.normalizedName || '—'}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-neutral-700 dark:text-neutral-300">
                            {row.validation.normalizedEmail || '—'}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-[11px] text-neutral-700 dark:text-neutral-300">
                            {row.validation.normalizedPhone || '—'}
                          </td>
                          <td className="py-2 px-3 text-neutral-600 dark:text-neutral-400">
                            {row.customer ? `${row.customer.company} · ${row.customer.stage}` : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                            {row.customer ? `₹${(row.customer.dealValue || 0).toLocaleString('en-IN')}` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Maps directly to CRM <span className="font-mono">CustomerProfile360</span> with sector fields &amp; audit trail.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-bulk-lead-import-btn"
              disabled={evaluation.readyCustomers.length === 0}
              onClick={handleConfirmImport}
              style={evaluation.readyCustomers.length > 0 ? { backgroundColor: accentColor } : undefined}
              className={`px-4 py-2 rounded-lg text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-opacity ${
                evaluation.readyCustomers.length > 0
                  ? 'cursor-pointer hover:opacity-95'
                  : 'bg-neutral-300 dark:bg-neutral-800 text-neutral-500 cursor-not-allowed'
              }`}
            >
              Import {evaluation.readyCustomers.length} Valid Lead{evaluation.readyCustomers.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
