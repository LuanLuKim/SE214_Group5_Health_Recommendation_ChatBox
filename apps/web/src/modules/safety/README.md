# M1 Safety Gate & quy tắc cảnh báo

Use cases: **UC-07, UC-16, UC-17**. Owner: Bảo Quỳnh (`DontMadWhenBad`).

## Navigation

- Frontend: `apps/web/src/modules/safety/`
- Backend: `backend/src/main/safety/`
- Database: `database/migrations/V001__safety.sql`
- Shared contracts: `packages/contracts/src/index.ts`
- Routes and access expectations: `docs/API.md`

## Integration boundary

Consumes approved rule versions from M2 review. Exposes SafetyEvaluator to M4. An unavailable evaluator returns no care label; it must never invent a low-risk result.

### UC-17 review details (#128)

The shared UC-17 screen is `#expert/review` (#124); the older `#expert/reviews` URL resolves to that same screen. There is one menu entry and one queue for ARTICLE, TEMPLATE, RULE and CHUNK. The page requires a content expert session and the server checks `PERM_CONTENT_REVIEW`. The standalone read-only [ReviewWorkspace](review/ReviewWorkspace.tsx) remains available as a module component, but is not mounted as a second user-facing queue.

For the shared queue (#124), render [M1ReviewDetail](review/ReviewDetail.tsx) with the existing `ReviewDetail` response inside the back-office shell. The component makes no requests. Keep the selection keyed by both `subjectType` and `item.id`, and use the displayed snapshot's `item.version` for decisions.

Phase 5 of #124 integrates this component and its stylesheet in `knowledge/EditorialReview.tsx`. M1 `loadDetail` validates RULE/CHUNK responses; the shared workspace loads each detail once and owns the approval/return form, CSRF, version conflicts and queue refresh. Do not mount `ReviewWorkspace` around `M1ReviewDetail` or add another detail fetch.

```tsx
if (detail.subjectType === 'RULE' || detail.subjectType === 'CHUNK') {
  return <M1ReviewDetail detail={detail} />;
}
```

The shared queue owns approval, returns, conflict handling and list refresh after a decision. See [UC-17 contract](../../../../../docs/UC17_REVIEW_CONTRACT.md) and [UI tests](../../../../../tests/apps/web/review.test.ts).

## Extend this module

The UC-16 workspace opens at `#safety`. It requires a session with `PERM_SAFETY_RULE_MANAGE` on the PostgreSQL backend. For local testing, sign in through `POST /api/v1/accounts/login` with a CSRF token in the same browser session. The workspace uses the shared API client for session cookies and CSRF. Rule conditions and clarification fields use IDs from `config/safety_facts.json`.

Keep UI in `Page.tsx` and module-local components/hooks. Backend code lives in the module package (Controller, Service, Repository); see its README.md. Do not call SQL from UI or route handlers. Add tests under `tests/apps/web`.

Use shared contracts for cross-module messages. Discuss contract/migration changes in a PR so the other owners can update their integration. Do not edit another module simply to avoid defining its interface.
