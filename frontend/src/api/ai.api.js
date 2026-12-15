import { httpClient } from './client.js';

export const aiApi = {
  async suggestExplanation({ experimentId, learningObjectives, instruction }) {
    // docs/api-contract.md §8.1: Proposal-only, does not mutate DB
    const payload = { experimentId, learningObjectives };
    if (instruction && instruction.trim()) {
      payload.instruction = instruction.trim();
    }
    const res = await httpClient.post('/ai/suggest-explanation', payload);
    return res.data.data.proposal;
  },

  async improveExplanation({ explanationId, instruction }) {
    // docs/api-contract.md §8.2: Proposal-only, does not mutate DB
    const payload = { explanationId };
    if (instruction && instruction.trim()) {
      payload.instruction = instruction.trim();
    }
    const res = await httpClient.post('/ai/improve-explanation', payload);
    return res.data.data.proposal;
  },

  async xraySuggestion({ runId, explanationId, passage, instruction }) {
    // V2: proposal-only, evidence-linked passage rewrite. Live providers may take up to
    // GROK_TIMEOUT_MS × retries, so allow longer than the default client timeout.
    const payload = { runId, explanationId, passage };
    if (instruction && instruction.trim()) payload.instruction = instruction.trim();
    const res = await httpClient.post('/ai/xray-suggestion', payload, { timeout: 120000 });
    return res.data.data;
  },

  async translate({ runId, targetLanguage, items }) {
    // V2: labelled, proposal-only translation of run content; nothing is stored.
    const res = await httpClient.post('/ai/translate', { runId, targetLanguage, items }, { timeout: 120000 });
    return res.data.data;
  },
};
