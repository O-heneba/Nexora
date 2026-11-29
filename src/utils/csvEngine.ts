import Papa from 'papaparse';
import {
  CsvTableKey,
  JoinedHealthRecord,
  OrganiserDatasetState,
  PandemicPhase,
  RawCsvTables,
  UploadedCsvMeta,
} from '../types/nexora';

export const EXPECTED_CSV_FILES: Array<{
  key: CsvTableKey;
  filename: string;
  description: string;
  expectedColumns: string[];
}> = [
  {
    key: 'country',
    filename: 'country.csv',
    description: 'Country dimension table (ID, country name, ISO code, region, income group).',
    expectedColumns: ['country_id', 'country_name', 'iso_code', 'region', 'income_group'],
  },
  {
    key: 'date',
    filename: 'date.csv',
    description: 'Time period dimension table (date ID, year, quarter, period label).',
    expectedColumns: ['date_id', 'year', 'quarter', 'period'],
  },
  {
    key: 'fact_health_performance',
    filename: 'fact_health_performance.csv',
    description: 'Core performance metrics (ICU occupancy, ED 4-hour performance, elective wait, ALOS).',
    expectedColumns: [
      'country_id',
      'date_id',
      'icu_occupancy_pct',
      'ed_4hr_performance_pct',
      'elective_wait_days',
      'avg_length_of_stay_days',
    ],
  },
  {
    key: 'health_system',
    filename: 'health_system.csv',
    description: 'Regional health-system dimension (system ID, country, region type, population, hospitals).',
    expectedColumns: ['health_system_id', 'country_id'],
  },
  {
    key: 'workforce',
    filename: 'workforce.csv',
    description: 'Clinical workforce metrics (doctors/1,000, nurses/1,000, vacancy rate, burnout index).',
    expectedColumns: [
      'country_id',
      'date_id',
      'doctors_per_1000',
      'nurses_per_1000',
      'vacancy_rate_pct',
      'burnout_index',
    ],
  },
];

const COLUMN_ALIASES: Record<string, string[]> = {
  country_id: ['country_id', 'countryid', 'country_key', 'cid', 'id_country'],
  country_name: ['country_name', 'country', 'name', 'nation', 'countryname', 'location'],
  iso_code: ['iso_code', 'iso', 'iso3', 'country_code', 'code'],
  region: ['region', 'who_region', 'continent', 'subregion'],
  income_group: ['income_group', 'income', 'income_level', 'world_bank_income'],
  date_id: ['date_id', 'dateid', 'date_key', 'time_id', 'period_id', 'did'],
  year: ['year', 'yr', 'calendar_year'],
  quarter: ['quarter', 'qtr', 'q', 'quarter_num', 'quarter_number'],
  period: ['period', 'period_label', 'year_quarter', 'date', 'quarter_label'],
  health_system_id: ['health_system_id', 'system_id', 'hs_id'],
  workforce_id: ['workforce_id', 'wf_id'],
  spending_per_capita: [
    'spending_per_capita',
    'healthcare_spending_per_capita',
    'health_spending_per_capita',
    'health_spend_per_capita_usd',
    'health_expenditure_per_capita',
    'spending_usd',
    'expenditure_per_capita',
    'per_capita_spending',
  ],
  beds_per_1000: [
    'beds_per_1000',
    'hospital_beds_per_1000',
    'beds_per_1000_people',
    'hospital_beds',
    'beds_per_thousand',
  ],
  icu_occupancy_pct: [
    'icu_occupancy_pct',
    'icu_occupancy',
    'icu_occupancy_percentage',
    'icu_occupancy_rate',
    'icu_utilization',
    'icu_bed_occupancy',
  ],
  ed_4hr_performance_pct: [
    'ed_4hr_performance_pct',
    'ed_4hr_performance',
    'ed_4hr_pct',
    'ed_4h_performance',
    'ed_four_hour_performance',
    'emergency_4hr_performance',
    'ed_performance_pct',
    'ed_4_hour_performance',
    'ae_4hr_performance',
  ],
  elective_wait_days: [
    'elective_wait_days',
    'elective_waiting_time',
    'elective_waiting_days',
    'waiting_time_days',
    'waiting_time',
    'elective_wait_time',
    'median_wait_days',
    'elective_wait_weeks',
  ],
  avg_length_of_stay_days: [
    'avg_length_of_stay_days',
    'avg_length_of_stay',
    'average_length_of_stay',
    'alos',
    'length_of_stay',
    'alos_days',
  ],
  doctors_per_1000: [
    'doctors_per_1000',
    'physicians_per_1000',
    'doctors_per_1000_people',
    'doctors',
  ],
  nurses_per_1000: [
    'nurses_per_1000',
    'nurses_per_1000_people',
    'nursing_staff_per_1000',
    'nurses',
  ],
  vacancy_rate_pct: [
    'vacancy_rate_pct',
    'vacancy_rate',
    'workforce_vacancy_rate',
    'staff_vacancy_rate',
    'vacancies_pct',
  ],
  burnout_index: [
    'burnout_index',
    'workforce_burnout_index',
    'staff_burnout_index',
    'burnout_score',
    'burnout',
  ],
};

