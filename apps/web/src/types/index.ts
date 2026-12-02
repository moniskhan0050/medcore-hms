import type { Permission, Role } from '@medcore/types';
import type { LucideIcon } from 'lucide-react';

/**
 * Web-only types. API request/response shapes and enums are shared with the backend
 * through `@medcore/types` (packages/types) so the two sides cannot drift.
 */
export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown when the role holds this permission (from the shared RBAC matrix). */
  permission?: Permission;
  roles?: Role[];
  /** Sidebar section; ungrouped items sit at the top. */
  group?: 'Clinical' | 'Operations' | 'Finance' | 'Account';
}
