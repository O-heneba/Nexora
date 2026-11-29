import React, { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, ChevronDown, ChevronUp, ShieldAlert, X } from 'lucide-react';
import {
  MedicineRecord,
  OperationalDataState,
  ProcurementRecord,
} from '../../types/nexora';
import { formatCurrency } from '../../utils/statistics';
import { DataSourceTag, SemanticStatusText } from '../SourceLabel';
import { AiInsightPanel } from '../AiInsightPanel';
import { linearRegressionForecast, MlForecastPoint } from '../../utils/mlForecast';

interface Props {
  operational: OperationalDataState;
  onUpdateOperational: (next: OperationalDataState) => void;
}

interface ReorderAnalysis {
  med: MedicineRecord;
  historicalIssued: number;
  effectiveMonthlyConsumption: number;
  expectedDemand: number;
  leadTimeDemand: number;
  pendingOrderQty: number;
  netAvailable: number;
  targetStock: number;
  suggestedReorderQty: number;
  estimatedCost: number | null;
  isLowStockAlert: boolean;
  isOverOrderingRisk: boolean;
  monthsCoverageWithPending: number;
}

export const ProcurementIntelligence: React.FC<Props> = ({
  operational,
  onUpdateOperational,
}) => {
  const [demandHorizonMonths, setDemandHorizonMonths] = useState<number>(1);
  const [demandFactorPct, setDemandFactorPct] = useState<number>(100);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [reviewModal, setReviewModal] = useState<ProcurementRecord | null>(null);
  const [reviewerName, setReviewerName] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);

  const analyses: ReorderAnalysis[] = useMemo(() => {
    return operational.medicines.map((med) => {
      const historicalIssued = operational.transactions
        .filter((t) => t.medicineId === med.id && t.type === 'issued')
        .reduce((s, t) => s + t.quantity, 0);

      // Blend recorded issued volume if larger, otherwise baseline average monthly consumption
      const effectiveMonthlyConsumption = Math.max(
        med.avgMonthlyConsumption,
        historicalIssued
      );
      const expectedDemand = Math.ceil(
        effectiveMonthlyConsumption * demandHorizonMonths * (demandFactorPct / 100)
      );
      const leadTimeDemand = Math.ceil(
        (effectiveMonthlyConsumption / 30) * med.leadTimeDays
      );

      const pendingOrderQty = operational.procurements
        .filter(
          (p) =>
            p.medicineId === med.id &&
            (p.status === 'Pending Human Review' ||
              p.status === 'Approved by Authorised Personnel' ||
              p.status === 'In Transit')
        )
        .reduce((s, p) => s + p.quantityOrdered, 0);

      const netAvailable = med.availableQuantity + pendingOrderQty;
      const targetStock = expectedDemand + leadTimeDemand + med.minStockLevel;
      const suggestedReorderQty = Math.max(0, Math.ceil(targetStock - netAvailable));
      const estimatedCost =
        med.unitPrice !== null ? suggestedReorderQty * med.unitPrice : null;

      const monthsCoverageWithPending =
        effectiveMonthlyConsumption > 0
          ? netAvailable / effectiveMonthlyConsumption
          : 0;

      const isLowStockAlert =
        med.availableQuantity <= med.minStockLevel || suggestedReorderQty > 0;
      const isOverOrderingRisk =
        pendingOrderQty > 0 && monthsCoverageWithPending > 5;

      return {
        med,
        historicalIssued,
        effectiveMonthlyConsumption,
        expectedDemand,
        leadTimeDemand,
        pendingOrderQty,
        netAvailable,
        targetStock,
        suggestedReorderQty,
        estimatedCost,
        isLowStockAlert,
        isOverOrderingRisk,
        monthsCoverageWithPending,
      };
    });
  }, [operational.medicines, operational.transactions, operational.procurements, demandHorizonMonths, demandFactorPct]);

  const handleDraftPurchaseRequest = (item: ReorderAnalysis) => {
    if (item.suggestedReorderQty <= 0) return;
    const expectedDate = new Date(Date.now() + item.med.leadTimeDays * 86400000)
      .toISOString()
      .slice(0, 10);

    const newReq: ProcurementRecord = {
      id: `po-user-${Date.now()}`,
      medicineId: item.med.id,
      medicineName: item.med.name,
      facility: item.med.facility,
      supplier: item.med.supplier,
      quantityOrdered: item.suggestedReorderQty,
      unit: item.med.unit,
      unitPrice: item.med.unitPrice,
      estimatedTotalCost:
        item.med.unitPrice !== null
          ? Number((item.suggestedReorderQty * item.med.unitPrice).toFixed(2))
          : null,
      orderDate: '2026-11-28',
      expectedDeliveryDate: expectedDate,
      status: 'Pending Human Review',
      reviewedBy: '',
      rationale: `Indicative calculation: Target ${item.targetStock} - Net Available ${item.netAvailable} = ${item.suggestedReorderQty} ${item.med.unit}.`,
      dataSource: 'user',
    };

    onUpdateOperational({
      ...operational,
      procurements: [newReq, ...operational.procurements],
    });
  };

  const handleReviewDecision = (decision: 'approve' | 'cancel') => {
    if (!reviewModal) return;
    if (decision === 'approve' && !reviewerName.trim()) {
      setReviewError('Authorised reviewer name and role must be entered before approval.');
      return;
    }

    const updated = operational.procurements.map((p) => {
      if (p.id !== reviewModal.id) return p;
      return {
        ...p,
        status:
          decision === 'approve'
            ? ('Approved by Authorised Personnel' as const)
            : ('Cancelled' as const),
        reviewedBy:
          decision === 'approve'
            ? reviewerName.trim()
            : reviewerName.trim() || 'Cancelled during review',
      };
    });

    onUpdateOperational({ ...operational, procurements: updated });
    setReviewModal(null);
    setReviewerName('');
    setReviewError(null);
  };

  const lowStockCount = analyses.filter((a) => a.isLowStockAlert).length;
  const overOrderCount = analyses.filter((a) => a.isOverOrderingRisk).length;
  const totalIndicativeCost = analyses.reduce((s, a) => s + (a.estimatedCost ?? 0), 0);

  const aiInsight = useMemo(() => {
    const coverage = linearRegressionForecast(
      analyses.map((analysis) => analysis.monthsCoverageWithPending)
    );
    const forecasts: MlForecastPoint[] = [{
      label: 'Reorder reviews',
      unit: '',
      forecast: lowStockCount,
      current: lowStockCount,
      change: 0,
      confidence: lowStockCount > 0 ? 85 : 100,
      direction: lowStockCount > 0 ? 'up' : 'stable',
      sufficientData: true,
    }, {
      label: 'Over-order alerts',
      unit: '',
      forecast: overOrderCount,
      current: overOrderCount,
      change: 0,
      confidence: overOrderCount > 0 ? 85 : 100,
      direction: overOrderCount > 0 ? 'up' : 'stable',
      sufficientData: true,
    }, {
      label: 'Median coverage trend',
      unit: ' m',
      forecast: coverage.forecast,
      current: analyses.at(-1)?.monthsCoverageWithPending ?? 0,
      change: coverage.change,
      confidence: coverage.confidence,
      direction: coverage.direction,
      sufficientData: coverage.sufficientData,
    }];
    return {
      forecasts,
      summary: lowStockCount > 0
        ? `${lowStockCount} item(s) require reorder review and ${overOrderCount} over-order risk is flagged. Recommendations remain draft-only until authorised human sign-off.`
        : 'No medicine currently requires a reorder recommendation under the selected parameters.',
    };
  }, [analyses, lowStockCount, overOrderCount]);

  return (
    <div className="space-y-6">
      {/* Header & Parameters */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Procurement Intelligence & Reorder Advisory
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Calculates indicative reorder quantities using current stock, historical usage, expected demand, minimum buffer, lead time, and pending orders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="proc-horizon" className="text-xs font-medium text-slate-600">
              Planning Horizon
            </label>
            <select
              id="proc-horizon"
              value={demandHorizonMonths}
              onChange={(e) => setDemandHorizonMonths(Number(e.target.value))}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            >
              <option value={1}>1 Month Cycle</option>
              <option value={2}>2 Months Cycle</option>
              <option value={3}>3 Months Cycle</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="proc-factor" className="text-xs font-medium text-slate-600">
              Demand Adjustment (%)
            </label>
            <select
              id="proc-factor"
              value={demandFactorPct}
              onChange={(e) => setDemandFactorPct(Number(e.target.value))}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            >
              <option value={80}>80% (Reduced Demand)</option>
              <option value={100}>100% (Baseline)</option>
              <option value={120}>120% (Seasonal Surge)</option>
              <option value={140}>140% (High Surge)</option>
            </select>
          </div>
        </div>
      </div>

      <AiInsightPanel
        title="Procurement Risk Forecast"
        scopeLabel="Medicine-level stock coverage · indicative planning horizon"
        forecasts={aiInsight.forecasts}
        summary={aiInsight.summary}
        factors={[
          'Current stock and pending orders',
          'Historical issue volume and average consumption',
          'Minimum buffer and supplier lead time',
        ]}
        recommendedActions={[
          'Review low-stock items in the reorder table and confirm the planning assumptions.',
          'Check supplier lead times and available budget before drafting requests.',
          'Do not approve or place an order solely from this forecast.',
        ]}
        sourceLabel="Source: mixed demonstration and user-entered operational records."
        limitations={[
          'The coverage trend is a simple linear projection across medicines, not a per-item trained demand model.',
          'Demand shocks, seasonality, and supplier failures are not captured.',
        ]}
      />

      {/* Mandatory Human Governance Notice */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-700 leading-relaxed">
          <strong className="text-slate-900">Human-in-the-Loop Governance:</strong> NEXORA generates indicative reorder recommendations only and never automatically approves or places purchases. All draft requests enter <span className="font-semibold">Pending Human Review</span> and require sign-off by authorised procurement or pharmacy personnel.
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Items Needing Reorder Review</div>
          <div className="text-2xl font-semibold text-amber-700 mt-1 tabular-nums">
            {lowStockCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Suggested reorder &gt; 0 or below min</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Potential Over-Ordering Alerts</div>
          <div className="text-2xl font-semibold text-red-700 mt-1 tabular-nums">
            {overOrderCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Stock + pending &gt; 5 months coverage</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Estimated Indicative Total Cost</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {formatCurrency(totalIndicativeCost, 0)}
          </div>
          <div className="text-xs text-slate-500 mt-1">Across items with known unit prices</div>
        </div>
      </div>

      {/* Indicative Reorder Calculations Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Indicative Reorder Calculations
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Click “Show Math” on any row to inspect the exact formula and inputs behind the recommendation.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Medicine & Facility</th>
                <th className="py-2.5 px-3 font-semibold text-right">Current</th>
                <th className="py-2.5 px-3 font-semibold text-right">Monthly Use</th>
                <th className="py-2.5 px-3 font-semibold text-right">Lead Time</th>
                <th className="py-2.5 px-3 font-semibold text-right">Pending</th>
                <th className="py-2.5 px-3 font-semibold text-right">Suggested Order</th>
                <th className="py-2.5 px-3 font-semibold text-right">Est. Cost</th>
                <th className="py-2.5 px-3 font-semibold">Alerts</th>
                <th className="py-2.5 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {analyses.map((a) => {
                const isExpanded = expandedId === a.med.id;
                return (
                  <React.Fragment key={a.med.id}>
                    <tr className="hover:bg-slate-50 align-top">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{a.med.name}</div>
                        <div className="text-slate-500 mt-0.5 flex items-center gap-2">
                          <span>{a.med.facility}</span>
                          <span>·</span>
                          <DataSourceTag source={a.med.dataSource} />
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono">
                        {a.med.availableQuantity} {a.med.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">
                        {a.effectiveMonthlyConsumption}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">
                        {a.med.leadTimeDays}d
                      </td>
                      <td className="py-3 px-3 text-right font-mono">
                        {a.pendingOrderQty}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900">
                        {a.suggestedReorderQty > 0
                          ? `${a.suggestedReorderQty} ${a.med.unit}`
                          : '0 (Sufficient)'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">
                        {formatCurrency(a.estimatedCost, 0)}
                      </td>
                      <td className="py-3 px-3 space-y-1">
                        {a.isOverOrderingRisk ? (
                          <SemanticStatusText
                            tone="critical"
                            label={`Over-Order Risk (${a.monthsCoverageWithPending.toFixed(1)}m)`}
                          />
                        ) : a.suggestedReorderQty > 0 ? (
                          <SemanticStatusText tone="warning" label="Low-Stock Reorder" />
                        ) : (
                          <SemanticStatusText tone="nominal" label="Adequate" />
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : a.med.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-100"
                        >
                          <Calculator className="w-3 h-3" />
                          <span>Math</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                        {a.suggestedReorderQty > 0 && (
                          <button
                            type="button"
                            onClick={() => handleDraftPurchaseRequest(a)}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded"
                          >
                            Submit for Review
                          </button>
                        )}
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50">
                        <td colSpan={9} className="px-6 py-4 text-xs text-slate-700">
                          <div className="font-semibold text-slate-900 mb-2">
                            Transparent Calculation Breakdown — {a.med.name}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-[11px]">
                            <div className="bg-white border border-slate-200 rounded p-3">
                              <div className="text-slate-500">1. Demand & Buffer Target</div>
                              <div className="mt-1">
                                Expected Demand ({demandHorizonMonths}m @ {demandFactorPct}%): {a.expectedDemand}
                              </div>
                              <div>
                                Lead-Time Demand ({a.med.leadTimeDays}d): {a.leadTimeDemand}
                              </div>
                              <div>Min Safety Buffer: {a.med.minStockLevel}</div>
                              <div className="font-semibold text-slate-900 mt-1 pt-1 border-t border-slate-100">
                                Target Stock = {a.targetStock} {a.med.unit}
                              </div>
                            </div>
                            <div className="bg-white border border-slate-200 rounded p-3">
                              <div className="text-slate-500">2. Net Stock Position</div>
                              <div className="mt-1">Available Stock: {a.med.availableQuantity}</div>
                              <div>Pending Orders: {a.pendingOrderQty}</div>
                              <div>Historical Issued Logged: {a.historicalIssued}</div>
                              <div className="font-semibold text-slate-900 mt-1 pt-1 border-t border-slate-100">
                                Net Available = {a.netAvailable} {a.med.unit}
                              </div>
                            </div>
                            <div className="bg-white border border-slate-200 rounded p-3">
                              <div className="text-slate-500">3. Indicative Reorder</div>
                              <div className="mt-1">
                                max(0, {a.targetStock} - {a.netAvailable}) = {a.suggestedReorderQty} {a.med.unit}
                              </div>
                              <div>
                                Unit Price: {a.med.unitPrice !== null ? `$${a.med.unitPrice.toFixed(2)}` : 'Not set'}
                              </div>
                              <div className="font-semibold text-slate-900 mt-1 pt-1 border-t border-slate-100">
                                Est. Cost = {formatCurrency(a.estimatedCost, 2)}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Procurement History & Human Review Queue */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Procurement History & Pending Human Review Queue
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Order Date</th>
                <th className="py-2.5 px-3 font-semibold">Medicine & Facility</th>
                <th className="py-2.5 px-3 font-semibold text-right">Quantity</th>
                <th className="py-2.5 px-3 font-semibold text-right">Est. Total</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold">Reviewed By</th>
                <th className="py-2.5 px-3 font-semibold">Source</th>
                <th className="py-2.5 px-4 font-semibold text-right">Human Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {operational.procurements.map((po) => (
                <tr key={po.id} className="hover:bg-slate-50 align-top">
                  <td className="py-3 px-4 font-mono whitespace-nowrap">{po.orderDate}</td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-900">{po.medicineName}</div>
                    <div className="text-slate-500 mt-0.5">
                      {po.facility} · {po.supplier}
                    </div>
                    <div className="text-slate-600 mt-1">{po.rationale}</div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                    {po.quantityOrdered.toLocaleString()} {po.unit}
                  </td>
                  <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                    {formatCurrency(po.estimatedTotalCost, 0)}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <SemanticStatusText
                      tone={
                        po.status === 'Pending Human Review'
                          ? 'warning'
                          : po.status === 'Cancelled'
                          ? 'critical'
                          : 'nominal'
                      }
                      label={po.status}
                    />
                  </td>
                  <td className="py-3 px-3 text-slate-700">
                    {po.reviewedBy || 'Awaiting reviewer'}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <DataSourceTag source={po.dataSource} />
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {po.status === 'Pending Human Review' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewModal(po);
                          setReviewerName('');
                          setReviewError(null);
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded"
                      >
                        Review Request
                      </button>
                    ) : (
                      <span className="text-slate-400">Reviewed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Human Approval Modal */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                Authorised Personnel Procurement Review
              </h3>
              <button
                type="button"
                onClick={() => setReviewModal(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs text-slate-700">
              <div className="font-semibold text-sm text-slate-900">
                {reviewModal.medicineName}
              </div>
              <div>
                Quantity: <strong className="font-mono">{reviewModal.quantityOrdered} {reviewModal.unit}</strong> · Est. Cost: <strong className="font-mono">{formatCurrency(reviewModal.estimatedTotalCost, 2)}</strong>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                {reviewModal.rationale}
              </div>
              {reviewError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800">
                  {reviewError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Authorised Reviewer Name & Title *
                </label>
                <input
                  type="text"
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  placeholder="e.g. A. Okafor, Head of Pharmacy Procurement"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleReviewDecision('cancel')}
                  className="px-3.5 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md"
                >
                  Reject / Cancel Request
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewDecision('approve')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Record Human Approval</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
