import { useEffect, useState } from 'react';

export interface ResearchModelResults {
  model: {
    algorithm: string;
    trees: number;
    scikitLearnVersion: string;
    trainingRecords: number;
    testRecords: number;
    randomState: number;
  };
  dataset: {
    totalSystems: number;
    highStrain: number;
    notHighStrain: number;
  };
  evaluation: {
    accuracyPct: number;
    highStrainRecallPct: number;
    highStrainTestRecords: number;
    confusionMatrix: [[number, number], [number, number]];
  };
  features: Array<{ name: string; importance: number }>;
}

export const RESEARCH_MODEL_ASSET_BASE = `${import.meta.env.BASE_URL}research-model/`;

export function useResearchModelResults() {
  const [results, setResults] = useState<ResearchModelResults | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadResults() {
      try {
        const response = await fetch(`${RESEARCH_MODEL_ASSET_BASE}results.json`);
        if (!response.ok) {
          throw new Error(`Could not load model results (${response.status}).`);
        }
        const loadedResults: ResearchModelResults = await response.json();
        if (!cancelled) setResults(loadedResults);
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Could not load model results.'
          );
        }
      }
    }

    loadResults();
    return () => {
      cancelled = true;
    };
  }, []);

  return { results, error };
}
