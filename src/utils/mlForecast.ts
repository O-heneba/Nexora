export interface MlForecastPoint {
  label: string;
  unit: string;
  forecast: number;
  current: number;
  change: number;
  confidence: number;
  direction: 'up' | 'down' | 'stable';
  sufficientData: boolean;
}

export interface LinearRegressionResult {
  forecast: number;
  confidence: number;
  direction: 'up' | 'down' | 'stable';
  sufficientData: boolean;
  change: number;
}

export function linearRegressionForecast(
  values: Array<number | null>,
  horizon = 1
): LinearRegressionResult {
  const indexed = values
    .map((value, index) => ({ value, index }))
    .filter((point): point is { value: number; index: number } =>
      point.value !== null
    );

  if (indexed.length < 3) {
    const current = indexed.at(-1)?.value ?? 0;
    return {
      forecast: current,
      confidence: 0,
      direction: 'stable',
      sufficientData: false,
      change: 0,
    };
  }

  const xMean =
    indexed.reduce((sum, point) => sum + point.index, 0) / indexed.length;
  const yMean =
    indexed.reduce((sum, point) => sum + point.value, 0) / indexed.length;

  let covariance = 0;
  let variance = 0;
  indexed.forEach((point) => {
    covariance += (point.index - xMean) * (point.value - yMean);
    variance += (point.index - xMean) ** 2;
  });

  const slope = variance === 0 ? 0 : covariance / variance;
  const intercept = yMean - slope * xMean;
  const nextX = (indexed.at(-1)?.index ?? 0) + horizon;
  const forecast = intercept + slope * nextX;

  const predictions = indexed.map((point) => intercept + slope * point.index);
  const residualSum = indexed.reduce(
    (sum, point, i) =>
      sum + (point.value - predictions[i]) ** 2,
    0
  );
  const totalSum = indexed.reduce(
    (sum, point) => sum + (point.value - yMean) ** 2,
    0
  );
  const rSquared =
    totalSum === 0 ? 1 : Math.max(0, Math.min(1, 1 - residualSum / totalSum));
  const confidence = Math.round(rSquared * 100);
  const current = indexed.at(-1)?.value ?? forecast;
  const change = forecast - current;
  const direction =
    Math.abs(change) < 0.05 ? 'stable' : change > 0 ? 'up' : 'down';

  return {
    forecast,
    confidence,
    direction,
    sufficientData: true,
    change,
  };
}
