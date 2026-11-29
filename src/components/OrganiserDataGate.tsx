import React from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { OrganiserDatasetState } from '../types/nexora';
import { CsvImporterPanel } from './CsvImporterPanel';

interface OrganiserDataGateProps {
  moduleTitle: string;
  moduleDescription: string;
  dataset: OrganiserDatasetState | null;
  onDatasetUpdate: (next: OrganiserDatasetState) => void;
  onDatasetClear: () => void;
}

export const OrganiserDataGate: React.FC<OrganiserDataGateProps> = ({
  moduleTitle,
  moduleDescription,
  dataset,
  onDatasetUpdate,
  onDatasetClear,
}) => {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-slate-100 rounded-md text-slate-700 shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{moduleTitle}</h2>
            <p className="text-sm text-slate-600 mt-1 max-w-3xl">{moduleDescription}</p>
            <p className="text-sm text-slate-700 mt-3 font-medium">
              No health-system dataset is currently available. Use Import CSV to select one or more tables for this module. NEXORA does not substitute invented figures for missing data.
            </p>
          </div>
        </div>
      </div>

      <CsvImporterPanel
        dataset={dataset}
        onDatasetUpdate={onDatasetUpdate}
        onDatasetClear={onDatasetClear}
        openImportMenuRequest={0}
      />
    </div>
  );
};
