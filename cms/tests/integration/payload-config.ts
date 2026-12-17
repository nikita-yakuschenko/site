// Payload is loaded lazily by the integration tests, before the test runner starts waiting on the
// test callback.
//
// The tsx loader transforms the module graph through an esbuild service process whose child process
// and stdio pipes are unref'd (node_modules/esbuild/lib/main.js). While a top-level await waits for
// that transform, the process can therefore have no referenced handle left, and Node aborts the
// pending import with "Detected unsettled top-level await" (exit 13) before a single test runs. Keep
// one handle referenced for the duration of the import so loading Payload never depends on
// unrelated live handles.
export async function loadPayloadConfig() {
  const keepAlive = setInterval(() => {}, 1000)
  try {
    return (await import('../../src/payload.config')).default
  } finally {
    clearInterval(keepAlive)
  }
}