export function normalizeHeaderName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\(%\)|percentage|percent/g, 'pct')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function detectTableKeyFromFilename(fileName: string): CsvTableKey | null {
  const lower = fileName.toLowerCase();
  if (lower.includes('fact') || lower.includes('performance')) return 'fact_health_performance';
  if (lower.includes('country') || lower.includes('countries')) return 'country';
  if (lower.includes('date') || lower.includes('calendar') || lower.includes('time')) return 'date';
  if (lower.includes('health_system') || lower.includes('system')) return 'health_system';
  if (lower.includes('workforce') || lower.includes('staff')) return 'workforce';
  return null;
}

export function detectTableKeyFromHeaders(headers: string[]): CsvTableKey | null {
  const norm = new Set(headers.map(normalizeHeaderName));
  if (
    norm.has('icu_occupancy') ||
    norm.has('icu_occupancy_pct') ||
    norm.has('ed_4hr_performance') ||
    norm.has('elective_waiting_time')
  ) {
    return 'fact_health_performance';
  }
  if (norm.has('doctors_per_1000') || norm.has('nurses_per_1000') || norm.has('burnout_index')) {
    return 'workforce';
  }
  if (norm.has('spending_per_capita') || norm.has('beds_per_1000') || norm.has('hospital_beds_per_1000')) {
    return 'health_system';
  }
  if ((norm.has('year') && norm.has('quarter')) || norm.has('date_id')) {
    return 'date';
  }
  if (norm.has('country_name') || norm.has('iso_code')) {
    return 'country';
  }
  return null;
}

export function autoMapColumns(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const normalizedPairs = headers.map((h) => ({ raw: h, norm: normalizeHeaderName(h) }));

  for (const [canonical, aliases] of Object.entries(COLUMN_ALIASES)) {
    const exact = normalizedPairs.find((p) => p.norm === canonical || aliases.includes(p.norm));
    if (exact) {
      mapping[canonical] = exact.raw;
      continue;
    }
    const partial = normalizedPairs.find((p) =>
      aliases.some((alias) => p.norm.includes(alias) || alias.includes(p.norm))
    );
    if (partial) {
      mapping[canonical] = partial.raw;
    }
  }
  return mapping;
}

