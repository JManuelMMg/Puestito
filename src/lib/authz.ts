import { Role, User } from "@prisma/client";

/**
 * RBAC de Puestito. Los permisos se evalúan SIEMPRE en servidor.
 * Formato: "recurso:accion".
 */

const ALL_PERMISSIONS = [
  "org:read", "org:write",
  "market:read", "market:write", "market:delete",
  "stall:read", "stall:write", "stall:delete",
  "merchant:read", "merchant:write",
  "product:read", "product:write", "product:delete",
  "inventory:read", "inventory:write",
  "sale:read", "sale:write", "sale:refund",
  "order:read", "order:write",
  "payment:read", "payment:write",
  "cash:read", "cash:write",
  "report:read",
  "analytics:read",
  "user:invite", "user:manage",
  "settings:write",
] as const;

type Permission = (typeof ALL_PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  SUPER_ADMIN: [...ALL_PERMISSIONS],
  ORGANIZATION_ADMIN: [
    "org:read", "org:write",
    "market:read", "market:write", "market:delete",
    "stall:read", "stall:write", "stall:delete",
    "merchant:read", "merchant:write",
    "product:read", "product:write", "product:delete",
    "inventory:read", "inventory:write",
    "sale:read", "sale:refund",
    "order:read", "order:write",
    "payment:read",
    "cash:read",
    "report:read", "analytics:read",
    "user:invite", "user:manage",
    "settings:write",
  ],
  MARKET_ADMIN: [
    "market:read", "market:write",
    "stall:read", "stall:write", "stall:delete",
    "merchant:read", "merchant:write",
    "product:read", "product:write", "product:delete",
    "inventory:read", "inventory:write",
    "sale:read", "sale:refund",
    "order:read", "order:write",
    "payment:read",
    "cash:read",
    "report:read", "analytics:read",
    "user:invite",
  ],
  MARKET_SUPERVISOR: [
    "market:read", "stall:read", "merchant:read",
    "order:read",
    "product:read", "inventory:read",
    "sale:read", "payment:read", "cash:read",
    "report:read", "analytics:read",
  ],
  MERCHANT: [
    "stall:read", "product:read", "product:write",
    "inventory:read", "inventory:write",
    "sale:read", "sale:write",
    "order:read", "order:write",
    "payment:read", "payment:write",
    "cash:read", "cash:write",
    "report:read",
  ],
  CASHIER: [
    "stall:read", "product:read",
    "inventory:read",
    "sale:read", "sale:write",
    "order:read", "order:write",
    "payment:read", "payment:write",
    "cash:read", "cash:write",
  ],
  ANALYST: [
    "market:read", "stall:read", "merchant:read",
    "product:read", "sale:read", "order:read", "payment:read",
    "report:read", "analytics:read",
  ],
  CUSTOMER: [],
};

export function permissionsForRoles(roles: Role[]): Set<string> {
  const set = new Set<string>();
  for (const role of roles) {
    for (const p of ROLE_PERMISSIONS[role] ?? []) set.add(p);
  }
  return set;
}

export function hasPermission(roles: Role[], permission: Permission | string): boolean {
  return permissionsForRoles(roles).has(permission);
}

/** Roles que puede tener un usuario dentro de un mercado/puesto concreto. */
export const SCOPED_ROLES: Role[] = [
  "MARKET_ADMIN",
  "MARKET_SUPERVISOR",
  "MERCHANT",
  "CASHIER",
  "ANALYST",
];

export interface PuestitoPrincipal {
  userId: string;
  email: string;
  name: string;
  roles: Role[];
  organizationIds: string[];
  marketIds: string[]; // mercados donde tiene membresía con rol operativo
  stallIds: string[];  // puestos donde es miembro
  isSuperAdmin: boolean;
}

export function principalFromUser(
  user: User & {
    roles?: { role: Role }[];
    memberships?: { organizationId: string }[];
    marketMemberships?: { marketId: string }[];
    stallMemberships?: { stallId: string }[];
  },
): PuestitoPrincipal {
  const roles = (user.roles ?? []).map((r) => r.role);
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    roles,
    organizationIds: (user.memberships ?? []).map((m) => m.organizationId),
    marketIds: (user.marketMemberships ?? []).map((m) => m.marketId),
    stallIds: (user.stallMemberships ?? []).map((m) => m.stallId),
    isSuperAdmin: roles.includes("SUPER_ADMIN"),
  };
}
