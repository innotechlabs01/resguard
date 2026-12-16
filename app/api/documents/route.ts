import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthResponse } from '@/lib/auth/requireAuth'
import { assertBuildingAccessAsync } from '@/lib/auth/assertBuildingAccess'
import { getSupabaseAdmin } from '@/lib/db/supabase'
import { z } from 'zod'

const CreateDocumentSchema = z.object({
  building_id: z.string().uuid(),
  category_id: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
})

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth(req)
    if (isAuthResponse(authResult)) return authResult

    const { user } = authResult
    const { searchParams } = new URL(req.url)
    const buildingId = searchParams.get('buildingId') || user.building_id

    if (!buildingId) {
      return NextResponse.json({ error: 'buildingId is required' }, { status: 400 })
    }

    const access = await assertBuildingAccessAsync(user, buildingId)
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status })
    }

    const supabase = getSupabaseAdmin()
    if (!supabase) {
      return NextResponse.json({ error: 'Database not configured' }, { status: 500 })
    }

    const { data, error } = await supabase
      .from('documents')
      .select('id, building_id, category_id, title, description, created_by, created_at')
      .eq('building_id', buildingId)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ documents: data || [] })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth(req, ['super_admin', 'admin'])
    if (isAuthResponse(authResult)) return authResult

    const { user } = authResult

    const body = await req.json()
    const parsed = CreateDocumentSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
    }

    const { building_id, category_id, title, description } = parsed.data
    const access = await assertBuildingAccessAsync(user, building_id)
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status })
    }

    const supabase = getSupabaseAdmin()
    if (!supabase) {
      return NextResponse.json({ error: 'Database not configured' }, { status: 500 })
    }

    const { data, error } = await supabase
      .from('documents')
      .insert({
        building_id,
        category_id,
        title,
        description,
        created_by: user.id,
      })
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ document: data }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authResult = await requireAuth(req, ['super_admin', 'admin'])
    if (isAuthResponse(authResult)) return authResult

    const { user } = authResult
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')

    if (!id) {
      return NextResponse.json({ error: 'Document id is required' }, { status: 400 })
    }

    const supabase = getSupabaseAdmin()
    if (!supabase) {
      return NextResponse.json({ error: 'Database not configured' }, { status: 500 })
    }

    const { data: existing, error: fetchError } = await supabase
      .from('documents')
      .select('id, building_id')
      .eq('id', id)
      .maybeSingle()

    if (fetchError || !existing) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 })
    }

    const access = await assertBuildingAccessAsync(user, existing.building_id)
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status })
    }

    const { error } = await supabase.from('documents').delete().eq('id', id)
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
