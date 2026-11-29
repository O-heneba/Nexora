import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  MedicineRecord,
  OperationalDataState,
  StockTransaction,
} from '../../types/nexora';
import { DEMO_FACILITIES } from '../../data/demonstrationData';
import { DataSourceTag, SemanticStatusText, SemanticTone } from '../SourceLabel';
import { AiInsightPanel } from '../AiInsightPanel';
import { linearRegressionForecast, MlForecastPoint } from '../../utils/mlForecast';

interface Props {
  operational: OperationalDataState;
  onUpdateOperational: (next: OperationalDataState) => void;
}

const REFERENCE_DATE = new Date('2026-11-28T00:00:00Z');

export function evaluateMedicineStatus(med: MedicineRecord): {
  isLowStock: boolean;
  isExpired: boolean;
  isExpiringSoon: boolean;
  daysToExpiry: number;
  tone: SemanticTone;
  label: string;
} {
  const exp = new Date(`${med.expiryDate}T00:00:00Z`);
  const diffMs = exp.getTime() - REFERENCE_DATE.getTime();
  const daysToExpiry = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const isExpired = daysToExpiry < 0;
  const isExpiringSoon = !isExpired && daysToExpiry <= 60;
  const isLowStock = med.availableQuantity <= med.minStockLevel;

  if (isExpired) {
    return {
      isLowStock,
      isExpired,
      isExpiringSoon,
      daysToExpiry,
      tone: 'critical',
      label: 'Expired',
    };
  }
  if (isLowStock && isExpiringSoon) {
    return {
      isLowStock,
      isExpired,
      isExpiringSoon,
      daysToExpiry,
      tone: 'critical',
      label: 'Low Stock & Expiring Soon',
    };
  }
  if (isLowStock) {
    return {
      isLowStock,
      isExpired,
      isExpiringSoon,
      daysToExpiry,
      tone: 'critical',
      label: 'Low Stock',
    };
  }
  if (isExpiringSoon) {
    return {
      isLowStock,
      isExpired,
      isExpiringSoon,
      daysToExpiry,
      tone: 'warning',
      label: `Expiring in ${daysToExpiry}d`,
    };
  }
  return {
    isLowStock,
    isExpired,
    isExpiringSoon,
    daysToExpiry,
    tone: 'nominal',
    label: 'Optimal Stock',
  };
}

const CATEGORIES = [
  'Antibiotics',
  'Analgesics',
  'Cardiovascular',
  'Critical Care',
  'Endocrine',
  'IV Fluids',
  'Respiratory',
  'Vaccines',
  'Other',
];

