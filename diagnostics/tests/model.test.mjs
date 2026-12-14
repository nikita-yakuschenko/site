import assert from 'node:assert/strict'
import test from 'node:test'
import { applicationSource, captchaProviderSource, cancelledImageConsole, groupFindings, navigationCancellation, regionNavigation, runtimeSeverity, scenarioKey, webkitNavigationFetch } from '../model.ts'

test('frequency counts scenario runs, preserves browser/device profiles and repeated events', () => {
  const finding = { scenario: 'form', browser: 'webkit', fingerprint: 'same', severity: 'critical' }
  const runs = [
    { scenario: 'form @critical', browser: 'webkit-desktop', findings: [finding, finding] },
    { scenario: 'form @critical', browser: 'webkit-desktop', findings: [] },
    { scenario: 'form @critical', browser: 'webkit-mobile', findings: [finding] },
  ]
  const groups = groupFindings(runs)
  assert.equal(groups.length, 2)
  assert.equal(groups[0].syntheticFrequency, 0.5)
  assert.equal(groups[0].reproductions, 2)
  assert.equal(groups[1].syntheticFrequency, 1)
  assert.equal(scenarioKey('form @critical'), 'form')
  assert.deepEqual(groupFindings([]), [])
})

test('WebKit same-origin fetch errors remain critical outside navigation and for cross-origin failures', () => {
  const message = '/127.0.0.1:3000/api/smartcaptcha-config due to access control checks.'
  const stack = 'Fetch API cannot load http://127.0.0.1:3000/api/smartcaptcha-config due to access control checks.\n at fetch'
  const classify = (browser, navigating, origin) => webkitNavigationFetch(message, stack, browser, navigating, origin)
  assert.equal(classify('webkit-mobile', true, 'http://127.0.0.1:3000'), true)
  assert.equal(classify('webkit-mobile', false, 'http://127.0.0.1:3000'), false)
  assert.equal(classify('chromium-mobile', true, 'http://127.0.0.1:3000'), false)
  assert.equal(classify('webkit-mobile', true, 'https://avgst.ru'), false)
})

test('WebKit cancellation is ignored only during document navigation', () => {
  assert.equal(navigationCancellation('Load request cancelled', true), true)
  assert.equal(navigationCancellation('Load request cancelled', false), false)
  assert.equal(navigationCancellation('net::ERR_CONNECTION_REFUSED', true), false)
  assert.equal(navigationCancellation('NS_BINDING_ABORTED', true), true)
})

test('a Firefox decode message requires a matching recent image cancellation', () => {
  assert.equal(cancelledImageConsole('firefox-desktop', 'Image corrupt or truncated.', 20), true)
  assert.equal(cancelledImageConsole('firefox-desktop', 'Image corrupt or truncated.', -20), true)
  assert.equal(cancelledImageConsole('firefox-desktop', 'Image corrupt or truncated.'), false)
  assert.equal(cancelledImageConsole('firefox-desktop', 'Image corrupt or truncated.', 1000), false)
  assert.equal(cancelledImageConsole('chromium-desktop', 'Image corrupt or truncated.', 20), false)
})

 test('provider requires exact trusted URL, not captcha text or lookalike hostname', () => {
  assert.equal(captchaProviderSource('https://smartcaptcha.cloud.yandex.ru/react.js'), true)
  assert.equal(captchaProviderSource('https://avgst.ru/_next/captcha.js'), false)
  assert.equal(captchaProviderSource('https://smartcaptcha.cloud.yandex.ru.evil.test/react.js'), false)
  assert.equal(captchaProviderSource('captcha React error #418'), false)
 })

test('provider recovery is visible, app hydration and functional failures remain blocking', () => {
  const origin = 'https://avgst.ru'
  assert.equal(runtimeSeverity('exception', true, origin + '/_next/react.js', origin), 'critical')
  assert.equal(runtimeSeverity('exception', true, '', origin), 'critical')
  assert.equal(runtimeSeverity('exception', true, 'https://smartcaptcha.cloud.yandex.ru/react.js', origin), 'warning')
  assert.equal(runtimeSeverity('scenario-failure', false, 'https://smartcaptcha.cloud.yandex.ru/react.js', origin), 'critical')
  assert.equal(runtimeSeverity('exception', true, origin + '/captcha.js', origin), 'critical')
})

const card = 'https://avgst.ru/catalog/barnhouse-73?variant=frame#price'
const endpoint = 'https://msk.avgst.ru/api/site-region?returnTo=%2Fcatalog%2Fbarnhouse-73%3Fvariant%3Dframe%23price'
const finalRequest = 'https://msk.avgst.ru/catalog/barnhouse-73?variant=frame'
const final = finalRequest + '#price'