function parseNumeric(value: string | undefined): number | null {
  if (value === undefined || value === null) return null;
  const cleaned = String(value).replace(/[$,%\s,]/g, '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'na' || cleaned.toLowerCase() === 'null' || cleaned === '-') {
    return null;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseQuarter(rawQuarter: string | undefined, rawPeriod: string | undefined): number | null {
  if (rawQuarter) {
    const m = String(rawQuarter).match(/([1-4])/);
    if (m) return Number(m[1]);
  }
  if (rawPeriod) {
    const m = String(rawPeriod).match(/q\s*([1-4])/i);
    if (m) return Number(m[1]);
    const dateMatch = String(rawPeriod).match(/^\d{4}-(\d{2})/);
    if (dateMatch) {
      const month = Number(dateMatch[1]);
      if (month >= 1 && month <= 12) return Math.ceil(month / 3);
    }
  }
  return null;
}

function parseYear(rawYear: string | undefined, rawPeriod: string | undefined): number | null {
  if (rawYear) {
    const m = String(rawYear).match(/(19\d{2}|20\d{2})/);
    if (m) return Number(m[1]);
  }
  if (rawPeriod) {
    const m = String(rawPeriod).match(/(19\d{2}|20\d{2})/);
    if (m) return Number(m[1]);
  }
  return null;
}

export function classifyPandemicPhase(
  year: number | null,
  quarter: number | null,
  explicitPhase?: string
): PandemicPhase {
  if (explicitPhase) {
    const lower = explicitPhase.toLowerCase();
    if (lower.includes('pre')) return 'Pre-pandemic';
    if (lower.includes('acute')) return 'Acute pandemic';
    if (lower.includes('post')) return 'Post-pandemic';
    if (lower.includes('recover')) return 'Recovery';
  }
  if (year === null) return 'Outside defined range';
  const q = quarter ?? 1;
  const code = year * 10 + q;
  // Pre-pandemic: 2018 Q1–2020 Q1
  if (code >= 20181 && code <= 20201) return 'Pre-pandemic';
  // Acute pandemic: 2020 Q2–2021 Q3
  if (code >= 20202 && code <= 20213) return 'Acute pandemic';
  // Recovery: 2021 Q4–2022 Q4
  if (code >= 20214 && code <= 20224) return 'Recovery';
  // Post-pandemic: 2023 Q1–2024 Q4
  if (code >= 20231 && code <= 20244) return 'Post-pandemic';
  return 'Outside defined range';
}

export async function parseCsvFile(
  file: File
): Promise<{ headers: string[]; rows: Record<string, string>[] }> {
  return parseCsvText(await file.text());
}

function parseCsvText(
  text: string
): Promise<{ headers: string[]; rows: Record<string, string>[] }> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
      complete: (results) => {
        if (results.errors && results.errors.length > 0 && results.data.length === 0) {
          reject(new Error(results.errors[0].message));
          return;
        }
        const headers = results.meta.fields ?? [];
        resolve({ headers, rows: results.data });
      },
      error: (err: Error) => reject(err),
    });
  });
}

export async function loadBundledHealthDataset(): Promise<OrganiserDatasetState> {
  const rawTables: Partial<RawCsvTables> = {};
  const filesMeta: Partial<Record<CsvTableKey, UploadedCsvMeta>> = {};
  const baseUrl = `${import.meta.env.BASE_URL}data/base-health-system`;

  await Promise.all(
    EXPECTED_CSV_FILES.map(async (spec) => {
      const response = await fetch(`${baseUrl}/${spec.filename}`);
      if (!response.ok) {
        throw new Error(
          `Could not load built-in dataset file "${spec.filename}" (${response.status} ${response.statusText}).`
        );
      }

      const { headers, rows } = await parseCsvText(await response.text());
      if (rows.length === 0) {
        throw new Error(`Built-in dataset file "${spec.filename}" has no data rows.`);
      }

      rawTables[spec.key] = rows;
      filesMeta[spec.key] = {
        key: spec.key,
        fileName: spec.filename,
        rowCount: rows.length,
        headers,
        mappedColumns: autoMapColumns(headers),
        uploadedAt: new Date().toISOString(),
        source: 'bundled',
      };
    })
  );

  return buildJoinedHealthDataset(rawTables, filesMeta, 'bundled_synthetic');
}

function getField(
  row: Record<string, string>,
  mapping: Record<string, string>,
  canonical: string
): string | undefined {
  const mappedKey = mapping[canonical];
  if (mappedKey && row[mappedKey] !== undefined) return row[mappedKey];
  if (row[canonical] !== undefined) return row[canonical];
  // Fallback direct alias search on row keys
  const aliases = COLUMN_ALIASES[canonical] ?? [canonical];
  for (const key of Object.keys(row)) {
    const norm = normalizeHeaderName(key);
    if (norm === canonical || aliases.includes(norm)) {
      return row[key];
    }
  }
  return undefined;
}

