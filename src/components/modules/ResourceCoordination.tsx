import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Plus, ShieldAlert, X } from 'lucide-react';
import {
  OperationalDataState,
  ResourceCoordinationListing,
  TransferRequestRecord,
} from '../../types/nexora';
import { DEMO_FACILITIES } from '../../data/demonstrationData';
import { DataSourceTag, SemanticStatusText } from '../SourceLabel';
import { AiInsightPanel } from '../AiInsightPanel';
import { MlForecastPoint } from '../../utils/mlForecast';

interface Props {
  operational: OperationalDataState;
  onUpdateOperational: (next: OperationalDataState) => void;
}

interface PotentialMatch {
  surplus: ResourceCoordinationListing;
  shortage: ResourceCoordinationListing;
  matchQty: number;
  scoreLabel: string;
}

export const ResourceCoordination: React.FC<Props> = ({
  operational,
  onUpdateOperational,
}) => {
  const [listingType, setListingType] = useState<'Surplus' | 'Shortage'>('Surplus');
  const [resourceName, setResourceName] = useState('');
  const [category, setCategory] = useState('Medicines');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('units');
  const [facilityName, setFacilityName] = useState(DEMO_FACILITIES[0]);
  const [facilityLocation, setFacilityLocation] = useState('Central District');
  const [targetDate, setTargetDate] = useState('2026-12-15');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [approvalModal, setApprovalModal] = useState<TransferRequestRecord | null>(null);
  const [authorisedBy, setAuthorisedBy] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [approvalError, setApprovalError] = useState<string | null>(null);

  const surpluses = operational.coordinationListings.filter((l) => l.listingType === 'Surplus');
  const shortages = operational.coordinationListings.filter((l) => l.listingType === 'Shortage');

  const potentialMatches: PotentialMatch[] = useMemo(() => {
    const matches: PotentialMatch[] = [];
    for (const sup of surpluses) {
      if (sup.status === 'Closed') continue;
      for (const sht of shortages) {
        if (sht.status === 'Closed') continue;
        if (sup.facilityName.toLowerCase() === sht.facilityName.toLowerCase()) continue;

        const supName = sup.resourceName.toLowerCase();
        const shtName = sht.resourceName.toLowerCase();
        const exactName = supName === shtName;
        const partialName = supName.includes(shtName.split(' ')[0]) || shtName.includes(supName.split(' ')[0]);

        if (exactName || (sup.category === sht.category && partialName)) {
          matches.push({
            surplus: sup,
            shortage: sht,
            matchQty: Math.min(sup.quantity, sht.quantity),
            scoreLabel: exactName ? 'Exact Resource Match' : 'Category & Name Match',
          });
        }
      }
    }
    return matches;
  }, [surpluses, shortages]);


  const handleAddListing = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(quantity);
    if (!resourceName.trim() || !facilityName.trim() || !facilityLocation.trim()) {
      setFormError('Resource name, facility name, and facility location are required.');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError('Quantity must be greater than zero.');
      return;
    }
    setFormError(null);

    const newListing: ResourceCoordinationListing = {
      id: `crd-user-${Date.now()}`,
      listingType,
      resourceName: resourceName.trim(),
      category,
      quantity: qty,
      unit: unit.trim() || 'units',
      facilityName: facilityName.trim(),
      facilityLocation: facilityLocation.trim(),
      targetDate,
      status: 'Open',
      notes: notes.trim(),
      dataSource: 'user',
    };

    onUpdateOperational({
      ...operational,
      coordinationListings: [newListing, ...operational.coordinationListings],
    });
    setResourceName('');
    setQuantity('');
    setNotes('');
  };

  const handleProposeTransfer = (match: PotentialMatch) => {
    const newReq: TransferRequestRecord = {
      id: `trf-user-${Date.now()}`,
      surplusListingId: match.surplus.id,
      shortageListingId: match.shortage.id,
      resourceName: match.shortage.resourceName,
      fromFacility: match.surplus.facilityName,
      toFacility: match.shortage.facilityName,
      requestedQuantity: match.matchQty,
      unit: match.shortage.unit,
      requestedDate: '2026-11-28',
      approvalStatus: 'Awaiting Human Approval',
      authorisedBy: '',
      reviewNotes: `Proposed from ${match.scoreLabel}; requires authorised human sign-off.`,
      dataSource: 'user',
    };

    onUpdateOperational({
      ...operational,
      transferRequests: [newReq, ...operational.transferRequests],
    });
  };

  const handleApprovalAction = (decision: 'approve' | 'reject') => {
    if (!approvalModal) return;
    if (decision === 'approve' && !authorisedBy.trim()) {
      setApprovalError('Authorised coordinator name & title must be entered to approve transfer.');
      return;
    }

    const updatedTransfers = operational.transferRequests.map((t) => {
      if (t.id !== approvalModal.id) return t;
      return {
        ...t,
        approvalStatus:
          decision === 'approve'
            ? ('Approved by Authorised Personnel' as const)
            : ('Rejected' as const),
        authorisedBy:
          decision === 'approve'
            ? authorisedBy.trim()
            : authorisedBy.trim() || 'Rejected by coordinator',
        reviewNotes: reviewNotes.trim() || t.reviewNotes,
      };
    });

    const updatedListings =
      decision === 'approve'
        ? operational.coordinationListings.map((l) =>
            l.id === approvalModal.surplusListingId || l.id === approvalModal.shortageListingId
              ? { ...l, status: 'Matched' as const }
              : l
          )
        : operational.coordinationListings;

    onUpdateOperational({
      ...operational,
      transferRequests: updatedTransfers,
      coordinationListings: updatedListings,
    });
    setApprovalModal(null);
    setAuthorisedBy('');
    setReviewNotes('');
    setApprovalError(null);
  };

  const pendingTransfers = operational.transferRequests.filter(
    (t) => t.approvalStatus === 'Awaiting Human Approval'
  ).length;

  const aiInsight = useMemo(() => {
    const exactMatches = potentialMatches.filter(
      (match) => match.scoreLabel === 'Exact Resource Match'
    ).length;
    const forecasts: MlForecastPoint[] = [{
      label: 'Potential matches',
      unit: '',
      forecast: potentialMatches.length,
      current: potentialMatches.length,
      change: 0,
      confidence: potentialMatches.length > 0 ? 85 : 100,
      direction: potentialMatches.length > 0 ? 'up' : 'stable',
      sufficientData: true,
    }, {
      label: 'Exact matches',
      unit: '',
      forecast: exactMatches,
      current: exactMatches,
      change: 0,
      confidence: exactMatches > 0 ? 90 : 100,
      direction: exactMatches > 0 ? 'up' : 'stable',
      sufficientData: true,
    }, {
      label: 'Pending approvals',
      unit: '',
      forecast: pendingTransfers,
      current: pendingTransfers,
      change: 0,
      confidence: 100,
      direction: pendingTransfers > 0 ? 'up' : 'stable',
      sufficientData: true,
    }];
    return {
      forecasts,
      summary: potentialMatches.length > 0
        ? `${potentialMatches.length} advisory match(es) are available, including ${exactMatches} exact resource match(es). The strongest operational match still requires logistics and clinical-supply validation.`
        : 'No open surplus-shortage match is currently identified. Review listings for category, resource-name, quantity, and facility constraints.',
    };
  }, [potentialMatches, pendingTransfers]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-lg font-semibold text-slate-900">
          Inter-Facility Resource Coordination
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Identify surplus stock that can safely cover shortages across regional healthcare facilities, reducing expiry waste and emergency stockouts.
        </p>
      </div>

      <AiInsightPanel
        title="Inter-Facility Match Insights"
        scopeLabel="Open surplus and shortage listings · heuristic match ranking"
        forecasts={aiInsight.forecasts}
        summary={aiInsight.summary}
        factors={[
          'Exact or category-compatible resource names',
          'Available surplus and requested shortage quantities',
          'Facility separation and open listing status',
        ]}
        recommendedActions={[
          'Validate expiry, storage, transport, and clinical suitability.',
          'Confirm the requested and available quantities.',
          'Require authorised logistics or clinical-supply approval before transfer.',
        ]}
        sourceLabel="Source: mixed demonstration and user-entered coordination records."
        limitations={[
          'Match ranking is rule-based and is not a trained transfer ML model.',
          'It does not verify safety, storage compatibility, transport feasibility, or eligibility.',
        ]}
      />

      {/* Mandatory Human Approval Notice */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
        <p className="text-xs text-slate-700 leading-relaxed">
          <strong className="text-slate-900">Mandatory Transfer Authorisation:</strong> Potential matches are advisory only. Every inter-facility transfer request remains in <span className="font-semibold">Awaiting Human Approval</span> until verified and signed off by authorised logistics or clinical supply personnel.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Surplus Listings</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {surpluses.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Shortage Requests</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {shortages.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Potential Matches Found</div>
          <div className="text-2xl font-semibold text-teal-800 mt-1 tabular-nums">
            {potentialMatches.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Transfers Awaiting Approval</div>
          <div className="text-2xl font-semibold text-amber-700 mt-1 tabular-nums">
            {pendingTransfers}
          </div>
        </div>
      </div>

      {/* Add Surplus or Shortage Listing Form */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Post Surplus or Shortage Listing (Saved as User-Entered Data)
        </h3>
        {formError && (
          <div className="mb-3 p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-800">
            {formError}
          </div>
        )}
        <form onSubmit={handleAddListing} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Listing Type *</label>
            <select
              value={listingType}
              onChange={(e) => setListingType(e.target.value as 'Surplus' | 'Shortage')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="Surplus">Surplus Available</option>
              <option value="Shortage">Shortage Needed</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Resource Name *</label>
            <input
              type="text"
              required
              value={resourceName}
              onChange={(e) => setResourceName(e.target.value)}
              placeholder="e.g. Insulin Glargine 100U/mL"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="Medicines">Medicines</option>
              <option value="PPE & Consumables">PPE & Consumables</option>
              <option value="Medical Equipment">Medical Equipment</option>
              <option value="IV Fluids">IV Fluids</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity *</label>
              <input
                type="number"
                min="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit *</label>
              <input
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Facility Name *</label>
            <input
              type="text"
              required
              list="coord-fac-list"
              value={facilityName}
              onChange={(e) => setFacilityName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <datalist id="coord-fac-list">
              {DEMO_FACILITIES.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Facility Location *</label>
            <input
              type="text"
              required
              value={facilityLocation}
              onChange={(e) => setFacilityLocation(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {listingType === 'Surplus' ? 'Expiry / Valid Until' : 'Needed By'}
            </label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
            >
              <Plus className="w-4 h-4" />
              <span>Post {listingType}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Potential Matches Panel */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Identified Potential Matches (Surplus → Shortage)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Automatically pairs open surplus listings with open shortage requests for the same resource across different facilities.
          </p>
        </div>
        <div className="divide-y divide-slate-200">
          {potentialMatches.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No active cross-facility surplus/shortage matches found. Post matching surplus and shortage listings above to test matching.
            </div>
          ) : (
            potentialMatches.map((m) => (
              <div
                key={`${m.surplus.id}-${m.shortage.id}`}
                className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-slate-50"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {m.shortage.resourceName}
                    </span>
                    <SemanticStatusText tone="nominal" label={m.scoreLabel} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span>
                      <strong>From:</strong> {m.surplus.facilityName} ({m.surplus.facilityLocation}) · {m.surplus.quantity} {m.surplus.unit} surplus
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-teal-700" />
                    <span>
                      <strong>To:</strong> {m.shortage.facilityName} ({m.shortage.facilityLocation}) · {m.shortage.quantity} {m.shortage.unit} needed
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleProposeTransfer(m)}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap shrink-0"
                >
                  Create Transfer Request ({m.matchQty} {m.shortage.unit})
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Surplus & Shortage Side-by-Side Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Surplus Resource Listings</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2 px-4 font-semibold">Resource</th>
                  <th className="py-2 px-3 font-semibold">Facility</th>
                  <th className="py-2 px-3 font-semibold text-right">Available</th>
                  <th className="py-2 px-3 font-semibold">Status</th>
                  <th className="py-2 px-4 font-semibold">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums">
                {surpluses.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{s.resourceName}</td>
                    <td className="py-2.5 px-3 text-slate-700">
                      <div>{s.facilityName}</div>
                      <div className="text-slate-500">{s.facilityLocation}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold">
                      {s.quantity} {s.unit}
                    </td>
                    <td className="py-2.5 px-3">
                      <SemanticStatusText
                        tone={s.status === 'Open' ? 'nominal' : 'neutral'}
                        label={s.status}
                      />
                    </td>
                    <td className="py-2.5 px-4">
                      <DataSourceTag source={s.dataSource} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Shortage Listings</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2 px-4 font-semibold">Resource</th>
                  <th className="py-2 px-3 font-semibold">Facility</th>
                  <th className="py-2 px-3 font-semibold text-right">Needed</th>
                  <th className="py-2 px-3 font-semibold">Status</th>
                  <th className="py-2 px-4 font-semibold">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums">
                {shortages.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{s.resourceName}</td>
                    <td className="py-2.5 px-3 text-slate-700">
                      <div>{s.facilityName}</div>
                      <div className="text-slate-500">{s.facilityLocation}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold">
                      {s.quantity} {s.unit}
                    </td>
                    <td className="py-2.5 px-3">
                      <SemanticStatusText
                        tone={s.status === 'Open' ? 'warning' : 'neutral'}
                        label={s.status}
                      />
                    </td>
                    <td className="py-2.5 px-4">
                      <DataSourceTag source={s.dataSource} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Transfer Requests & Human Approval Register */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Transfer Request Register & Approval Workflow
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Date</th>
                <th className="py-2.5 px-3 font-semibold">Resource</th>
                <th className="py-2.5 px-3 font-semibold">Route</th>
                <th className="py-2.5 px-3 font-semibold text-right">Quantity</th>
                <th className="py-2.5 px-3 font-semibold">Approval Status</th>
                <th className="py-2.5 px-3 font-semibold">Authorised By</th>
                <th className="py-2.5 px-3 font-semibold">Source</th>
                <th className="py-2.5 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {operational.transferRequests.map((trf) => (
                <tr key={trf.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono whitespace-nowrap">{trf.requestedDate}</td>
                  <td className="py-3 px-3 font-semibold text-slate-900">{trf.resourceName}</td>
                  <td className="py-3 px-3 text-slate-700">
                    {trf.fromFacility} → {trf.toFacility}
                  </td>
                  <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                    {trf.requestedQuantity} {trf.unit}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <SemanticStatusText
                      tone={
                        trf.approvalStatus === 'Awaiting Human Approval'
                          ? 'warning'
                          : trf.approvalStatus === 'Rejected'
                          ? 'critical'
                          : 'nominal'
                      }
                      label={trf.approvalStatus}
                    />
                  </td>
                  <td className="py-3 px-3 text-slate-700">
                    {trf.authorisedBy || 'Pending human sign-off'}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <DataSourceTag source={trf.dataSource} />
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {trf.approvalStatus === 'Awaiting Human Approval' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setApprovalModal(trf);
                          setAuthorisedBy('');
                          setReviewNotes(trf.reviewNotes);
                          setApprovalError(null);
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded"
                      >
                        Authorise Transfer
                      </button>
                    ) : (
                      <span className="text-slate-400">Closed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transfer Authorisation Modal */}
      {approvalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                Authorise Inter-Facility Transfer
              </h3>
              <button
                type="button"
                onClick={() => setApprovalModal(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs text-slate-700">
              <div className="font-semibold text-sm text-slate-900">
                {approvalModal.resourceName} ({approvalModal.requestedQuantity} {approvalModal.unit})
              </div>
              <div>
                <strong>Route:</strong> {approvalModal.fromFacility} → {approvalModal.toFacility}
              </div>
              {approvalError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800">
                  {approvalError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Authorised Personnel Name & Role *
                </label>
                <input
                  type="text"
                  value={authorisedBy}
                  onChange={(e) => setAuthorisedBy(e.target.value)}
                  placeholder="e.g. M. Thorne, Regional Logistics Coordinator"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Review Notes
                </label>
                <input
                  type="text"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleApprovalAction('reject')}
                  className="px-3.5 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md"
                >
                  Reject Transfer
                </button>
                <button
                  type="button"
                  onClick={() => handleApprovalAction('approve')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Approve Transfer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
