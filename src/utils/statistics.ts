export interface SummaryStats {
  count: number;
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  stdDev: number | null;
}

export function computeSummaryStats(values: Array<number | null | undefined>): SummaryStats {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) {
    return { count: 0, mean: null, median: null, min: null, max: null, stdDev: null };
  }
  const sorted = [...valid].sort((a, b) => a - b);
  const sum = valid.reduce((acc, v) => acc + v, 0);
  const mean = sum / valid.length;
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const variance =
    valid.length > 1
      ? valid.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (valid.length - 1)
      : 0;
  return {
    count: valid.length,
    mean,
    median,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    stdDev: Math.sqrt(variance),
  };
}

export interface RegressionAnalysis {
  n: number;
  pearsonR: number | null;
  rSquared: number | null;
  slope: number | null;
  intercept: number | null;
  strengthLabel: string;
  directionLabel: string;
}

export function computeLinearRegression(
  points: Array<{ x: number; y: number }>
): RegressionAnalysis {
  const valid = points.filter(
    (p) => Number.isFinite(p.x) && Number.isFinite(p.y)
  );
  const n = valid.length;
  if (n < 3) {
    return {
      n,
      pearsonR: null,
      rSquared: null,
      slope: null,
      intercept: null,
      strengthLabel: 'Insufficient sample size (need at least 3 paired observations)',
      directionLabel: 'Not computed',
    };
  }

  const meanX = valid.reduce((s, p) => s + p.x, 0) / n;
  const meanY = valid.reduce((s, p) => s + p.y, 0) / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (const p of valid) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  if (denX === 0 || denY === 0) {
    return {
      n,
      pearsonR: null,
      rSquared: null,
      slope: null,
      intercept: null,
      strengthLabel: 'Zero variance in one variable',
      directionLabel: 'Undefined',
    };
  }

  const r = num / Math.sqrt(denX * denY);
  const slope = num / denX;
  const intercept = meanY - slope * meanX;
  const absR = Math.abs(r);

  let strengthLabel = 'Very weak linear association';
  if (absR >= 0.7) strengthLabel = 'Strong linear association';
  else if (absR >= 0.45) strengthLabel = 'Moderate linear association';
  else if (absR >= 0.25) strengthLabel = 'Weak linear association';

  const directionLabel = r > 0.05 ? 'Positive' : r < -0.05 ? 'Negative' : 'Near zero';

  return {
    n,
    pearsonR: r,
    rSquared: r * r,
    slope,
    intercept,
    strengthLabel,
    directionLabel,
  };
}

export function formatNumber(
  value: number | null | undefined,
  decimals = 1,
  fallback = '—'
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCurrency(
  value: number | null | undefined,
  decimals = 0,
  fallback = '—'
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): void {
  const escapeCell = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
