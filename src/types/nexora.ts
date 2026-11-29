export type ModuleId =
  | 'overview'
  | 'global-health'
  | 'capacity-strain'
  | 'pandemic-recovery'
  | 'resource-efficiency'
  | 'research-model-lab'
  | 'medicine-inventory'
  | 'procurement'
  | 'clinical-waste'
  | 'water-energy'
  | 'resource-coordination'
  | 'reports'
  | 'settings';

export type DataSourceType =
  | 'organiser'
  | 'bundled_synthetic'
  | 'mixed'
  | 'synthetic_preview'
  | 'demonstration'
  | 'user';

export type PandemicPhase =
  | 'Pre-pandemic'
  | 'Acute pandemic'
  | 'Recovery'
  | 'Post-pandemic'
  | 'Outside defined range';

export type CsvTableKey =
  | 'country'
  | 'date'
  | 'fact_health_performance'
  | 'health_system'
  | 'workforce';

export interface UploadedCsvMeta {
  key: CsvTableKey;
  fileName: string;
  rowCount: number;
  headers: string[];
  mappedColumns: Record<string, string>;
  uploadedAt: string;
  source?: 'bundled' | 'uploaded';
}

export interface RawCsvTables {
  country: Record<string, string>[];
  date: Record<string, string>[];
  fact_health_performance: Record<string, string>[];
  health_system: Record<string, string>[];
  workforce: Record<string, string>[];
}

export interface JoinedHealthRecord {
  id: string;
  countryId: string;
  countryName: string;
  isoCode: string;
  region: string;
  incomeGroup: string;
  dateId: string;
  year: number | null;
  quarter: number | null;
  periodLabel: string;
  sortOrder: number;
  pandemicPhase: PandemicPhase;
  spendingPerCapita: number | null;
  bedsPer1000: number | null;
  icuOccupancyPct: number | null;
  ed4hrPerformancePct: number | null;
  electiveWaitDays: number | null;
  avgLengthOfStayDays: number | null;
  doctorsPer1000: number | null;
  nursesPer1000: number | null;
  vacancyRatePct: number | null;
  burnoutIndex: number | null;
}

export interface OrganiserDatasetState {
  origin: 'organiser' | 'bundled_synthetic' | 'mixed' | 'synthetic_preview';
  files: Partial<Record<CsvTableKey, UploadedCsvMeta>>;
  rawTables: Partial<RawCsvTables>;
  records: JoinedHealthRecord[];
  warnings: string[];
  lastUpdatedAt: string | null;
}

// Section B: Hospital Resource Intelligence

export interface MedicineRecord {
  id: string;
  name: string;
  category: string;
  batchNumber: string;
  availableQuantity: number;
  minStockLevel: number;
  unit: string;
  expiryDate: string; // YYYY-MM-DD
  storageLocation: string;
  supplier: string;
  facility: string;
  unitPrice: number | null;
  avgMonthlyConsumption: number;
  leadTimeDays: number;
  dataSource: 'demonstration' | 'user';
  updatedAt: string;
}

export interface StockTransaction {
  id: string;
  medicineId: string;
  medicineName: string;
  type: 'received' | 'issued';
  quantity: number;
  date: string;
  facility: string;
  note: string;
  dataSource: 'demonstration' | 'user';
}

export type ProcurementStatus =
  | 'Pending Human Review'
  | 'Approved by Authorised Personnel'
  | 'In Transit'
  | 'Delivered'
  | 'Cancelled';

export interface ProcurementRecord {
  id: string;
  medicineId: string;
  medicineName: string;
  facility: string;
  supplier: string;
  quantityOrdered: number;
  unit: string;
  unitPrice: number | null;
  estimatedTotalCost: number | null;
  orderDate: string;
  expectedDeliveryDate: string;
  status: ProcurementStatus;
  reviewedBy: string;
  rationale: string;
  dataSource: 'demonstration' | 'user';
}

export type WasteCategory =
  | 'General healthcare waste'
  | 'Infectious waste'
  | 'Sharps'
  | 'Pharmaceutical waste'
  | 'Recyclable packaging';

export interface ClinicalWasteRecord {
  id: string;
  category: WasteCategory;
  quantity: number;
  unit: 'kg' | 'tonnes' | 'litres';
  dateRecorded: string;
  facility: string;
  disposalMethod: string;
  measurementType: 'Measured' | 'Estimated';
  notes: string;
  dataSource: 'demonstration' | 'user';
}

export interface UtilityRecord {
  id: string;
  resourceType: 'Electricity' | 'Water';
  quantity: number;
  unit: 'kWh' | 'MWh' | 'm³' | 'litres';
  facility: string;
  reportingPeriod: string; // YYYY-MM
  measurementType: 'Metered' | 'Estimated';
  notes: string;
  dataSource: 'demonstration' | 'user';
}

export interface ResourceCoordinationListing {
  id: string;
  listingType: 'Surplus' | 'Shortage';
  resourceName: string;
  category: string;
  quantity: number;
  unit: string;
  facilityName: string;
  facilityLocation: string;
  targetDate: string;
  status: 'Open' | 'Matched' | 'Closed';
  notes: string;
  dataSource: 'demonstration' | 'user';
}

export type TransferApprovalStatus =
  | 'Awaiting Human Approval'
  | 'Approved by Authorised Personnel'
  | 'Rejected'
  | 'Completed';

export interface TransferRequestRecord {
  id: string;
  surplusListingId: string;
  shortageListingId: string;
  resourceName: string;
  fromFacility: string;
  toFacility: string;
  requestedQuantity: number;
  unit: string;
  requestedDate: string;
  approvalStatus: TransferApprovalStatus;
  authorisedBy: string;
  reviewNotes: string;
  dataSource: 'demonstration' | 'user';
}

export interface OperationalDataState {
  medicines: MedicineRecord[];
  transactions: StockTransaction[];
  procurements: ProcurementRecord[];
  wasteLogs: ClinicalWasteRecord[];
  utilityLogs: UtilityRecord[];
  coordinationListings: ResourceCoordinationListing[];
  transferRequests: TransferRequestRecord[];
}
