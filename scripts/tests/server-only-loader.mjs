// Match Next's server-only marker alias without adding a runtime dependency.
// Node needs the extension Next's bundler adds for the extensionless cache entry.
const alias = { 'server-only': 'next/dist/compiled/server-only/empty.js', 'next/cache': 'next/cache.js', 'next/headers': 'next/headers.js', 'next/server': 'next/server.js' }
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(alias[specifier] ?? specifier, context)
  } catch (error) {
    // Match the extensionless local TypeScript imports used by site resolvers.
    if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.ts`, context)
    throw error
  }
}
