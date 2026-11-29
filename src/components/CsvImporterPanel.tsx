import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CsvTableKey,
  OrganiserDatasetState,
  RawCsvTables,
  UploadedCsvMeta,
} from '../types/nexora';
import {
  EXPECTED_CSV_FILES,
  autoMapColumns,
  buildJoinedHealthDataset,
  detectTableKeyFromFilename,
  detectTableKeyFromHeaders,
  parseCsvFile,
} from '../utils/csvEngine';
import { buildSyntheticPracticeOrganiserDataset } from '../data/demonstrationData';
import { DataSourceTag } from './SourceLabel';

interface CsvImporterPanelProps {
  dataset: OrganiserDatasetState | null;
  onDatasetUpdate: (next: OrganiserDatasetState) => void;
  onDatasetClear: () => void;
  openImportMenuRequest: number;
}

export const CsvImporterPanel: React.FC<CsvImporterPanelProps> = ({
  dataset,
  onDatasetUpdate,
  onDatasetClear,
  openImportMenuRequest,
}) => {
  const multiInputRef = useRef<HTMLInputElement | null>(null);
  const singleInputRefs = useRef<Partial<Record<CsvTableKey, HTMLInputElement | null>>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [inspectKey, setInspectKey] = useState<CsvTableKey | null>(null);
  const [isImportMenuOpen, setIsImportMenuOpen] = useState(false);

  useEffect(() => {
    if (openImportMenuRequest > 0) setIsImportMenuOpen(true);
  }, [openImportMenuRequest]);

  const handleFiles = async (fileList: FileList | null, forcedKey?: CsvTableKey) => {
    if (!fileList || fileList.length === 0) return;
    setIsLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const keepExisting =
        dataset?.origin === 'organiser' ||
        dataset?.origin === 'bundled_synthetic' ||
        dataset?.origin === 'mixed';
      const nextRaw: Partial<RawCsvTables> =
        keepExisting ? { ...(dataset?.rawTables ?? {}) } : {};
      const nextFiles: Partial<Record<CsvTableKey, UploadedCsvMeta>> =
        keepExisting ? { ...(dataset?.files ?? {}) } : {};

      const processedNames: string[] = [];

      for (const file of Array.from(fileList)) {
        if (!file.name.toLowerCase().endsWith('.csv')) {
          throw new Error(`Unsupported file "${file.name}". Please upload .csv files only.`);
        }
        const { headers, rows } = await parseCsvFile(file);
        if (rows.length === 0) {
          throw new Error(`"${file.name}" appears empty (0 data rows).`);
        }

        const key =
          forcedKey ??
          detectTableKeyFromFilename(file.name) ??
          detectTableKeyFromHeaders(headers);

        if (!key) {
          throw new Error(
            `Could not identify table type for "${file.name}". Name it country.csv, date.csv, fact_health_performance.csv, health_system.csv, or workforce.csv, or choose its table type from Import CSV.`
          );
        }

        nextRaw[key] = rows;
        nextFiles[key] = {
          key,
          fileName: file.name,
          rowCount: rows.length,
          headers,
          mappedColumns: autoMapColumns(headers),
          uploadedAt: new Date().toISOString(),
          source: 'uploaded',
        };
        processedNames.push(`${file.name} (${rows.length} rows)`);
      }

      const hasBundledTables = Object.values(nextFiles).some(
        (meta) => meta?.source === 'bundled'
      );
      const joined = buildJoinedHealthDataset(
        nextRaw,
        nextFiles,
        hasBundledTables ? 'mixed' : 'organiser'
      );
      onDatasetUpdate(joined);
      setStatusMsg(
        `Imported ${processedNames.join(', ')}. Joined ${joined.records.length} analytical records.${
          hasBundledTables ? ' Remaining built-in tables are labeled as synthetic.' : ''
        }`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse CSV file.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMappingChange = (tableKey: CsvTableKey, canonicalCol: string, rawHeader: string) => {
    if (!dataset) return;
    const currentMeta = dataset.files[tableKey];
    if (!currentMeta) return;

    const updatedFiles: Partial<Record<CsvTableKey, UploadedCsvMeta>> = {
      ...dataset.files,
      [tableKey]: {
        ...currentMeta,
        mappedColumns: {
          ...currentMeta.mappedColumns,
          [canonicalCol]: rawHeader,
        },
      },
    };

    const rebuilt = buildJoinedHealthDataset(dataset.rawTables, updatedFiles, dataset.origin);
    onDatasetUpdate(rebuilt);
  };

  const handleLoadPracticeBundle = () => {
    setErrorMsg(null);
    const practice = buildSyntheticPracticeOrganiserDataset();
    onDatasetUpdate(practice);
    setStatusMsg(
      'Loaded synthetic practice CSV bundle (6 countries, 2018 Q1–2024 Q4). Labeled explicitly as Synthetic Practice Data.'
    );
  };

  const inspectedSpec = inspectKey
    ? EXPECTED_CSV_FILES.find((f) => f.key === inspectKey)
    : null;
  const inspectedMeta = inspectKey && dataset ? dataset.files[inspectKey] : null;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-3">
              <h3 className="text-base font-semibold text-slate-900">
                Country Health Dataset
              </h3>
              {dataset && <DataSourceTag source={dataset.origin} />}
            </div>
            <p className="text-sm text-slate-600 mt-1">
              A bundled synthetic dataset powers the health-system modules by default. Import one table or select multiple CSVs; any unreplaced built-in tables remain labeled as synthetic. These figures are synthetic, not real-world evidence.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={multiInputRef}
              type="file"
              accept=".csv,text/csv"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsImportMenuOpen((open) => !open)}
                disabled={isLoading}
                aria-haspopup="menu"
                aria-expanded={isImportMenuOpen}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                <span>{isLoading ? 'Processing CSVs...' : 'Import CSV'}</span>
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </button>
              {isImportMenuOpen && (
                <div
                  role="menu"
                  aria-label="Choose a CSV table to import"
                  className="absolute z-40 right-0 top-full mt-2 w-72 max-h-80 overflow-y-auto rounded-md border border-slate-200 bg-white p-1 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsImportMenuOpen(false);
                      multiInputRef.current?.click();
                    }}
                    className="w-full rounded px-3 py-2 text-left text-sm font-medium text-slate-800 hover:bg-slate-100"
                  >
                    Select multiple CSV files
                  </button>
                  <div className="my-1 border-t border-slate-200" />
                  {EXPECTED_CSV_FILES.map((spec) => (
                    <button
                      key={spec.key}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsImportMenuOpen(false);
                        singleInputRefs.current[spec.key]?.click();
                      }}
                      className="w-full rounded px-3 py-2 text-left hover:bg-slate-100"
                    >
                      <span className="block font-mono text-xs font-semibold text-slate-900">
                        {spec.filename}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-600">
                        {spec.description}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleLoadPracticeBundle}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Load Practice Test CSVs</span>
            </button>
            {dataset && dataset.origin !== 'bundled_synthetic' && (
              <button
                type="button"
                onClick={() => {
                  setInspectKey(null);
                  setStatusMsg('Restored the built-in synthetic health dataset.');
                  onDatasetClear();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 border border-red-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                <span>Restore Built-in Data</span>
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-md text-sm text-red-800">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div className="mt-4 flex items-start gap-2.5 p-3.5 bg-teal-50 border border-teal-200 rounded-md text-sm text-teal-900">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {dataset && dataset.warnings.length > 0 && (
          <div className="mt-4 flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200 rounded-md text-sm text-amber-900">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="space-y-1">
              {dataset.warnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
          {EXPECTED_CSV_FILES.map((spec) => {
            const meta = dataset?.files?.[spec.key];
            return (
              <div
                key={spec.key}
                className="border border-slate-200 rounded-md p-3.5 flex flex-col justify-between bg-slate-50/50"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                      {spec.filename}
                    </span>
                    {meta ? (
                      <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">
                        Loaded
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 whitespace-nowrap">Pending</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    {spec.description}
                  </p>
                  {meta && (
                    <p className="text-xs font-mono text-slate-700 mt-2 tabular-nums">
                      {meta.rowCount.toLocaleString()} rows · {meta.headers.length} cols
                    </p>
                  )}
                </div>

                <input
                  ref={(element) => {
                    singleInputRefs.current[spec.key] = element;
                  }}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    handleFiles(e.target.files, spec.key);
                    e.target.value = '';
                  }}
                />
                <div className="mt-3 pt-2.5 border-t border-slate-200 flex items-center justify-end gap-2">
                  {meta && (
                    <button
                      type="button"
                      onClick={() =>
                        setInspectKey(inspectKey === spec.key ? null : spec.key)
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>Map columns</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {inspectKey && inspectedSpec && inspectedMeta && (
          <div className="mt-5 p-4 border border-slate-200 rounded-md bg-slate-50">
            <div className="flex items-center justify-between gap-4 mb-3">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  Column Mapping Inspector: {inspectedMeta.fileName}
                </h4>
                <p className="text-xs text-slate-600">
                  Verify or adjust how uploaded CSV headers map to NEXORA analytical fields.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectKey(null)}
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {inspectedSpec.expectedColumns.map((canonical) => (
                <div key={canonical} className="flex flex-col gap-1">
                  <label className="text-xs font-mono text-slate-700">{canonical}</label>
                  <select
                    value={inspectedMeta.mappedColumns[canonical] ?? ''}
                    onChange={(e) =>
                      handleMappingChange(inspectKey, canonical, e.target.value)
                    }
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="">-- Not mapped --</option>
                    {inspectedMeta.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