export const MedicineInventory: React.FC<Props> = ({
  operational,
  onUpdateOperational,
}) => {
  const [search, setSearch] = useState('');
  const [facilityFilter, setFacilityFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'LOW_STOCK' | 'EXPIRING_SOON' | 'EXPIRED' | 'OPTIMAL'
  >('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'demonstration' | 'user'>('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<MedicineRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [txModal, setTxModal] = useState<{
    med: MedicineRecord;
    type: 'received' | 'issued';
  } | null>(null);
  const [txQty, setTxQty] = useState('');
  const [txNote, setTxNote] = useState('');
  const [txError, setTxError] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [batchNumber, setBatchNumber] = useState('');
  const [availableQuantity, setAvailableQuantity] = useState('');
  const [minStockLevel, setMinStockLevel] = useState('');
  const [unit, setUnit] = useState('vials');
  const [expiryDate, setExpiryDate] = useState('2027-06-30');
  const [storageLocation, setStorageLocation] = useState('');
  const [supplier, setSupplier] = useState('');
  const [facility, setFacility] = useState(DEMO_FACILITIES[0]);
  const [unitPrice, setUnitPrice] = useState('');
  const [avgMonthlyConsumption, setAvgMonthlyConsumption] = useState('50');
  const [leadTimeDays, setLeadTimeDays] = useState('10');

  const facilities = useMemo(() => {
    const set = new Set(DEMO_FACILITIES);
    operational.medicines.forEach((m) => set.add(m.facility));
    return Array.from(set).sort();
  }, [operational.medicines]);

  const enriched = useMemo(() => {
    return operational.medicines.map((m) => ({
      med: m,
      status: evaluateMedicineStatus(m),
    }));
  }, [operational.medicines]);

  const alertCounts = useMemo(() => {
    let low = 0;
    let expiring = 0;
    let expired = 0;
    for (const item of enriched) {
      if (item.status.isLowStock) low++;
      if (item.status.isExpiringSoon) expiring++;
      if (item.status.isExpired) expired++;
    }
    return { low, expiring, expired, total: enriched.length };
  }, [enriched]);

  const aiInsight = useMemo(() => {
    const byMonth = new Map<string, number>();
    operational.transactions
      .filter((transaction) => transaction.type === 'issued')
      .forEach((transaction) => {
        const month = transaction.date.slice(0, 7);
        byMonth.set(month, (byMonth.get(month) ?? 0) + transaction.quantity);
      });
    const monthlyIssued = Array.from(byMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, quantity]) => quantity);
    const demand = linearRegressionForecast(monthlyIssued);

    const shortStock = operational.medicines.filter(
      (medicine) => medicine.availableQuantity <= medicine.minStockLevel
    ).length;
    const expiring = operational.medicines.filter(
      (medicine) => evaluateMedicineStatus(medicine).isExpiringSoon
    ).length;
    const forecasts: MlForecastPoint[] = [
      {
        label: 'Low-stock batches',
        unit: '',
        forecast: shortStock,
        current: shortStock,
        change: 0,
        confidence: demand.confidence,
        direction: 'stable',
        sufficientData: true,
      },
      {
        label: 'Expiring within 60d',
        unit: '',
        forecast: expiring,
        current: expiring,
        change: 0,
        confidence: demand.confidence,
        direction: 'stable',
        sufficientData: true,
      },
      {
        label: 'Next-period issue volume',
        unit: ' units',
        forecast: demand.sufficientData ? demand.forecast : 0,
        current: monthlyIssued.at(-1) ?? 0,
        change: demand.change,
        confidence: demand.confidence,
        direction: demand.direction,
        sufficientData: demand.sufficientData,
      },
    ];

    return {
      forecasts,
      summary:
        shortStock > 0 || expiring > 0
          ? `${shortStock} batch(es) are at or below minimum stock and ${expiring} are approaching expiry. Review replenishment and FEFO redistribution before issuing new purchase requests.`
          : 'No current low-stock or near-expiry batch is indicated. Continue monitoring monthly issue volume and expiry dates.',
    };
  }, [operational.medicines, operational.transactions]);

  const filtered = useMemo(() => {
    return enriched.filter(({ med, status }) => {
      if (facilityFilter !== 'ALL' && med.facility !== facilityFilter) return false;
      if (sourceFilter !== 'ALL' && med.dataSource !== sourceFilter) return false;
      if (statusFilter === 'LOW_STOCK' && !status.isLowStock) return false;
      if (statusFilter === 'EXPIRING_SOON' && !status.isExpiringSoon) return false;
      if (statusFilter === 'EXPIRED' && !status.isExpired) return false;
      if (
        statusFilter === 'OPTIMAL' &&
        (status.isLowStock || status.isExpiringSoon || status.isExpired)
      ) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          med.name.toLowerCase().includes(q) ||
          med.batchNumber.toLowerCase().includes(q) ||
          med.category.toLowerCase().includes(q) ||
          med.supplier.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [enriched, facilityFilter, sourceFilter, statusFilter, search]);

  const openAddForm = () => {
    setEditingMed(null);
    setName('');
    setCategory(CATEGORIES[0]);
    setBatchNumber('');
    setAvailableQuantity('');
    setMinStockLevel('');
    setUnit('vials');
    setExpiryDate('2027-06-30');
    setStorageLocation('');
    setSupplier('');
    setFacility(DEMO_FACILITIES[0]);
    setUnitPrice('');
    setAvgMonthlyConsumption('50');
    setLeadTimeDays('10');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (med: MedicineRecord) => {
    setEditingMed(med);
    setName(med.name);
    setCategory(med.category);
    setBatchNumber(med.batchNumber);
    setAvailableQuantity(String(med.availableQuantity));
    setMinStockLevel(String(med.minStockLevel));
    setUnit(med.unit);
    setExpiryDate(med.expiryDate);
    setStorageLocation(med.storageLocation);
    setSupplier(med.supplier);
    setFacility(med.facility);
    setUnitPrice(med.unitPrice !== null ? String(med.unitPrice) : '');
    setAvgMonthlyConsumption(String(med.avgMonthlyConsumption));
    setLeadTimeDays(String(med.leadTimeDays));
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveMedicine = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(availableQuantity);
    const minLvl = Number(minStockLevel);
    const avgUse = Number(avgMonthlyConsumption);
    const lead = Number(leadTimeDays);
    const price = unitPrice.trim() ? Number(unitPrice) : null;

    if (!name.trim() || !batchNumber.trim() || !storageLocation.trim() || !supplier.trim() || !facility.trim()) {
      setFormError('Please complete all required text fields (name, batch, storage, supplier, facility).');
      return;
    }
    if (!Number.isFinite(qty) || qty < 0 || !Number.isFinite(minLvl) || minLvl < 0) {
      setFormError('Quantities and minimum stock level must be zero or positive numbers.');
      return;
    }
    if (!Number.isFinite(avgUse) || avgUse < 0 || !Number.isFinite(lead) || lead < 1) {
      setFormError('Monthly consumption must be >= 0 and supplier lead time >= 1 day.');
      return;
    }
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      setFormError('Unit price must be a non-negative number.');
      return;
    }
    if (!expiryDate) {
      setFormError('Please provide a valid expiry date.');
      return;
    }

    const record: MedicineRecord = {
      id: editingMed ? editingMed.id : `med-user-${Date.now()}`,
      name: name.trim(),
      category,
      batchNumber: batchNumber.trim(),
      availableQuantity: qty,
      minStockLevel: minLvl,
      unit: unit.trim() || 'units',
      expiryDate,
      storageLocation: storageLocation.trim(),
      supplier: supplier.trim(),
      facility: facility.trim(),
      unitPrice: price,
      avgMonthlyConsumption: avgUse,
      leadTimeDays: lead,
      // Editing a demonstration record converts/saves it as user-modified or preserves user tag
      dataSource: editingMed ? (editingMed.dataSource === 'user' ? 'user' : 'user') : 'user',
      updatedAt: new Date().toISOString(),
    };

    const nextMedicines = editingMed
      ? operational.medicines.map((m) => (m.id === editingMed.id ? record : m))
      : [record, ...operational.medicines];

    onUpdateOperational({ ...operational, medicines: nextMedicines });
    setFormOpen(false);
  };

  const handleDeleteMedicine = (id: string) => {
    onUpdateOperational({
      ...operational,
      medicines: operational.medicines.filter((m) => m.id !== id),
    });
  };

  const handleSubmitTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!txModal) return;
    const qty = Number(txQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setTxError('Quantity must be greater than zero.');
      return;
    }
    if (txModal.type === 'issued' && qty > txModal.med.availableQuantity) {
      setTxError(
        `Cannot issue ${qty} ${txModal.med.unit}; only ${txModal.med.availableQuantity} available.`
      );
      return;
    }

    const updatedQty =
      txModal.type === 'received'
        ? txModal.med.availableQuantity + qty
        : txModal.med.availableQuantity - qty;

    const nextMedicines = operational.medicines.map((m) =>
      m.id === txModal.med.id
        ? { ...m, availableQuantity: updatedQty, updatedAt: new Date().toISOString() }
        : m
    );

    const newTx: StockTransaction = {
      id: `tx-user-${Date.now()}`,
      medicineId: txModal.med.id,
      medicineName: txModal.med.name,
      type: txModal.type,
      quantity: qty,
      date: '2026-11-28',
      facility: txModal.med.facility,
      note: txNote.trim() || (txModal.type === 'received' ? 'Stock received' : 'Stock issued'),
      dataSource: 'user',
    };

    onUpdateOperational({
      ...operational,
      medicines: nextMedicines,
      transactions: [newTx, ...operational.transactions],
    });
    setTxModal(null);
    setTxQty('');
    setTxNote('');
    setTxError(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Medicine Inventory & Expiry Management
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Monitor batch quantities, minimum thresholds, and expiry alerts across facilities. Demonstration records are labeled <span className="font-semibold">DEMONSTRATION DATA</span>; your entries are labeled <span className="font-semibold text-teal-800">USER-ENTERED</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddForm}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Medicine Record</span>
        </button>
      </div>

      <AiInsightPanel
        title="Medicine Stock & Demand Insights"
        scopeLabel="Facility inventory · demand trend and expiry-risk assessment"
        forecasts={aiInsight.forecasts}
        summary={aiInsight.summary}
        factors={[
          'Current quantity against minimum stock level',
          'Expiry dates and 60-day rotation threshold',
          'Historical issued-transaction volume by month',
        ]}
        recommendedActions={[
          'Prioritise FEFO redistribution for low-stock or near-expiry batches.',
          'Validate demand with facility pharmacists before creating draft purchase requests.',
          'Review the transaction history for reporting gaps or unusual issues.',
        ]}
        sourceLabel="Source: mixed demonstration and user-entered operational records."
        limitations={[
          'Stockout projections are indicative and do not account for seasonality or emergencies.',
          'Issue-volume forecasting requires sufficient monthly history.',
        ]}
      />

      {/* Alert Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Total Batches Tracked</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {alertCounts.total}
          </div>
          <div className="text-xs text-slate-500 mt-1">Across {facilities.length} facilities</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Low-Stock Alerts</div>
          <div className="text-2xl font-semibold text-red-700 mt-1 tabular-nums">
            {alertCounts.low}
          </div>
          <div className="text-xs text-slate-600 mt-1">At or below minimum stock</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Approaching Expiry (≤ 60d)</div>
          <div className="text-2xl font-semibold text-amber-700 mt-1 tabular-nums">
            {alertCounts.expiring}
          </div>
          <div className="text-xs text-slate-600 mt-1">Prioritise rotation or redistribution</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Expired Batches</div>
          <div className="text-2xl font-semibold text-red-700 mt-1 tabular-nums">
            {alertCounts.expired}
          </div>
          <div className="text-xs text-slate-600 mt-1">Quarantine & pharmaceutical disposal</div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search medicine name, batch number, category, or supplier..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <select
          value={facilityFilter}
          onChange={(e) => setFacilityFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900"
          aria-label="Filter by facility"
        >
          <option value="ALL">All Facilities</option>
          {facilities.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900"
          aria-label="Filter by alert status"
        >
          <option value="ALL">All Stock Statuses</option>
          <option value="LOW_STOCK">Low Stock Alerts</option>
          <option value="EXPIRING_SOON">Approaching Expiry</option>
          <option value="EXPIRED">Expired</option>
          <option value="OPTIMAL">Optimal Stock</option>
        </select>
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900"
          aria-label="Filter by data source"
        >
          <option value="ALL">All Data Sources</option>
          <option value="demonstration">Demonstration Data Only</option>
          <option value="user">User-Entered Only</option>
        </select>
      </div>

      {/* Add / Edit Medicine Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {editingMed ? 'Edit Medicine Record' : 'Add New Medicine Record'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMedicine} className="mt-4 space-y-4">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Medicine Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Batch Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Facility *
                  </label>
                  <input
                    type="text"
                    required
                    list="facility-suggestions"
                    value={facility}
                    onChange={(e) => setFacility(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                  <datalist id="facility-suggestions">
                    {facilities.map((f) => (
                      <option key={f} value={f} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Available Quantity *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={availableQuantity}
                    onChange={(e) => setAvailableQuantity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Minimum Stock Level *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={minStockLevel}
                    onChange={(e) => setMinStockLevel(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unit of Measurement *
                  </label>
                  <input
                    type="text"
                    required
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="vials, boxes, pens, tablets..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Expiry Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Storage Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={storageLocation}
                    onChange={(e) => setStorageLocation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Supplier *
                  </label>
                  <input
                    type="text"
                    required
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Avg Monthly Consumption (for Procurement)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={avgMonthlyConsumption}
                    onChange={(e) => setAvgMonthlyConsumption(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Lead Time (days)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={leadTimeDays}
                      onChange={(e) => setLeadTimeDays(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Unit Price (USD)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={unitPrice}
                      onChange={(e) => setUnitPrice(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md"
                >
                  {editingMed ? 'Save Changes' : 'Save Medicine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Received / Issued Modal */}
      {txModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {txModal.type === 'received' ? 'Record Stock Received' : 'Record Stock Issued'}
              </h3>
              <button
                type="button"
                onClick={() => setTxModal(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitTransaction} className="mt-4 space-y-4">
              <div className="text-sm text-slate-700">
                <div className="font-semibold text-slate-900">{txModal.med.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Batch {txModal.med.batchNumber} · Current stock:{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {txModal.med.availableQuantity} {txModal.med.unit}
                  </span>
                </div>
              </div>
              {txError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-800">
                  {txError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Quantity ({txModal.med.unit}) *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={txQty}
                  onChange={(e) => setTxQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reference / Note
                </label>
                <input
                  type="text"
                  value={txNote}
                  onChange={(e) => setTxNote(e.target.value)}
                  placeholder={
                    txModal.type === 'received' ? 'e.g. Delivery GRN-5021' : 'e.g. Issued to ICU Ward'
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTxModal(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
                >
                  Confirm {txModal.type === 'received' ? 'Receipt' : 'Issue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Medicine & Batch</th>
                <th className="py-2.5 px-3 font-semibold">Facility & Storage</th>
                <th className="py-2.5 px-3 font-semibold text-right">Available</th>
                <th className="py-2.5 px-3 font-semibold text-right">Min Level</th>
                <th className="py-2.5 px-3 font-semibold">Expiry Date</th>
                <th className="py-2.5 px-3 font-semibold">Alert Status</th>
                <th className="py-2.5 px-3 font-semibold">Data Source</th>
                <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No medicine records match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map(({ med, status }) => (
                  <tr key={med.id} className="hover:bg-slate-50 align-top">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{med.name}</div>
                      <div className="text-slate-500 mt-0.5">
                        {med.category} · <span className="font-mono">{med.batchNumber}</span> · {med.supplier}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-700">
                      <div className="font-medium text-slate-900">{med.facility}</div>
                      <div className="text-slate-500 mt-0.5">{med.storageLocation}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {med.availableQuantity.toLocaleString()} {med.unit}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-600 whitespace-nowrap">
                      {med.minStockLevel.toLocaleString()} {med.unit}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-800 whitespace-nowrap">
                      {med.expiryDate}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <SemanticStatusText tone={status.tone} label={status.label} />
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <DataSourceTag source={med.dataSource} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="Record Stock Received"
                          onClick={() => {
                            setTxError(null);
                            setTxQty('');
                            setTxNote('');
                            setTxModal({ med, type: 'received' });
                          }}
                          className="p-1.5 text-teal-700 hover:bg-teal-50 rounded"
                        >
                          <ArrowDownToLine className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Record Stock Issued"
                          onClick={() => {
                            setTxError(null);
                            setTxQty('');
                            setTxNote('');
                            setTxModal({ med, type: 'issued' });
                          }}
                          className="p-1.5 text-slate-700 hover:bg-slate-100 rounded"
                        >
                          <ArrowUpFromLine className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Edit Medicine"
                          onClick={() => openEditForm(med)}
                          className="p-1.5 text-slate-600 hover:bg-slate-100 rounded"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete Medicine"
                          onClick={() => handleDeleteMedicine(med.id)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Stock Transactions */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Recent Stock Movements (Received & Issued)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2 px-4 font-semibold">Date</th>
                <th className="py-2 px-3 font-semibold">Type</th>
                <th className="py-2 px-3 font-semibold">Medicine</th>
                <th className="py-2 px-3 font-semibold">Facility</th>
                <th className="py-2 px-3 font-semibold text-right">Quantity</th>
                <th className="py-2 px-3 font-semibold">Note</th>
                <th className="py-2 px-4 font-semibold">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {operational.transactions.slice(0, 10).map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50">
                  <td className="py-2 px-4 font-mono text-slate-600 whitespace-nowrap">
                    {tx.date}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <SemanticStatusText
                      tone={tx.type === 'received' ? 'nominal' : 'neutral'}
                      label={tx.type === 'received' ? 'Received' : 'Issued'}
                    />
                  </td>
                  <td className="py-2 px-3 font-medium text-slate-900">{tx.medicineName}</td>
                  <td className="py-2 px-3 text-slate-600">{tx.facility}</td>
                  <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                    {tx.type === 'received' ? '+' : '-'}
                    {tx.quantity}
                  </td>
                  <td className="py-2 px-3 text-slate-600">{tx.note}</td>
                  <td className="py-2 px-4 whitespace-nowrap">
                    <DataSourceTag source={tx.dataSource} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