test('declared region navigation accepts only the endpoint then the exact project address', () => {
  const policy = regionNavigation(card)
  assert.equal(policy.navigation(final), false)
  assert.equal(policy.request(finalRequest), false)
  const plain = regionNavigation('https://avgst.ru/catalog/barnhouse-73')
  assert.equal(plain.request('https://msk.avgst.ru/api/site-region?returnTo=%2Fcatalog%2Fbarnhouse-73'), true)
  assert.equal(plain.request('https://msk.avgst.ru/catalog/barnhouse-73'), true)
  assert.equal(plain.navigation('https://msk.avgst.ru/catalog/barnhouse-73'), true)
  assert.equal(policy.request(endpoint), true)
  assert.equal(policy.navigation(endpoint), true)
  assert.equal(policy.navigation(final), false)
  assert.equal(policy.request(finalRequest), true)
  assert.equal(policy.navigation(final), true)
  assert.equal(policy.request(endpoint), false)
  assert.equal(policy.request(finalRequest), false)
})

test('region navigation rejects other domains, protocols, ports, paths and return targets', () => {
  for (const wrong of [
    endpoint.replace('msk.avgst.ru', 'evil.test'),
    endpoint.replace('msk.avgst.ru', 'msk.avgst.ru.evil.test'),
    endpoint.replace('https:', 'http:'),
    endpoint.replace('https:', 'ftp:'),
    endpoint.replace('https://', 'https://user:password@'),
    endpoint.replace('msk.avgst.ru', 'msk.avgst.ru:444'),
    endpoint.replace('/api/site-region', '/api/other'),
    endpoint.replace('barnhouse-73', 'barnhouse-74'),
    endpoint + '&extra=1',
  ]) {
    const policy = regionNavigation(card)
    assert.equal(policy.request(wrong), false, wrong)
    assert.equal(policy.navigation(wrong), false, wrong)
    assert.equal(policy.request(finalRequest), false, 'An undeclared endpoint must not unlock the card')
    assert.equal(runtimeSeverity('origin-escape', false, wrong, ['https://avgst.ru', policy.origin]), 'critical')
  }
  for (const wrong of [
    final.replace('msk.avgst.ru', 'evil.test'),
    final.replace('https:', 'http:'),
    final.replace('msk.avgst.ru', 'msk.avgst.ru:444'),
    final.replace('barnhouse-73', 'barnhouse-74'),
    final.replace('?variant=frame', ''),
    final.replace('#price', '#other'),
    card,
  ]) {
    const policy = regionNavigation(card)
    policy.request(endpoint)
    policy.request(finalRequest)
    assert.equal(policy.navigation(wrong), false, wrong)
    assert.equal(policy.request(wrong), false, wrong)
  }
  for (const wrong of [finalRequest.replace('barnhouse-73', 'barnhouse-74'), finalRequest.replace('?variant=frame', ''), finalRequest + '&extra=1']) {
    const policy = regionNavigation(card)
    policy.request(endpoint)
    assert.equal(policy.request(wrong), false, wrong)
  }
  for (const wrong of ['http://127.0.0.1:3000/catalog/barnhouse-73', 'https://avgst.ru/catalog', 'https://msk.avgst.ru/catalog/barnhouse-73'])
    assert.throws(() => regionNavigation(wrong), /production project card/)
})

test('regional runtime errors are application-critical only in the declared action', () => {
  const origins = ['https://avgst.ru', regionNavigation(card).origin]
  for (const category of ['exception', 'console-error', 'http-5xx', 'script-failure']) {
    assert.equal(applicationSource(final, origins), 'application')
    assert.equal(runtimeSeverity(category, false, final, origins), 'critical')
    assert.equal(applicationSource(final, origins[0]), 'third-party')
    assert.equal(runtimeSeverity(category, false, final, origins[0]), 'warning')
  }
  assert.equal(runtimeSeverity('origin-escape', false, final, origins[0]), 'critical')
  assert.equal(applicationSource('https://msk.avgst.ru:444/error.js', origins), 'third-party')
  assert.equal(applicationSource('not a URL', origins), 'unknown')
  const message = 'Fetch API cannot load https://msk.avgst.ru/api/config due to access control checks.'
  assert.equal(webkitNavigationFetch(message, message, 'webkit-mobile', true, origins), true)
  assert.equal(webkitNavigationFetch(message, message, 'webkit-mobile', false, origins), false)
  assert.equal(webkitNavigationFetch(message, message, 'webkit-mobile', true, origins[0]), false)
})
