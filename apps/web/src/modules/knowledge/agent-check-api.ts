import type { AgentCheck, AgentCheckInput, AgentCheckQuery } from '@health/contracts';
import { getJson, sendJson } from '../../lib/api';
const path = '/api/v1/knowledge/agent-checks';
export function getAgentChecks(query: AgentCheckQuery = {}, signal?: AbortSignal) {
  const params = new URLSearchParams({
    limit: String(query.limit ?? 20),
    offset: String(query.offset ?? 0),
  });
  if (query.verdict) params.set('verdict', query.verdict);
  if (query.errorCategory) params.set('errorCategory', query.errorCategory);
  if (query.from) params.set('from', query.from);
  if (query.to) params.set('to', query.to);
  return getJson<AgentCheck[]>(`${path}?${params}`, signal);
}
export const getAgentCheck = (id: string, signal?: AbortSignal) =>
  getJson<AgentCheck>(`${path}/${encodeURIComponent(id)}`, signal);
export function createAgentCheck(input: AgentCheckInput, signal?: AbortSignal) {
  const { question, answer, verdict, note, errorCategory } = input;
  return sendJson<AgentCheck>(
    'POST',
    path,
    {
      question,
      answer,
      verdict,
      note,
      errorCategory,
      references: input.references.map(({ name, url }) => ({ name, url })),
    },
    signal,
  );
}
