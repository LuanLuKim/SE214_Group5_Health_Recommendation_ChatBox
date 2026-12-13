import test from 'node:test';
import assert from 'node:assert/strict';
import type { ApiSuccess, FacilitySummary } from '@health/contracts';
import { ApiError, getFacilities, getFacility } from '../../../apps/web/src/lib/api';

type FetchInput = Parameters<typeof fetch>[0];

const facility: FacilitySummary = {
  id: '00000000-0000-4000-8000-000000000020',
  name: '[TEST] Cơ sở giả lập',
  specialties: ['Chuyên khoa thử nghiệm'],
  province: 'Tỉnh kiểm thử',
  address: '[TEST] Địa chỉ giả lập, không có thật',
  officialUrl: 'https://example.invalid/facility',
  source: {
    id: '00000000-0000-4000-8000-000000000020',
    name: '[TEST] Nguồn giả lập',
    url: 'https://example.invalid/directory',
    verifiedAt: '2026-11-01T00:00:00Z',
  },
};

test('existing facility keyword calls remain compatible and preserve metadata and request settings', async (t) => {
  const keyword = 'cơ sở 50%_ + & ? #';
  const payload: ApiSuccess<FacilitySummary[]> = {
    data: [facility],
    meta: { status: 'DATABASE_RESULTS', total: 1 },
  };
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.pathname, '/api/v1/knowledge/facilities');
    assert.equal(url.searchParams.get('q'), keyword);
    assert.deepEqual([...url.searchParams.keys()], ['q']);
    assert.equal(init?.credentials, 'include');
    assert.equal(new Headers(init?.headers).get('Accept'), 'application/json');
    assert.ok(init?.signal instanceof AbortSignal);
    return Response.json(payload);
  });

  assert.deepEqual(await getFacilities(keyword, controller.signal), payload);
});

test('name, province and specialty are encoded together in one server-side search', async (t) => {
  const filters = {
    q: '[TEST] 50%_ & +',
    province: facility.province,
    specialty: facility.specialties[0]!,
  };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.pathname, '/api/v1/knowledge/facilities');
    assert.equal(url.searchParams.get('q'), filters.q);
    assert.equal(url.searchParams.get('province'), filters.province);
    assert.equal(url.searchParams.get('specialty'), filters.specialty);
    assert.deepEqual([...url.searchParams.keys()].sort(), ['province', 'q', 'specialty']);
    return Response.json({ data: [facility], meta: { status: 'DATABASE_RESULTS', total: 1 } });
  });

  const response = await getFacilities(filters);
  assert.deepEqual(response.data, [facility]);
});

test('omitting search options leaves the server defaults in effect', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    assert.deepEqual([...url.searchParams], [['q', '']]);
    return Response.json({ data: [] });
  });

  assert.deepEqual(await getFacilities(), { data: [] });
});

test('cleared optional filters are omitted instead of sending invalid empty parameters', async (t) => {
  const payload = { data: [], meta: { status: 'SYNTHETIC_DATA', total: 0 } };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.searchParams.get('q'), '');
    assert.equal(url.searchParams.has('province'), false);
    assert.equal(url.searchParams.has('specialty'), false);
    return Response.json(payload);
  });

  assert.deepEqual(await getFacilities({ province: '', specialty: '' }), payload);
  assert.deepEqual(
    await getFacilities({ q: undefined, province: undefined, specialty: undefined }),
    payload,
  );
});

test('facility details retain the full record, source and verification date without inventing totals', async (t) => {
  const payload: ApiSuccess<FacilitySummary> = {
    data: facility,
    meta: { status: 'DATABASE_RESULTS' },
  };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.pathname, `/api/v1/knowledge/facilities/${facility.id}`);
    assert.equal(url.search, '');
    return Response.json(payload);
  });

  assert.deepEqual(await getFacility(facility.id), payload);
});

test('an invalid facility ID stays in one encoded path segment rather than becoming query parameters', async (t) => {
  const id = 'invalid/id?province=other&specialty=other';
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(decodeURIComponent(url.pathname.split('/').at(-1)!), id);
    assert.equal(url.search, '');
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'Không tìm thấy cơ sở y tế.', requestId: 'test-id' } },
      { status: 404 },
    );
  });

  await assert.rejects(
    getFacility(id),
    (error: unknown) => error instanceof ApiError && error.status === 404,
  );
});

for (const [status, code, message] of [
  [400, 'INVALID_QUERY', 'Tham số province không hợp lệ.'],
  [404, 'NOT_FOUND', 'Không tìm thấy cơ sở y tế.'],
  [503, 'DATABASE_UNAVAILABLE', 'Kho dữ liệu tạm thời không khả dụng.'],
] as const) {
  test(`facility HTTP ${status} retains the error envelope and remains distinct from a network error`, async (t) => {
    t.mock.method(globalThis, 'fetch', async () =>
      Response.json({ error: { code, message, requestId: 'test-request-id' } }, { status }),
    );
    const request = status === 404 ? getFacility('invalid-id') : getFacilities({ province: ' ' });

    await assert.rejects(request, (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, status);
      assert.equal(error.code, code);
      assert.equal(error.message, message);
      assert.equal(error.requestId, 'test-request-id');
      return true;
    });
  });
}

test('non-JSON HTTP errors use a readable fallback while retaining status and request ID', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response('<html>Proxy error</html>', {
        status: 502,
        headers: { 'X-Request-ID': 'test-proxy-request' },
      }),
  );

  await assert.rejects(getFacilities(), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 502);
    assert.equal(error.code, undefined);
    assert.equal(error.requestId, 'test-proxy-request');
    assert.equal(error.message, 'Không thể tải dữ liệu. Vui lòng thử lại.');
    return true;
  });
});

test('network errors are not rewritten as HTTP API failures', async (t) => {
  const failure = new TypeError('Failed to fetch');
  t.mock.method(globalThis, 'fetch', async () => {
    throw failure;
  });
  await assert.rejects(getFacilities(), (error: unknown) => error === failure);
});

test('a caller can cancel an in-flight facility detail request', async (t) => {
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', (_input: FetchInput, init?: RequestInit) => {
    const signal = init?.signal;
    assert.ok(signal);
    return new Promise<Response>((_resolve, reject) => {
      signal.throwIfAborted();
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
  });

  const request = getFacility(facility.id, controller.signal);
  controller.abort();
  await assert.rejects(request, (error: unknown) => error === controller.signal.reason);
});

test('the eight-second timeout remains active when a caller signal is also supplied', async (t) => {
  const timeout = new DOMException('Request timed out', 'TimeoutError');
  t.mock.method(AbortSignal, 'timeout', (milliseconds: number) => {
    assert.equal(milliseconds, 8000);
    return AbortSignal.abort(timeout);
  });
  t.mock.method(globalThis, 'fetch', async (_input: FetchInput, init?: RequestInit) => {
    assert.ok(init?.signal);
    init.signal.throwIfAborted();
    return Response.json({ data: [] });
  });

  await assert.rejects(
    getFacilities({}, new AbortController().signal),
    (error: unknown) => error === timeout,
  );
});

test('cancelling while reading an HTTP failure body does not turn into an API error', async (t) => {
  const controller = new AbortController();
  const response = new Response(null, { status: 404 });
  t.mock.method(response, 'json', async () => {
    controller.abort();
    throw controller.signal.reason;
  });
  t.mock.method(globalThis, 'fetch', async () => response);

  await assert.rejects(
    getFacility(facility.id, controller.signal),
    (error: unknown) => error === controller.signal.reason,
  );
});
