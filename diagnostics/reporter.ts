import { mkdirSync, writeFileSync } from 'node:fs'
import { relative } from 'node:path'
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter'
import { groupFindings, scenarioKey, type DiagnosticRun, type Finding } from './model'

class DiagnosticReporter implements Reporter {
  private runs: DiagnosticRun[] = []
  private cases = new Map<string, { browser: string; scenario: string; statuses: string[] }>()
  onTestEnd(test: TestCase, result: TestResult) {
    const attachment = result.attachments.find(item => item.name === 'browser-diagnostics')
    let findings: Finding[] = []
    try { findings = attachment?.body ? JSON.parse(attachment.body.toString()) : [] } catch { /* Retain test result. */ }
    this.runs.push({
      scenario: scenarioKey(test.title),
      browser: test.parent.project()?.name || 'unknown',
      status: result.status,
      findings,
      errors: result.errors.map(error => (error.message || '').slice(0, 3000)),
      screenshot: relativePath(result.attachments.find(item => item.name === 'failure-screenshot')?.path),
      trace: relativePath(result.attachments.find(item => item.name === 'trace')?.path),
    })
    const caseResult = this.cases.get(test.id) || { browser: test.parent.project()?.name || 'unknown', scenario: scenarioKey(test.title), statuses: [] }
    caseResult.statuses.push(result.status)
    this.cases.set(test.id, caseResult)
  }
  onEnd() {
    const findings = groupFindings(this.runs)
    const cases = [...this.cases.values()]
    const lastStatus = (caseResult: { statuses: string[] }) => caseResult.statuses[caseResult.statuses.length - 1]
    // A retried scenario that failed at least once is still a signal. Name it, so a
    // green run (Playwright exits 0 on flaky) cannot absorb a render degradation.
    const flaky = cases.filter(caseResult => caseResult.statuses.length > 1 && lastStatus(caseResult) === 'passed'
      && caseResult.statuses.some(status => status !== 'passed'))
    const count = (status: string) => cases.filter(caseResult => lastStatus(caseResult) === status).length

    mkdirSync('diagnostics-results', { recursive: true })
    writeFileSync('diagnostics-results/diagnostics.json', JSON.stringify({
      generatedAt: new Date().toISOString(),
      revision: process.env.GITHUB_SHA || 'local',
      target: process.env.DIAG_TARGET || 'local',
      captcha: process.env.DIAG_TARGET === 'production' ? 'real-provider' : 'browser-fixture',
      note: 'Synthetic runs only; frequencies are not Yandex Metrica visit rates.',
      runs: this.runs,
      findings,
    }, null, 2))
    const lines = [
      '# Browser diagnostics',
      '',
      `Runs: ${cases.length}; passed: ${count('passed')}; failed: ${count('failed')}; skipped: ${count('skipped')}; grouped findings: ${findings.length}.`,
      flaky.length
        ? `Flaky: ${flaky.length} — ${flaky.map(caseResult => `[${caseResult.browser}] ${caseResult.scenario}`).join('; ')}.`
        : 'Flaky: 0.',
      '',
      '| Severity | Browser | Scenario | Category | Count | Synthetic frequency | Message |',
      '|---|---|---|---|---:|---:|---|',
      ...findings.map(f => `| ${f.severity} | ${f.browser} | ${f.scenario.replace(/\|/g, '/')} | ${f.category} | ${f.reproductions} | ${Math.round(f.syntheticFrequency * 100)}% | ${f.message.replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 140)} |`),
    ]
    writeFileSync('diagnostics-results/summary.md', lines.join('\n'))
  }
}

function relativePath(path?: string) {
  return path ? relative(process.cwd(), path).replaceAll('\\', '/') : undefined
}

export default DiagnosticReporter
