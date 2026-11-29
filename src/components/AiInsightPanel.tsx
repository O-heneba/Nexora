import React from 'react';
import { AlertTriangle, BrainCircuit, Lightbulb, ShieldCheck } from 'lucide-react';
import { MlForecastPoint } from '../utils/mlForecast';
import { formatNumber } from '../utils/statistics';

interface Props {
  title: string;
  scopeLabel: string;
  forecasts: MlForecastPoint[];
  summary: string;
  factors: string[];
  recommendedActions: string[];
  sourceLabel: string;
  limitations: string[];
}

export const AiInsightPanel: React.FC<Props> = ({
  title,
  scopeLabel,
  forecasts,
  summary,
  factors,
  recommendedActions,
  sourceLabel,
  limitations,
}) => {
  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-teal-50 text-teal-700 flex items-center justify-center">
            <BrainCircuit className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500">{scopeLabel}</p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-medium">
          Prototype ML + Explainable Summary
        </span>
      </div>

      <div className="p-5 grid grid-cols-1 xl:grid-cols-[1.1fr_0.9fr] gap-5">
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {forecasts.map((forecast) => (
              <div key={forecast.label} className="border border-slate-200 rounded-lg p-3">
                <div className="text-[11px] text-slate-500">{forecast.label}</div>
                <div className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
                  {forecast.sufficientData
                    ? `${formatNumber(forecast.forecast, forecast.unit === 'd' ? 1 : 1)}${forecast.unit}`
                    : 'Insufficient'}
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                  <span className={
                    forecast.direction === 'up'
                      ? 'text-red-700'
                      : forecast.direction === 'down'
                        ? 'text-teal-700'
                        : 'text-slate-500'
                  }>
                    {forecast.sufficientData
                      ? `${forecast.change >= 0 ? '+' : ''}${formatNumber(forecast.change, 1)}${forecast.unit}`
                      : 'Need 3+ observations'}
                  </span>
                  {forecast.sufficientData && (
                    <span className="text-slate-500">
                      Confidence {forecast.confidence}%
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Lightbulb className="w-4 h-4 text-amber-600" />
              Explainable AI summary
            </div>
            <p className="mt-2 text-xs text-slate-700 leading-relaxed">{summary}</p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <h4 className="text-xs font-semibold text-slate-900">Key contributing factors</h4>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
              {factors.map((factor) => (
                <li key={factor} className="flex gap-2">
                  <span className="text-teal-700">•</span>
                  <span>{factor}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-semibold text-slate-900">Suggested human-review actions</h4>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
              {recommendedActions.map((action) => (
                <li key={action} className="flex gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                  <span>{action}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="px-5 py-3 border-t border-slate-200 bg-amber-50/60 flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-[11px] text-slate-600 leading-relaxed">
          <strong className="text-slate-800">{sourceLabel}</strong>
          {limitations.length > 0 && (
            <span> Limitations: {limitations.join(' ')}</span>
          )}
        </div>
      </div>
    </div>
  );
};
