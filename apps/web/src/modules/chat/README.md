# M4 Hội thoại với trợ lý AI

Use cases: **UC-06, UC-08, UC-09**. Owner: Đặng Việt Thành (`Vncnt-uit`).

## Navigation

- Frontend: `apps/web/src/modules/chat/`
- Backend: `backend/src/main/chat/`
- Database: `database/migrations/V004__chat.sql`
- Shared contracts: `packages/contracts/src/index.ts`
- Routes and access expectations: `docs/API.md`

## Integration boundary

Calls M1 before any generative AI; retrieves approved evidence from M2. M5 supplies session/consent/ownership. M2 reviews only an explicitly shared anonymous pair. No provider credentials or medical responses are configured in the scaffold.

### Safety Gate events (UC-07)

For an accepted `POST /api/v1/chat/messages`, the first SSE data event has
`type: "safety"`. Its `data` contains `sessionId`, `userMessageId`, plus M1's `status`, `careLevel`, `matchedRuleIds`,
`missingFields`, `specialtyIds`, `sources`, and `facilities`. When retrying a turn that failed after `safety`, send `retryMessageId` with that `userMessageId` (within the same `sessionId`) so the backend reuses the persisted user message instead of inserting a duplicate row. Keep this result
visible if a later `error` event reports that answer generation failed. Do not
infer or replace the care level from streamed answer text. `UNAVAILABLE` means
the assessment could not be made, not that the risk is low.

Show facilities only when the server supplies them. An empty list is not an
all-clear, and a recommendation is not a claim that the facility is nearest.
The chat page is still a scaffold; this describes the backend event for the
future chat UI, not a completed end-to-end flow.

## Extend this module

Keep UI in `Page.tsx` and module-local components/hooks. Backend code lives in the module package (Controller, Service, Repository); see its README.md. Do not call SQL from UI or route handlers. Add tests beside the relevant workspace test suite. These are starter files, not completed use cases.

Use shared contracts for cross-module messages. Discuss contract/migration changes in a PR so the other owners can update their integration. Do not edit another module simply to avoid defining its interface.
