import { httpClient } from './client.js';

export const explanationsApi = {
  async listByExperiment(experimentId, params = {}) {
    const res = await httpClient.get(`/experiments/${experimentId}/explanations`, { params });
    return {
      items: res.data.data ?? [],
      meta: res.data.meta ?? { page: 1, limit: 20, total: 0 },
    };
  },

  async create(experimentId, payload) {
    const res = await httpClient.post(`/experiments/${experimentId}/explanations`, payload);
    return res.data.data;
  },

  async update(explanationId, payload) {
    const res = await httpClient.put(`/explanations/${explanationId}`, payload);
    return res.data.data;
  },

  async remove(explanationId) {
    await httpClient.delete(`/explanations/${explanationId}`);
  },

  async createRevision(explanationId, payload) {
    // V2: new linked version; the source explanation is never modified
    const res = await httpClient.post(`/explanations/${explanationId}/revisions`, payload);
    return res.data.data;
  },

  async history(explanationId) {
    const res = await httpClient.get(`/explanations/${explanationId}/history`);
    return res.data.data;
  },

  async duplicate(explanationId) {
    const res = await httpClient.post(`/explanations/${explanationId}/duplicate`);
    return res.data.data;
  },
};
