import { httpClient } from './client.js';

export const runsApi = {
  async startRun(experimentId) {
    // docs/api-contract.md §7.1: Request body is empty
    const res = await httpClient.post(`/experiments/${experimentId}/runs`, {});
    return res.data.data;
  },

  async getStatus(runId) {
    const res = await httpClient.get(`/runs/${runId}/status`);
    return res.data.data;
  },

  async listByExperiment(experimentId) {
    // V2 additive: owned run history for an experiment, newest first
    const res = await httpClient.get(`/experiments/${experimentId}/runs`);
    return res.data.data ?? [];
  },

  async retryRun(runId) {
    // docs/api-contract.md §7.3: Retry failed run, resuming from persisted stages
    const res = await httpClient.post(`/runs/${runId}/retry`, {});
    return res.data.data;
  },
};
