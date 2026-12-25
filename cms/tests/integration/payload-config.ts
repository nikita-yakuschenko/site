// Payload is loaded lazily by the integration tests, before the test runner starts waiting on the
// test callback.
//
// The tsx loader transforms the module graph through an esbuild service process whose child process
// and stdio pipes are unref'd (node_modules/esbuild/lib/main.js). While a top-level await waits for
// that transform, the process can therefore have no referenced handle left, and Node aborts the
// pending import with "Detected unsettled top-level await" (exit 13) before a single test runs. Keep
// one handle referenced for the duration of the import so loading Payload never depends on
// unrelated live handles.
//
// The same keep-alive would hide a hung import behind an endless run, so the load has a hard limit:
// after LOAD_TIMEOUT_MS the handle is released and the test fails with an explicit message. 100 s
// leaves a 20 s margin to the 120 s test timeout: finally gets to clearTimeout and release the
// handle, and our message is always printed before the runner reports "Test timed out".
const LOAD_TIMEOUT_MS = 100_000

export async function loadPayloadConfig() {
  const keepAlive = setInterval(() => {}, 1000)
  let limit: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      import('../../src/payload.config').then(module => module.default),
      new Promise<never>((_, reject) => {
        limit = setTimeout(() => reject(new Error(`payload.config не загрузился за ${LOAD_TIMEOUT_MS / 1000} с`)), LOAD_TIMEOUT_MS)
      }),
    ])
  } finally {
    clearInterval(keepAlive)
    clearTimeout(limit)
  }
}
