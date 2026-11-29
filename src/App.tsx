import { useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { OverviewDashboard } from './components/modules/OverviewDashboard';
import { GlobalHealthIntelligence } from './components/modules/GlobalHealthIntelligence';
import { CapacityStrainMonitor } from './components/modules/CapacityStrainMonitor';
import { PandemicRecoveryTracker } from './components/modules/PandemicRecoveryTracker';
import { ResourceEfficiencyAnalyzer } from './components/modules/ResourceEfficiencyAnalyzer';
import { MedicineInventory } from './components/modules/MedicineInventory';
import { ProcurementIntelligence } from './components/modules/ProcurementIntelligence';
import { ClinicalWasteIntelligence } from './components/modules/ClinicalWasteIntelligence';
import { WaterEnergyMonitor } from './components/modules/WaterEnergyMonitor';
import { ResourceCoordination } from './components/modules/ResourceCoordination';
import { ReportsModule } from './components/modules/ReportsModule';
import { ResearchModelLab } from './components/modules/ResearchModelLab';
import { SettingsModule } from './components/modules/SettingsModule';
import { createDemonstrationOperationalData } from './data/demonstrationData';
import {
  CsvTableKey,
  ModuleId,
  OperationalDataState,
  OrganiserDatasetState,
} from './types/nexora';
import { loadBundledHealthDataset } from './utils/csvEngine';
import {
  clearOrganiserDataset,
  loadOperationalData,
  loadOrganiserDataset,
  saveOperationalData,
  saveOrganiserDataset,
} from './utils/storage';

const BUNDLED_DATA_TABLES: CsvTableKey[] = [
  'country',
  'date',
  'fact_health_performance',
  'health_system',
  'workforce',
];

function matchesBundledData(
  saved: OrganiserDatasetState,
  bundled: OrganiserDatasetState
): boolean {
  return BUNDLED_DATA_TABLES.every(
    (key) =>
      JSON.stringify(saved.rawTables[key] ?? []) ===
      JSON.stringify(bundled.rawTables[key] ?? [])
  );
}

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>('overview');
  const [openImportMenuRequest, setOpenImportMenuRequest] = useState(0);
  const [isHydrating, setIsHydrating] = useState(true);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [organiserDataset, setOrganiserDataset] =
    useState<OrganiserDatasetState | null>(null);
  const [baseDataset, setBaseDataset] = useState<OrganiserDatasetState | null>(null);
  const [operational, setOperational] = useState<OperationalDataState>(() =>
    createDemonstrationOperationalData()
  );

  useEffect(() => {
    let mounted = true;
    async function hydrate() {
      try {
        const [savedOrg, savedOps] = await Promise.all([
          loadOrganiserDataset(),
          loadOperationalData(),
        ]);
        let bundled: OrganiserDatasetState | null = null;
        try {
          bundled = await loadBundledHealthDataset();
        } catch (error) {
          setStartupError(
            error instanceof Error
              ? `Built-in synthetic data could not be loaded: ${error.message}`
              : 'Built-in synthetic data could not be loaded.'
          );
        }
        if (!mounted) return;

        setBaseDataset(bundled);
        const savedIsBundled = Boolean(
          savedOrg && bundled && matchesBundledData(savedOrg, bundled)
        );
        if (savedIsBundled) await clearOrganiserDataset();
        if (!mounted) return;

        setOrganiserDataset(savedIsBundled ? bundled : savedOrg ?? bundled);
        if (savedOps) setOperational(savedOps);
      } catch (error) {
        if (mounted) {
          setStartupError(
            error instanceof Error
              ? `Application data could not be loaded: ${error.message}`
              : 'Application data could not be loaded.'
          );
        }
      } finally {
        if (mounted) setIsHydrating(false);
      }
    }
    hydrate();
    return () => {
      mounted = false;
    };
  }, []);

  const handleOrganiserUpdate = (next: OrganiserDatasetState) => {
    setOrganiserDataset(next);
    void saveOrganiserDataset(next);
  };

  const handleOrganiserClear = () => {
    setOrganiserDataset(baseDataset);
    void clearOrganiserDataset();
  };

  const handleOpenImporter = () => {
    setActiveModule('settings');
    setOpenImportMenuRequest((request) => request + 1);
  };

  const handleOperationalUpdate = (next: OperationalDataState) => {
    setOperational(next);
    void saveOperationalData(next);
  };

  const handleResetDemonstrationData = () => {
    const freshDemo = createDemonstrationOperationalData();
    const merged: OperationalDataState = {
      medicines: [
        ...operational.medicines.filter((m) => m.dataSource === 'user'),
        ...freshDemo.medicines,
      ],
      transactions: [
        ...operational.transactions.filter((t) => t.dataSource === 'user'),
        ...freshDemo.transactions,
      ],
      procurements: [
        ...operational.procurements.filter((p) => p.dataSource === 'user'),
        ...freshDemo.procurements,
      ],
      wasteLogs: [
        ...operational.wasteLogs.filter((w) => w.dataSource === 'user'),
        ...freshDemo.wasteLogs,
      ],
      utilityLogs: [
        ...operational.utilityLogs.filter((u) => u.dataSource === 'user'),
        ...freshDemo.utilityLogs,
      ],
      coordinationListings: [
        ...operational.coordinationListings.filter((c) => c.dataSource === 'user'),
        ...freshDemo.coordinationListings,
      ],
      transferRequests: [
        ...operational.transferRequests.filter((t) => t.dataSource === 'user'),
        ...freshDemo.transferRequests,
      ],
    };
    handleOperationalUpdate(merged);
  };

  const handleClearDemonstrationData = () => {
    handleOperationalUpdate({
      medicines: operational.medicines.filter((m) => m.dataSource === 'user'),
      transactions: operational.transactions.filter((t) => t.dataSource === 'user'),
      procurements: operational.procurements.filter((p) => p.dataSource === 'user'),
      wasteLogs: operational.wasteLogs.filter((w) => w.dataSource === 'user'),
      utilityLogs: operational.utilityLogs.filter((u) => u.dataSource === 'user'),
      coordinationListings: operational.coordinationListings.filter(
        (c) => c.dataSource === 'user'
      ),
      transferRequests: operational.transferRequests.filter(
        (t) => t.dataSource === 'user'
      ),
    });
  };

  const handleClearUserData = () => {
    handleOperationalUpdate({
      medicines: operational.medicines.filter((m) => m.dataSource === 'demonstration'),
      transactions: operational.transactions.filter(
        (t) => t.dataSource === 'demonstration'
      ),
      procurements: operational.procurements.filter(
        (p) => p.dataSource === 'demonstration'
      ),
      wasteLogs: operational.wasteLogs.filter((w) => w.dataSource === 'demonstration'),
      utilityLogs: operational.utilityLogs.filter((u) => u.dataSource === 'demonstration'),
      coordinationListings: operational.coordinationListings.filter(
        (c) => c.dataSource === 'demonstration'
      ),
      transferRequests: operational.transferRequests.filter(
        (t) => t.dataSource === 'demonstration'
      ),
    });
  };

  const renderModule = () => {
    if (isHydrating) {
      return (
        <div className="space-y-4 animate-pulse">
          <div className="h-24 bg-white border border-slate-200 rounded-lg" />
          <div className="grid grid-cols-4 gap-4">
            <div className="h-24 bg-white border border-slate-200 rounded-lg" />
            <div className="h-24 bg-white border border-slate-200 rounded-lg" />
            <div className="h-24 bg-white border border-slate-200 rounded-lg" />
            <div className="h-24 bg-white border border-slate-200 rounded-lg" />
          </div>
          <div className="h-72 bg-white border border-slate-200 rounded-lg" />
        </div>
      );
    }

    switch (activeModule) {
      case 'overview':
        return (
          <OverviewDashboard
            organiserDataset={organiserDataset}
            operational={operational}
            onNavigate={setActiveModule}
          />
        );
      case 'global-health':
        return (
          <GlobalHealthIntelligence
            dataset={organiserDataset}
            onDatasetUpdate={handleOrganiserUpdate}
            onDatasetClear={handleOrganiserClear}
          />
        );
      case 'capacity-strain':
        return (
          <CapacityStrainMonitor
            dataset={organiserDataset}
            onDatasetUpdate={handleOrganiserUpdate}
            onDatasetClear={handleOrganiserClear}
          />
        );
      case 'pandemic-recovery':
        return (
          <PandemicRecoveryTracker
            dataset={organiserDataset}
            onDatasetUpdate={handleOrganiserUpdate}
            onDatasetClear={handleOrganiserClear}
          />
        );
      case 'resource-efficiency':
        return (
          <ResourceEfficiencyAnalyzer
            dataset={organiserDataset}
            onDatasetUpdate={handleOrganiserUpdate}
            onDatasetClear={handleOrganiserClear}
          />
        );
      case 'medicine-inventory':
        return (
          <MedicineInventory
            operational={operational}
            onUpdateOperational={handleOperationalUpdate}
          />
        );
      case 'procurement':
        return (
          <ProcurementIntelligence
            operational={operational}
            onUpdateOperational={handleOperationalUpdate}
          />
        );
      case 'clinical-waste':
        return (
          <ClinicalWasteIntelligence
            operational={operational}
            onUpdateOperational={handleOperationalUpdate}
          />
        );
      case 'water-energy':
        return (
          <WaterEnergyMonitor
            operational={operational}
            onUpdateOperational={handleOperationalUpdate}
          />
        );
      case 'resource-coordination':
        return (
          <ResourceCoordination
            operational={operational}
            onUpdateOperational={handleOperationalUpdate}
          />
        );
      case 'reports':
        return (
          <ReportsModule
            organiserDataset={organiserDataset}
            operational={operational}
          />
        );
      case 'research-model-lab':
        return <ResearchModelLab />;
      case 'settings':
        return (
          <SettingsModule
            organiserDataset={organiserDataset}
            onDatasetUpdate={handleOrganiserUpdate}
            onDatasetClear={handleOrganiserClear}
            openImportMenuRequest={openImportMenuRequest}
            operational={operational}
            onResetDemonstrationData={handleResetDemonstrationData}
            onClearDemonstrationData={handleClearDemonstrationData}
            onClearUserData={handleClearUserData}
          />
        );
      default:
        return null;
    }
  };

  return (
    <Layout
      activeModule={activeModule}
      onSelectModule={setActiveModule}
      onImportClick={handleOpenImporter}
      organiserDataset={organiserDataset}
    >
      {startupError && (
        <div
          role="alert"
          className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
        >
          {startupError}
        </div>
      )}
      {renderModule()}
    </Layout>
  );
}
