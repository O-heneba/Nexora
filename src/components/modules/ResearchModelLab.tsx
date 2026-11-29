import React from 'react';
import { AlertTriangle, FlaskConical, Info } from 'lucide-react';
import {
  RESEARCH_MODEL_ASSET_BASE,
  useResearchModelResults,
} from '../../hooks/useResearchModelResults';

const MODEL_FILES = [
  {
    name: 'Python analysis script',
    file: '02_nexora_data_loading_and_cleaning.py',
  },
  {
    name: 'Jupyter notebook',
    file: '02_NEXORA_Data_Loading_and_Cleaning.ipynb',
  },
  { name: 'Model feature list', file: 'nexora_model_features.pkl' },
  { name: 'Trained model file', file: 'nexora_capacity_strain_model.pkl' },
];

export const ResearchModelLab: React.FC = () => {
  const { results, error: loadError } = useResearchModelResults();

  const summaryCards = results
    ? [
        { label: 'Systems in model dataset', value: `${results.dataset.totalSystems}` },
        {
          label: 'High-strain labels',
          value: `${results.dataset.highStrain} / ${results.dataset.totalSystems} (${(
            (results.dataset.highStrain / results.dataset.totalSystems) *
            100
          ).toFixed(1)}%)`,
        },
        { label: 'Test-set accuracy', value: `${results.evaluation.accuracyPct.toFixed(2)}%` },
        {
          label: 'High-strain recall',
          value: `${results.evaluation.highStrainRecallPct}% (${
            results.evaluation.confusionMatrix[1][1]
          } of ${
            results.evaluation.highStrainTestRecords
          })`,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-teal-700" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-slate-900">
                Research &amp; Model Lab
              </h2>
            </div>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              A read-only display of exploratory capacity-strain results loaded
              from a separate research asset. It does not change existing
              dashboards, forecasts, or operational records.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
            Exploratory snapshot
          </span>
        </div>
      </section>

      {loadError && (
        <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {loadError}
        </div>
      )}

      {!results && !loadError && (
        <div role="status" className="rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-600">
          Loading saved model results…
        </div>
      )}

      {results && (
        <>
          <section aria-label="Model evaluation summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((card) => (
              <div key={card.label} className="rounded-lg border border-slate-200 bg-white p-5">
                <p className="text-sm text-slate-500">{card.label}</p>
                <p className="mt-2 text-2xl font-semibold text-slate-900">{card.value}</p>
              </div>
            ))}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-slate-200 bg-white p-6">
              <h3 className="font-semibold text-slate-900">Feature importance in the saved run</h3>
              <p className="mt-1 text-sm text-slate-600">
                Relative contribution reported by the notebook’s Random Forest model;
                these values are not causal effects.
              </p>
              <div className="mt-5 space-y-4">
                {results.features.map((feature) => {
                  const percentage = feature.importance * 100;
                  return (
                    <div key={feature.name}>
                      <div className="mb-1 flex justify-between gap-4 text-sm">
                        <span className="text-slate-700">{feature.name}</span>
                        <span className="font-medium tabular-nums text-slate-900">
                          {percentage.toFixed(2)}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-teal-600"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-6">
              <h3 className="font-semibold text-slate-900">Held-out test results</h3>
              <p className="mt-1 text-sm text-slate-600">
                Stratified 80/20 split: {results.model.testRecords} test systems,
                including {results.evaluation.highStrainTestRecords} labeled high strain.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {results.model.algorithm}, {results.model.trees} trees; scikit-learn{' '}
                {results.model.scikitLearnVersion}.
              </p>
              <div className="mt-5 overflow-x-auto">
                <table className="w-full border-separate border-spacing-0 text-sm">
                  <caption className="sr-only">Confusion matrix: actual versus predicted strain labels</caption>
                  <thead>
                    <tr>
                      <th className="border-b border-slate-200 p-3 text-left font-medium text-slate-500">
                        Actual / predicted
                      </th>
                      <th className="border-b border-slate-200 p-3 text-center font-medium text-slate-700">
                        Not high
                      </th>
                      <th className="border-b border-slate-200 p-3 text-center font-medium text-slate-700">
                        High
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th className="border-b border-slate-100 p-3 text-left font-medium text-slate-700">
                        Not high
                      </th>
                      <td className="border-b border-slate-100 p-3 text-center tabular-nums">
                        {results.evaluation.confusionMatrix[0][0]}
                      </td>
                      <td className="border-b border-slate-100 p-3 text-center tabular-nums">
                        {results.evaluation.confusionMatrix[0][1]}
                      </td>
                    </tr>
                    <tr>
                      <th className="p-3 text-left font-medium text-slate-700">High</th>
                      <td className="p-3 text-center tabular-nums">
                        {results.evaluation.confusionMatrix[1][0]}
                      </td>
                      <td className="p-3 text-center tabular-nums">
                        {results.evaluation.confusionMatrix[1][1]}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex gap-2 rounded-md border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>
                  Inputs: ICU occupancy, ED performance, elective waiting time,
                  vacancy rate, and burnout index.
                </p>
              </div>
            </section>
          </div>

          <section className="rounded-lg border border-amber-300 bg-amber-50 p-5">
            <div className="flex gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
              <div>
                <h3 className="font-semibold text-amber-950">Important limitation</h3>
                <p className="mt-1 text-sm leading-6 text-amber-900">
                  The notebook defines the high-strain label using thresholds on these
                  same five indicators, then trains the model on those indicators.
                  This measures how well the model reproduces that exploratory rule;
                  it does not establish that the model predicts future strain. The
                  test set contains only six high-strain systems, and the model has
                  50% recall for that group.
                </p>
              </div>
            </div>
          </section>
        </>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <h3 className="font-semibold text-slate-900">Research files</h3>
        <p className="mt-1 text-sm text-slate-600">
          Original files are served as static assets. The Python code and pickle
          are available to download but are not executed or loaded by this page.
        </p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {MODEL_FILES.map((asset) => (
            <li key={asset.file}>
              <a
                href={`${RESEARCH_MODEL_ASSET_BASE}${asset.file}`}
                download
                className="block rounded-md border border-slate-200 px-4 py-3 text-sm font-medium text-teal-800 hover:border-teal-300 hover:bg-teal-50"
              >
                Download {asset.name}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
