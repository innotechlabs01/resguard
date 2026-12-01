import { streamText, UIMessage, convertToModelMessages, consumeStream } from 'ai'
import { requireAuth } from '@/lib/auth/requireAuth'
import { getBuildingById } from '@/lib/db/queries/buildings'
import { secureApiHandler, addSecurityHeaders } from '@/lib/api/securityMiddleware'
import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'

const log = logger.child({ module: 'api/chat' })

export const maxDuration = 30

function buildSystemPrompt(buildingName: string, buildingAddress?: string | null, totalUnits?: number | null) {
  return `You are the AI Concierge assistant for "${buildingName}" managed with ResGuard (horizontal property management in Colombia). Your role is to help administrators, security guards, and residents answer questions about building operations, coexistence guidelines, and procedures.

## Building Context:
- Building: ${buildingName}
${buildingAddress ? `- Address: ${buildingAddress}\n` : ''}${totalUnits ? `- Total units: ${totalUnits}\n` : ''}- For emergencies in Colombia, always recommend calling 123 first and then notifying building security.
- If a question depends on building-specific internal bylaws not provided here, clearly state that the user should verify the building's official regulations (Reglamento de Propiedad Horizontal) or contact the administration.

Be professional, concise, and helpful. Always respond in the same language the user asks the question in (Spanish or English).`
}

async function handler(req: Request) {
  const authRes = await requireAuth(req)
  if (authRes instanceof Response) return addSecurityHeaders(authRes)
  const { user } = authRes

  const { messages }: { messages: UIMessage[] } = await req.json()

  let buildingName = 'tu copropiedad'
  let buildingAddress: string | null = null
  let totalUnits: number | null = null

  if (user.building_id) {
    try {
      const building = await getBuildingById(user.building_id)
      if (building) {
        buildingName = building.name
        buildingAddress = building.address
        totalUnits = building.total_units
      }
    } catch (error) {
      log.warn({ error, buildingId: user.building_id }, 'Could not load building context for AI chat')
    }
  }

  const result = streamText({
    model: 'anthropic/claude-sonnet-4-20250514',
    system: buildSystemPrompt(buildingName, buildingAddress, totalUnits),
    messages: await convertToModelMessages(messages),
    abortSignal: req.signal,
  })

  const response = result.toUIMessageStreamResponse({
    onFinish: async ({ isAborted }) => {
      if (isAborted) {
        log.info('Chat stream aborted')
      }
    },
    consumeSseStream: consumeStream,
  })

  return addSecurityHeaders(response)
}

export const POST = secureApiHandler(handler)

export async function GET() {
  return addSecurityHeaders(new NextResponse(JSON.stringify({
    status: 'API is running',
    timestamp: new Date().toISOString(),
  }), {
    headers: { 'Content-Type': 'application/json' },
  }))
}
