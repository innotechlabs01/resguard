import 'server-only'
import { getSupabaseAdmin } from '@/lib/db/supabase'
import type { DbUser } from '@/lib/db/queries/users'

export type FeatureModule =
  | 'visitors'
  | 'communications'
  | 'notifications'
  | 'parking'
  | 'reservations'
  | 'payments'
  | 'pqrs'
  | 'reports'
  | 'assemblies'
  | 'maintenance'
  | 'surveys'
  | 'helpdesk'
  | 'documents'

export const FEATURE_MODULES: readonly FeatureModule[] = [
  'visitors',
  'communications',
  'notifications',
  'parking',
  'reservations',
  'payments',
  'pqrs',
  'reports',
  'assemblies',
  'maintenance',
  'surveys',
  'helpdesk',
  'documents',
] as const

export interface PlanLimits {
  planCode: string
  planName: string
  maxUnits: number | null
  maxBuildings: number | null
  maxAdminUsers: number | null
  features: Record<string, boolean>
}

export type FeatureAccessResult =
  | { ok: true; planCode: string | null }
  | {
      ok: false
      status: 403
      error: string
      code: 'FEATURE_NOT_IN_PLAN'
      planCode: string
      feature: FeatureModule
    }

export type QuotaCheckResult =
  | { ok: true; maxBuildings: number | null; currentCount: number }
  | {
      ok: false
      status: 403
      error: string
      code: 'PLAN_BUILDING_LIMIT_REACHED'
      maxBuildings: number
      currentCount: number
    }

/**
 * Loads the active or trial plan limits for an organization.
 * Returns null if DB is unavailable or the organization has no subscription yet.
 */
export async function getOrganizationPlanLimits(
  organizationId: string
): Promise<PlanLimits | null> {
  const supabase = getSupabaseAdmin()
  if (!supabase || !organizationId) return null

  const { data: sub, error } = await supabase
    .from('subscriptions')
    .select(
      `
      status,
      plans!inner(
        code,
        name,
        max_units,
        max_buildings,
        max_admin_users,
        features
      )
    `
    )
    .eq('organization_id', organizationId)
    .in('status', ['active', 'trial'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error || !sub) return null

  const rawPlan = (sub as { plans?: unknown }).plans
  const plan = (Array.isArray(rawPlan) ? rawPlan[0] : rawPlan) as
    | {
        code?: string
        name?: string
        max_units?: number | null
        max_buildings?: number | null
        max_admin_users?: number | null
        features?: Record<string, boolean> | string[] | null
      }
    | undefined

  if (!plan?.code) return null

  const featuresObj: Record<string, boolean> =
    plan.features && !Array.isArray(plan.features) && typeof plan.features === 'object'
      ? plan.features
      : {}

  return {
    planCode: plan.code,
    planName: plan.name || plan.code,
    maxUnits: typeof plan.max_units === 'number' ? plan.max_units : null,
    maxBuildings: typeof plan.max_buildings === 'number' ? plan.max_buildings : null,
    maxAdminUsers: typeof plan.max_admin_users === 'number' ? plan.max_admin_users : null,
    features: featuresObj,
  }
}

/**
 * Enforces plan feature gating for a building/organization.
 * - super_admin always bypasses feature gating.
 * - If the org has an active/trial plan and `features[feature] === false`, denies with 403.
 * - If no plan or feature key is unset, allows gracefully so onboarding/legacy setups do not break.
 */
export async function requireAuthForFeature(
  user: Pick<DbUser, 'id' | 'role' | 'organization_id'>,
  buildingId: string | null | undefined,
  feature: FeatureModule
): Promise<FeatureAccessResult> {
  if (user.role === 'super_admin') {
    return { ok: true, planCode: null }
  }

  let orgId = user.organization_id || null

  if (!orgId && buildingId) {
    const supabase = getSupabaseAdmin()
    if (supabase) {
      const { data: b } = await supabase
        .from('buildings')
        .select('organization_id')
        .eq('id', buildingId)
        .maybeSingle()
      orgId = (b as { organization_id?: string | null } | null)?.organization_id || null
    }
  }

  if (!orgId) {
    return { ok: true, planCode: null }
  }

  const limits = await getOrganizationPlanLimits(orgId)
  if (!limits) {
    return { ok: true, planCode: null }
  }

  if (limits.features[feature] === false) {
    return {
      ok: false,
      status: 403,
      error: `El módulo "${feature}" no está incluido en tu plan actual (${limits.planName}).`,
      code: 'FEATURE_NOT_IN_PLAN',
      planCode: limits.planCode,
      feature,
    }
  }

  return { ok: true, planCode: limits.planCode }
}

/**
 * Clamps building creation to the organization's active plan `max_buildings` limit.
 * super_admin bypasses plan limits.
 */
export async function assertBuildingQuota(
  user: Pick<DbUser, 'id' | 'role'>,
  organizationId: string | null | undefined
): Promise<QuotaCheckResult> {
  if (user.role === 'super_admin' || !organizationId) {
    return { ok: true, maxBuildings: null, currentCount: 0 }
  }

  const limits = await getOrganizationPlanLimits(organizationId)
  if (!limits || limits.maxBuildings === null) {
    return { ok: true, maxBuildings: null, currentCount: 0 }
  }

  const supabase = getSupabaseAdmin()
  if (!supabase) {
    return { ok: true, maxBuildings: limits.maxBuildings, currentCount: 0 }
  }

  const { count, error } = await supabase
    .from('buildings')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)

  if (error) {
    return { ok: true, maxBuildings: limits.maxBuildings, currentCount: 0 }
  }

  const currentCount = count ?? 0
  if (currentCount >= limits.maxBuildings) {
    return {
      ok: false,
      status: 403,
      error: `Tu plan ${limits.planName} permite máximo ${limits.maxBuildings} edificio(s). Actualiza tu plan para agregar más.`,
      code: 'PLAN_BUILDING_LIMIT_REACHED',
      maxBuildings: limits.maxBuildings,
      currentCount,
    }
  }

  return { ok: true, maxBuildings: limits.maxBuildings, currentCount }
}
