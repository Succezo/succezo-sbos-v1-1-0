import { AsyncLocalStorage } from 'node:async_hooks';

export const tenantScope = new AsyncLocalStorage<string>();
export function currentTenantId(): string {
  return tenantScope.getStore() || 'default-workspace';
}
