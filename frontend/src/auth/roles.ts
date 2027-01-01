// Cognito groups used as roles (root CLAUDE.md §6). The backend enforces them; the frontend only
// uses them to choose what to show.

export const ROLES = ['merchant', 'analyst', 'admin', 'developer'] as const
export type Role = (typeof ROLES)[number]

export const roleLabel: Record<Role, string> = {
  merchant: 'Merchant',
  analyst: 'Risk analyst',
  admin: 'Admin',
  developer: 'Developer',
}

/** Who may open which area. Admin can open everything. */
export const ANALYST_ROLES: readonly Role[] = ['analyst', 'admin']
export const DEVELOPER_ROLES: readonly Role[] = ['developer', 'admin']
export const MERCHANT_ROLES: readonly Role[] = ['merchant', 'admin']

/** Reads `cognito:groups` from token claims, keeping only the roles this app knows. */
export function rolesFromClaims(claims: Record<string, unknown>): Role[] {
  const groups = claims['cognito:groups']
  if (!Array.isArray(groups)) return []
  return ROLES.filter((role) => groups.includes(role))
}

export function hasAnyRole(roles: readonly Role[], allowed: readonly Role[]): boolean {
  return roles.some((role) => allowed.includes(role))
}

/** The role shown in the avatar menu: the most privileged one the user has. */
export function primaryRole(roles: readonly Role[]): Role {
  return (
    (['admin', 'analyst', 'developer', 'merchant'] as const).find((r) => roles.includes(r)) ??
    'merchant'
  )
}
