import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

vi.mock('server-only', () => ({}))

const mockRequireAuth = vi.fn()
const mockAssertBuildingAccessAsync = vi.fn()
const mockSupabaseFrom = vi.fn()

vi.mock('@/lib/auth/requireAuth', () => ({
  requireAuth: (...args: unknown[]) => mockRequireAuth(...args),
  isAuthResponse: (v: unknown) => v instanceof Response,
}))

vi.mock('@/lib/auth/assertBuildingAccess', () => ({
  assertBuildingAccessAsync: (...args: unknown[]) => mockAssertBuildingAccessAsync(...args),
}))

vi.mock('@/lib/db/supabase', () => ({
  getSupabaseAdmin: () => ({
    from: (...args: unknown[]) => mockSupabaseFrom(...args),
  }),
}))

import { requireAuthForFeature, assertBuildingQuota } from '@/lib/auth/requireFeature'
import { GET as getDocuments, POST as createDocument, DELETE as deleteDocument } from '@/app/api/documents/route'

const B1 = '11111111-1111-4111-8111-111111111111'
const ORG1 = '22222222-2222-4222-8222-222222222222'
const DOC1 = '33333333-3333-4333-8333-333333333333'

describe('Feature gating (requireAuthForFeature & assertBuildingQuota)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('allows super_admin to bypass feature gating', async () => {
    const res = await requireAuthForFeature(
      { id: 'u1', role: 'super_admin', organization_id: ORG1 },
      B1,
      'payments'
    )
    expect(res.ok).toBe(true)
    expect(mockSupabaseFrom).not.toHaveBeenCalled()
  })

  it('denies feature with 403 FEATURE_NOT_IN_PLAN when disabled in active plan', async () => {
    mockSupabaseFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          in: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    status: 'active',
                    plans: {
                      code: 'hogar',
                      name: 'Hogar',
                      max_units: 1,
                      max_buildings: 1,
                      max_admin_users: 1,
                      features: { visitors: true, payments: false },
                    },
                  },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      }),
    })

    const res = await requireAuthForFeature(
      { id: 'u2', role: 'admin', organization_id: ORG1 },
      B1,
      'payments'
    )
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.status).toBe(403)
      expect(res.code).toBe('FEATURE_NOT_IN_PLAN')
      expect(res.planCode).toBe('hogar')
    }
  })

  it('allows feature when enabled in active plan', async () => {
    mockSupabaseFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          in: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    status: 'active',
                    plans: {
                      code: 'comunidad',
                      name: 'Comunidad',
                      max_units: 100,
                      max_buildings: 2,
                      max_admin_users: 5,
                      features: { visitors: true, payments: true },
                    },
                  },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      }),
    })

    const res = await requireAuthForFeature(
      { id: 'u2', role: 'admin', organization_id: ORG1 },
      B1,
      'payments'
    )
    expect(res).toEqual({ ok: true, planCode: 'comunidad' })
  })

  it('blocks building creation when max_buildings quota is reached', async () => {
    mockSupabaseFrom.mockImplementation((table: string) => {
      if (table === 'subscriptions') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              in: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  limit: vi.fn().mockReturnValue({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: {
                        status: 'active',
                        plans: {
                          code: 'grupo',
                          name: 'Grupo Pequeño',
                          max_units: 20,
                          max_buildings: 1,
                          max_admin_users: 2,
                          features: {},
                        },
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
        }
      }
      // buildings count query
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ count: 1, error: null }),
        }),
      }
    })

    const res = await assertBuildingQuota({ id: 'u2', role: 'admin' }, ORG1)
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.status).toBe(403)
      expect(res.code).toBe('PLAN_BUILDING_LIMIT_REACHED')
      expect(res.maxBuildings).toBe(1)
    }
  })
})

describe('Documents API (/api/documents)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('POST rejects usuario role with 403 via requireAuth', async () => {
    mockRequireAuth.mockResolvedValue(
      NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    )
    const req = new NextRequest('http://localhost/api/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ building_id: B1, title: 'Acta 2026' }),
    })
    const res = await createDocument(req)
    expect(res.status).toBe(403)
    expect(mockRequireAuth).toHaveBeenCalledWith(req, ['super_admin', 'admin'])
  })

  it('GET blocks cross-building access with 403', async () => {
    mockRequireAuth.mockResolvedValue({
      user: { id: 'u2', role: 'admin', building_id: B1 },
    })
    mockAssertBuildingAccessAsync.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'Forbidden',
    })

    const req = new NextRequest(`http://localhost/api/documents?buildingId=${ORG1}`)
    const res = await getDocuments(req)
    expect(res.status).toBe(403)
  })

  it('DELETE blocks cross-building document deletion with 403', async () => {
    mockRequireAuth.mockResolvedValue({
      user: { id: 'u2', role: 'admin', building_id: B1 },
    })
    mockSupabaseFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { id: DOC1, building_id: ORG1 },
            error: null,
          }),
        }),
      }),
    })
    mockAssertBuildingAccessAsync.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'Forbidden',
    })

    const req = new NextRequest(`http://localhost/api/documents?id=${DOC1}`, {
      method: 'DELETE',
    })
    const res = await deleteDocument(req)
    expect(res.status).toBe(403)
  })
})
