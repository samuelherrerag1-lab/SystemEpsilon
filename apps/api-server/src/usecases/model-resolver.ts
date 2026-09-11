import type { ModelRef } from '@epsilon/opencode';
import type { AppContext } from '../context.js';

/** Resuelve el modelo de un rol desde su RoleBinding (hot-swap, keyless). */
export async function resolveModel(ctx: AppContext, role: string): Promise<ModelRef | undefined> {
  const binding = await ctx.repo.getRole(role);
  if (!binding || binding.modelId.length === 0) return undefined;
  return { providerId: binding.providerId, modelId: binding.modelId };
}
