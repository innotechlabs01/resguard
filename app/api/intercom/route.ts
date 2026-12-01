import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth/requireAuth'
import { assertBuildingAccessAsync } from '@/lib/auth/assertBuildingAccess'
import {
  getIntercomUnits,
  getIntercomCalls,
  getCallById,
  createIntercomCall,
  respondToCall,
  type DbIntercomCall,
} from '@/lib/db/queries/intercom'
import { getSupabaseAdmin } from '@/lib/db/supabase'
import { logger } from '@/lib/logger'

const log = logger.child({ module: 'api/intercom' })

const POLL_INTERVAL_MS = 3000
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

interface IntercomEvent {
  id: string
  type: 'new-call' | 'call-response'
  buildingId: string
  unitNumber: string
  unit_number: string
  callerType?: string
  caller_type?: string
  callerName?: string
  caller_name?: string | null
  callerMessage?: string
  caller_message?: string | null
  status?: string
  created_at?: string
  responded_at?: string | null
  timestamp: number
}

function deriveEventsFromCalls(
  buildingId: string,
  calls: DbIntercomCall[],
  sinceTimestamp: number
): IntercomEvent[] {
  if (!Number.isFinite(sinceTimestamp) || sinceTimestamp <= 0) {
    return []
  }

  const events: IntercomEvent[] = []
  for (const call of calls) {
    const respondedTs = call.responded_at ? Date.parse(call.responded_at) : NaN
    const createdTs = call.created_at ? Date.parse(call.created_at) : NaN

    if (Number.isFinite(respondedTs) && respondedTs > sinceTimestamp) {
      events.push({
        id: call.id,
        type: 'call-response',
        buildingId,
        unitNumber: call.unit_number,
        unit_number: call.unit_number,
        status: call.status,
        created_at: call.created_at,
        responded_at: call.responded_at,
        timestamp: respondedTs,
      })
    } else if (call.status === 'pending' && Number.isFinite(createdTs) && createdTs > sinceTimestamp) {
      events.push({
        id: call.id,
        type: 'new-call',
        buildingId,
        unitNumber: call.unit_number,
        unit_number: call.unit_number,
        callerType: call.caller_type,
        caller_type: call.caller_type,
        callerName: call.caller_name ?? undefined,
        caller_name: call.caller_name,
        callerMessage: call.caller_message ?? undefined,
        caller_message: call.caller_message,
        status: call.status,
        created_at: call.created_at,
        responded_at: call.responded_at,
        timestamp: createdTs,
      })
    }
  }

  return events.sort((a, b) => b.timestamp - a.timestamp)
}

// Send push notification to resident via Expo Push Service
async function sendPushToResident(buildingId: string, unitNumber: string, callerType: string, callerName: string | null) {
  const supabase = getSupabaseAdmin()
  if (!supabase) return

  try {
    const { data: users } = await supabase
      .from('users')
      .select('id')
      .eq('building_id', buildingId)
      .eq('unit', unitNumber)
      .limit(1)

    if (!users || users.length === 0) return

    const userId = users[0].id

    const { data: tokens } = await supabase
      .from('device_tokens')
      .select('token')
      .eq('user_id', userId)
      .eq('is_active', true)

    if (!tokens || tokens.length === 0) return

    const typeLabel = callerType === 'visitor' ? 'Visitante'
      : callerType === 'delivery' ? 'Domicilio'
      : 'Otro'

    const messages = tokens.map(t => ({
      to: t.token,
      title: '🔔 Llamada del Citofono',
      body: `${typeLabel}${callerName ? ` - ${callerName}` : ''} en portería`,
      data: { type: 'intercom_call', unitNumber, callerType, callerName },
      sound: 'default',
      priority: 'high',
    }))

    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(messages),
    })

    log.info({ unitNumber, callerType, tokensCount: tokens.length }, 'Push notification sent to resident')
  } catch (error) {
    log.error({ error, unitNumber }, 'Failed to send push notification')
  }
}

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const authRes = await requireAuth(request)
    if (authRes instanceof Response) return authRes
    const { user } = authRes

    const { searchParams } = new URL(request.url)
    const buildingId = searchParams.get('buildingId')
    const type = searchParams.get('type')
    const unitId = searchParams.get('unitId')
    const lastTimestamp = searchParams.get('lastTimestamp')

    if (!buildingId) {
      return NextResponse.json({ error: 'buildingId required' }, { status: 400 })
    }

    if (!UUID_REGEX.test(buildingId)) {
      return NextResponse.json({ error: 'Invalid buildingId format' }, { status: 400 })
    }

    const access = await assertBuildingAccessAsync(user, buildingId)
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status })
    }

    if (type === 'poll') {
      const clientLastTime = lastTimestamp ? parseInt(lastTimestamp, 10) : 0
      const calls = await getIntercomCalls(buildingId, 50)
      const events = deriveEventsFromCalls(buildingId, calls, clientLastTime)

      return NextResponse.json({
        events,
        calls,
        timestamp: Date.now(),
        pollingInterval: POLL_INTERVAL_MS,
      })
    }

    if (type === 'calls') {
      const calls = await getIntercomCalls(buildingId)
      return NextResponse.json({ calls })
    }

    if (unitId) {
      const units = await getIntercomUnits(buildingId)
      const unit = units.find(u => u.id === unitId)
      return NextResponse.json({ unit })
    }

    const units = await getIntercomUnits(buildingId)
    return NextResponse.json({ units })
  } catch (error) {
    log.error({ error }, 'Error fetching intercom data')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const authRes = await requireAuth(request)
    if (authRes instanceof Response) return authRes
    const { user } = authRes

    const body = await request.json()
    const { buildingId, unitId, unitNumber, callerType, callerName, callerMessage, callId, response, note } = body

    if (callId && response) {
      if (response !== 'approved' && response !== 'rejected') {
        return NextResponse.json({ error: 'Invalid response value' }, { status: 400 })
      }

      const existingCall = await getCallById(callId)
      if (!existingCall) {
        return NextResponse.json({ error: 'Call not found' }, { status: 404 })
      }

      const access = await assertBuildingAccessAsync(user, existingCall.building_id)
      if (!access.ok) {
        return NextResponse.json({ error: access.error }, { status: access.status })
      }

      await respondToCall(callId, response, note)

      return NextResponse.json({ message: 'Call response recorded' })
    }

    if (!buildingId || !unitId || !unitNumber || !callerType) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    if (!UUID_REGEX.test(buildingId)) {
      return NextResponse.json({ error: 'Invalid buildingId format' }, { status: 400 })
    }

    const access = await assertBuildingAccessAsync(user, buildingId)
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status })
    }

    const id = await createIntercomCall({
      building_id: buildingId,
      unit_id: unitId,
      unit_number: unitNumber,
      caller_type: callerType,
      caller_name: callerName,
      caller_message: callerMessage,
    })

    sendPushToResident(buildingId, unitNumber, callerType, callerName ?? null).catch(err =>
      log.error({ err }, 'Push notification failed')
    )

    return NextResponse.json({
      id,
      message: 'Call initiated',
      polling: true,
    })
  } catch (error) {
    log.error({ error }, 'Error processing intercom action')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
