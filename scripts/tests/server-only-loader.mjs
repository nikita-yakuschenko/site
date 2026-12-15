// Match Next's server-only marker alias without adding a runtime dependency.
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier === 'server-only' ? 'next/dist/compiled/server-only/empty.js' : specifier, context)
  } catch (error) {
    // Match the extensionless local TypeScript imports used by site resolvers.
    if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.ts`, context)
    throw error
  }
}