export function buildJoinedHealthDataset(
  rawTables: Partial<RawCsvTables>,
  filesMeta: Partial<Record<CsvTableKey, UploadedCsvMeta>>,
  origin: 'organiser' | 'bundled_synthetic' | 'mixed' | 'synthetic_preview' = 'organiser'
): OrganiserDatasetState {
  const warnings: string[] = [];

  const countryRows = rawTables.country ?? [];
  const dateRows = rawTables.date ?? [];
  const factRows = rawTables.fact_health_performance ?? [];
  const hsRows = rawTables.health_system ?? [];
  const wfRows = rawTables.workforce ?? [];

  const cMap = filesMeta.country?.mappedColumns ?? {};
  const dMap = filesMeta.date?.mappedColumns ?? {};
  const fMap = filesMeta.fact_health_performance?.mappedColumns ?? {};
  const hsMap = filesMeta.health_system?.mappedColumns ?? {};
  const wfMap = filesMeta.workforce?.mappedColumns ?? {};

  // Build Country Lookup
  const countryById = new Map<string, Record<string, string>>();
  const countryByIso = new Map<string, Record<string, string>>();
  const countryByName = new Map<string, Record<string, string>>();

  for (const row of countryRows) {
    const cid = getField(row, cMap, 'country_id')?.trim();
    const iso = getField(row, cMap, 'iso_code')?.trim();
    const cname = getField(row, cMap, 'country_name')?.trim();
    if (cid) countryById.set(cid.toLowerCase(), row);
    if (iso) countryByIso.set(iso.toLowerCase(), row);
    if (cname) countryByName.set(cname.toLowerCase(), row);
  }

  // Build Date Lookup
  const dateById = new Map<string, Record<string, string>>();
  const dateByPeriod = new Map<string, Record<string, string>>();
  for (const row of dateRows) {
    const did = getField(row, dMap, 'date_id')?.trim();
    const period = getField(row, dMap, 'period')?.trim();
    const year = parseYear(getField(row, dMap, 'year'), period);
    const quarter = parseQuarter(getField(row, dMap, 'quarter'), period);
    if (did) dateById.set(did.toLowerCase(), row);
    if (period) dateByPeriod.set(period.toLowerCase(), row);
    if (year && quarter) {
      dateByPeriod.set(`${year}-q${quarter}`, row);
      dateByPeriod.set(`${year} q${quarter}`, row);
    }
  }

  // Build Health System Lookup (keyed by health_system_id, country_id|date_id, or country_id)
  const hsById = new Map<string, Record<string, string>>();
  const hsByCountryDate = new Map<string, Record<string, string>>();
  const hsByCountry = new Map<string, Record<string, string>>();
  for (const row of hsRows) {
    const hsid = getField(row, hsMap, 'health_system_id')?.trim();
    const cid = (getField(row, hsMap, 'country_id') ?? getField(row, hsMap, 'country_name'))?.trim().toLowerCase();
    const did = (getField(row, hsMap, 'date_id') ?? getField(row, hsMap, 'period'))?.trim().toLowerCase();
    if (hsid) hsById.set(hsid.toLowerCase(), row);
    if (cid && did) hsByCountryDate.set(`${cid}__${did}`, row);
    if (cid && !hsByCountry.has(cid)) hsByCountry.set(cid, row);
  }

  // Build Workforce Lookup
  const wfById = new Map<string, Record<string, string>>();
  const wfByCountryDate = new Map<string, Record<string, string>>();
  const wfByCountry = new Map<string, Record<string, string>>();
  const wfBySystemDate = new Map<string, Record<string, string>>();
  const workforceUsesSystemIds = wfRows.some((row) =>
    Boolean(getField(row, wfMap, 'health_system_id')?.trim())
  );
  for (const row of wfRows) {
    const wfid = getField(row, wfMap, 'workforce_id')?.trim();
    const hsid = getField(row, wfMap, 'health_system_id')?.trim().toLowerCase();
    const cid = (getField(row, wfMap, 'country_id') ?? getField(row, wfMap, 'country_name'))?.trim().toLowerCase();
    const did = (getField(row, wfMap, 'date_id') ?? getField(row, wfMap, 'period'))?.trim().toLowerCase();
    if (wfid) wfById.set(wfid.toLowerCase(), row);
    if (hsid && did) wfBySystemDate.set(`${hsid}__${did}`, row);
    if (cid && did) wfByCountryDate.set(`${cid}__${did}`, row);
    if (cid && !wfByCountry.has(cid)) wfByCountry.set(cid, row);
  }

  const missingFiles = EXPECTED_CSV_FILES.filter((f) => !rawTables[f.key]?.length).map(
    (f) => f.filename
  );
  if (missingFiles.length > 0) {
    warnings.push(
      `Companion files not yet uploaded: ${missingFiles.join(', ')}. Available indicators are joined from uploaded files only.`
    );
  }

  const records: JoinedHealthRecord[] = [];

  // Primary iteration over fact_health_performance if present; otherwise synthesize from health_system/workforce
  const sourceRows =
    factRows.length > 0
      ? factRows
      : hsRows.length > 0
      ? hsRows
      : wfRows;

  const sourceMap =
    factRows.length > 0 ? fMap : hsRows.length > 0 ? hsMap : wfMap;

  sourceRows.forEach((row, idx) => {
    const rawCid =
      getField(row, sourceMap, 'country_id')?.trim() ??
      getField(row, sourceMap, 'iso_code')?.trim() ??
      getField(row, sourceMap, 'country_name')?.trim() ??
      `row-${idx + 1}`;
    const cidKey = rawCid.toLowerCase();

    const cRow =
      countryById.get(cidKey) ??
      countryByIso.get(cidKey) ??
      countryByName.get(cidKey);

    const countryName =
      (cRow ? getField(cRow, cMap, 'country_name') : undefined)?.trim() ??
      getField(row, sourceMap, 'country_name')?.trim() ??
      rawCid;
    const isoCode =
      (cRow ? getField(cRow, cMap, 'iso_code') : undefined)?.trim() ??
      getField(row, sourceMap, 'iso_code')?.trim() ??
      rawCid.toUpperCase().slice(0, 3);
    const region =
      (cRow ? getField(cRow, cMap, 'region') : undefined)?.trim() ?? 'Unspecified';
    const incomeGroup =
      (cRow ? getField(cRow, cMap, 'income_group') : undefined)?.trim() ?? 'Unspecified';

    const rawDid =
      getField(row, sourceMap, 'date_id')?.trim() ??
      getField(row, sourceMap, 'period')?.trim() ??
      '';
    const didKey = rawDid.toLowerCase();
    const dRow = dateById.get(didKey) ?? dateByPeriod.get(didKey);

    const periodRaw =
      (dRow ? getField(dRow, dMap, 'period') : undefined) ??
      getField(row, sourceMap, 'period') ??
      rawDid;
    const year = parseYear(
      (dRow ? getField(dRow, dMap, 'year') : undefined) ?? getField(row, sourceMap, 'year'),
      periodRaw
    );
    const quarter = parseQuarter(
      (dRow ? getField(dRow, dMap, 'quarter') : undefined) ?? getField(row, sourceMap, 'quarter'),
      periodRaw
    );

    const periodLabel =
      year && quarter
        ? `${year} Q${quarter}`
        : periodRaw || (year ? String(year) : `Period ${idx + 1}`);
    const sortOrder = (year ?? 0) * 10 + (quarter ?? 0);

    const explicitPhase = dRow
      ? dRow['pandemic_phase'] ?? dRow['phase'] ?? dRow['period_group']
      : row['pandemic_phase'];
    const pandemicPhase = classifyPandemicPhase(year, quarter, explicitPhase);

    // Match Health System row
    const hsid = getField(row, sourceMap, 'health_system_id')?.trim().toLowerCase();
    const hsRow =
      (hsid ? hsById.get(hsid) : undefined) ??
      hsByCountryDate.get(`${cidKey}__${didKey}`) ??
      hsByCountryDate.get(`${countryName.toLowerCase()}__${didKey}`) ??
      (year && quarter ? hsByCountryDate.get(`${cidKey}__${year}-q${quarter}`) : undefined) ??
      hsByCountry.get(cidKey) ??
      hsByCountry.get(countryName.toLowerCase());

    // Match Workforce row
    const wfid = getField(row, sourceMap, 'workforce_id')?.trim().toLowerCase();
    const wfRow =
      (wfid ? wfById.get(wfid) : undefined) ??
      (hsid ? wfBySystemDate.get(`${hsid}__${didKey}`) : undefined) ??
      (!workforceUsesSystemIds
        ? wfByCountryDate.get(`${cidKey}__${didKey}`) ??
          wfByCountryDate.get(`${countryName.toLowerCase()}__${didKey}`) ??
          (year && quarter ? wfByCountryDate.get(`${cidKey}__${year}-q${quarter}`) : undefined) ??
          wfByCountry.get(cidKey) ??
          wfByCountry.get(countryName.toLowerCase())
        : undefined);

    const spendingPerCapita =
      parseNumeric(getField(row, sourceMap, 'spending_per_capita')) ??
      (hsRow ? parseNumeric(getField(hsRow, hsMap, 'spending_per_capita')) : null);

    const bedsPer1000 =
      parseNumeric(getField(row, sourceMap, 'beds_per_1000')) ??
      (hsRow ? parseNumeric(getField(hsRow, hsMap, 'beds_per_1000')) : null);

    const icuOccupancyPct = parseNumeric(getField(row, sourceMap, 'icu_occupancy_pct'));
    const ed4hrPerformancePct = parseNumeric(
      getField(row, sourceMap, 'ed_4hr_performance_pct')
    );
    const electiveWaitColumn =
      fMap.elective_wait_days ??
      Object.keys(row).find((key) =>
        COLUMN_ALIASES.elective_wait_days.includes(normalizeHeaderName(key))
      );
    const electiveWaitValue = parseNumeric(getField(row, sourceMap, 'elective_wait_days'));
    const electiveWaitDays =
      electiveWaitValue === null
        ? null
        : normalizeHeaderName(electiveWaitColumn ?? '').includes('week')
          ? electiveWaitValue * 7
          : electiveWaitValue;
    const avgLengthOfStayDays = parseNumeric(
      getField(row, sourceMap, 'avg_length_of_stay_days')
    );

    const doctorsPer1000 =
      parseNumeric(getField(row, sourceMap, 'doctors_per_1000')) ??
      (wfRow ? parseNumeric(getField(wfRow, wfMap, 'doctors_per_1000')) : null);
    const nursesPer1000 =
      parseNumeric(getField(row, sourceMap, 'nurses_per_1000')) ??
      (wfRow ? parseNumeric(getField(wfRow, wfMap, 'nurses_per_1000')) : null);
    const vacancyRatePct =
      parseNumeric(getField(row, sourceMap, 'vacancy_rate_pct')) ??
      (wfRow ? parseNumeric(getField(wfRow, wfMap, 'vacancy_rate_pct')) : null);
    const burnoutIndex =
      parseNumeric(getField(row, sourceMap, 'burnout_index')) ??
      (wfRow ? parseNumeric(getField(wfRow, wfMap, 'burnout_index')) : null);

    records.push({
      id: `${rawCid}-${rawDid || idx}-${hsid ?? idx}`,
      countryId: rawCid,
      countryName,
      isoCode,
      region,
      incomeGroup,
      dateId: rawDid,
      year,
      quarter,
      periodLabel,
      sortOrder,
      pandemicPhase,
      spendingPerCapita,
      bedsPer1000,
      icuOccupancyPct,
      ed4hrPerformancePct,
      electiveWaitDays,
      avgLengthOfStayDays,
      doctorsPer1000,
      nursesPer1000,
      vacancyRatePct,
      burnoutIndex,
    });
  });

  records.sort((a, b) => a.sortOrder - b.sortOrder || a.countryName.localeCompare(b.countryName));

  return {
    origin,
    files: filesMeta,
    rawTables,
    records,
    warnings,
    lastUpdatedAt: new Date().toISOString(),
  };
}
