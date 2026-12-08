import type { RuleDraftInput, SafetyRule } from '@health/contracts';
import { getJson, sendJson } from '../../lib/api';

const rulesPath = '/api/v1/safety/rules';

function rulePath(id: string): string {
  return `${rulesPath}/${encodeURIComponent(id)}`;
}

export const rulesClient = {
  async list(signal?: AbortSignal) {
    return (await getJson<SafetyRule[]>(rulesPath, signal)).data;
  },
  async get(id: string, signal?: AbortSignal) {
    return (await getJson<SafetyRule>(rulePath(id), signal)).data;
  },
  async create(input: RuleDraftInput) {
    return (await sendJson<SafetyRule>('POST', rulesPath, input)).data;
  },
  async update(id: string, input: RuleDraftInput) {
    return (await sendJson<SafetyRule>('PATCH', rulePath(id), input)).data;
  },
  async submit(id: string) {
    return (await sendJson<SafetyRule>('POST', `${rulePath(id)}/submit`)).data;
  },
};
