import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockRequireAuth = vi.fn()
const mockAssertBuildingAccessAsync = vi.fn()
const mockCreateParkingSpot = vi.fn()
const mockGetParkingSpotById = vi.fn()
const mockUpdateParkingSpot = vi.fn()
const mockDeleteParkingSpot = vi.fn()
const mockGetIntercomCalls = vi.fn()
const mockGetCallById = vi.fn()
const mockRespondToCall = vi.fn()
const mockCreateIntercomCall = vi.fn()

vi.mock('@/lib/auth/requireAuth', () => ({
  requireAuth: (...args: unknown[]) => mockRequireAuth(...args),
}))

vi.mock('@/lib/auth/assertBuildingAccess', () => ({
  assertBuildingAccessAsync: (...args: unknown[]) => mockAssertBuildingAccessAsync(...args),
}))

vi.mock('@/lib/db/queries/parking', () => ({
  getParkingSpots: vi.fn().mockResolvedValue([]),
  getParkingSpotById: (...args: unknown[]) => mockGetParkingSpotById(...args),
  createParkingSpot: (...args: unknown[]) => mockCreateParkingSpot(...args),
  updateParkingSpot: (...args: unknown[]) => mockUpdateParkingSpot(...args),
  deleteParkingSpot: (...args: unknown[]) => mockDeleteParkingSpot(...args),
}))

vi.mock('@/lib/db/queries/intercom', () => ({
  getIntercomUnits: vi.fn().mockResolvedValue([]),
  getIntercomCalls: (...args: unknown[]) => mockGetIntercomCalls(...args),
  getCallById: (...args: unknown[]) => mockGetCallById(...args),
  createIntercomCall: (...args: unknown[]) => mockCreateIntercomCall(...args),
  respondToCall: (...args: unknown[]) => mockRespondToCall(...args),
}))

vi.mock('@/lib/db/supabase', () => ({
  getSupabaseAdmin: () => null,
}))

vi.mock('@/lib/logger', () => ({
  logger: { child: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) },
}))

import { POST as parkingPOST, PUT as parkingPUT, DELETE as parkingDELETE } from '@/app/api/parking/route'
import { GET as intercomGET, POST as intercomPOST } from '@/app/api/intercom/route'

const BUILDING_A = '11111111-1111-4111-8111-111111111111'
const BUILDING_B = '22222222-2222-4222-8222-222222222222'
const UNIT_ID = '33333333-3333-4333-8333-333333333333'
const CALL_ID = '44444444-4444-4444-8444-444444444444'

describe('Parking API role hardening (R1)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAssertBuildingAccessAsync.mockResolvedValue({ ok: true })
  })

  it('blocks usuario from POST /api/parking with 403', async () => {
    mockRequireAuth.mockResolvedValue({
      user: { id: 'u1', role: 'usuario', building_id: BUILDING_A },
    })

    const req = new Request('http://localhost/api/parking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ building_id: BUILDING_A, code: 'V-99' }),
    })

    const res = await parkingPOST(req)
    expect(res.status).toBe(403)
    expect(mockCreateParkingSpot).not.toHaveBeenCalled()
  })

  it('blocks usuario from PUT and DELETE /api/parking with 403', async () => {
    mockRequireAuth.mockResolvedValue({
      user: { id: 'u1', role: 'usuario', building_id: BUILDING_A },
    })

    const putRes = await parkingPUT(
      new Request('http://localhost/api/parking', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'spot-1', status: 'occupied' }),
      })
    )
    expect(putRes.status).toBe(403)
    expect(mockUpdateParkingSpot).not.toHaveBeenCalled()

    const delRes = await parkingDELETE(
      new Request('http://localhost/api/parking?id=spot-1', { method: 'DELETE' })
    )
    expect(delRes.status).toBe(403)
    expect(mockDeleteParkingSpot).not.toHaveBeenCalled()
  })

  it('allows admin to create parking spot in own building', async () => {
    mockRequireAuth.mockResolvedValue({
      user: { id: 'a1', role: 'admin', building_id: BUILDING_A },
    })
    mockCreateParkingSpot.mockResolvedValue(undefined)

    const req = new Request('http://localhost/api/parking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ building_id: BUILDING_A, code: 'V-01' }),
    })

    const res = await parkingPOST(req)
    expect(res.status).toBe(201)
    expect(mockCreateParkingSpot).toHaveBeenCalledOnce()
  })
})

describe('Intercom API serverless DB polling & hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAssertBuildingAccessAsync.mockResolvedValue({ ok: true })
  })

  it('rejects non-UUID buildingId with 400 instead of mock response', async () => {
    mockRequireAuth.mockResolvedValue({
      user: { id: 'v1', role: 'vigilante', building_id: BUILDING_A },
    })

    const res = await intercomGET(
      new Request('http://localhost/api/intercom?buildingId=demo-building&type=poll')
    )
    expect(res.status).toBe(400)
  })

  it('derives new-call and call-response events from DB calls during poll', async () => {
    mockRequireAuth.mockResolvedValue({
      user: { id: 'v1', role: 'vigilante', building_id: BUILDING_A },
    })

    const baseTime = Date.parse('2026-12-01T15:00:00.000Z')
    mockGetIntercomCalls.mockResolvedValue([
      {
        id: CALL_ID,
        building_id: BUILDING_A,
        unit_id: UNIT_ID,
        unit_number: '301',
        caller_type: 'visitor',
        caller_name: 'Carlos',
        caller_message: null,
        status: 'pending',
        created_at: '2026-12-01T15:00:05.000Z',
        responded_at: null,
        responded_by: null,
        response_note: null,
      },
      {
        id: '55555555-5555-4555-8555-555555555555',
        building_id: BUILDING_A,
        unit_id: UNIT_ID,
        unit_number: '202',
        caller_type: 'delivery',
        caller_name: 'Rappi',
        caller_message: null,
        status: 'approved',
        created_at: '2026-12-01T14:59:00.000Z',
        responded_at: '2026-12-01T15:00:08.000Z',
        responded_by: 'u2',
        response_note: null,
      },
    ])

    const res = await intercomGET(
      new Request(`http://localhost/api/intercom?buildingId=${BUILDING_A}&type=poll&lastTimestamp=${baseTime}`)
    )
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.events).toHaveLength(2)
    expect(data.events[0].type).toBe('call-response')
    expect(data.events[0].unitNumber).toBe('202')
    expect(data.events[1].type).toBe('new-call')
    expect(data.events[1].unit_number).toBe('301')
  })

  it('blocks cross-building call response via getCallById check', async () => {
    mockRequireAuth.mockResolvedValue({
      user: { id: 'u1', role: 'usuario', building_id: BUILDING_A },
    })
    mockGetCallById.mockResolvedValue({
      id: CALL_ID,
      building_id: BUILDING_B,
      unit_number: '101',
      status: 'pending',
    })
    mockAssertBuildingAccessAsync.mockResolvedValue({ ok: false, error: 'Forbidden', status: 403 })

    const res = await intercomPOST(
      new Request('http://localhost/api/intercom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ callId: CALL_ID, response: 'approved' }),
      })
    )
    expect(res.status).toBe(403)
    expect(mockRespondToCall).not.toHaveBeenCalled()
  })
})
