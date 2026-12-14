import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

const [input, log, output] = process.argv.slice(2);
mkdirSync(output, { recursive: true });

// Publish selected result fields. Captured console output and raw runner JSON stay local.
const privateValues = Object.entries(process.env)
  .filter(
    ([name, value]) =>
      /token|secret|password|credential|private.?key|database_url/i.test(name) &&
      value?.length >= 8,
  )
  .map(([, value]) => value);
function sanitize(value, limit = 12000) {
  let result = stripVTControlCharacters(String(value));
  for (const secret of privateValues) result = result.replaceAll(secret, '[redacted]');
  if (process.env.GITHUB_WORKSPACE) result = result.replaceAll(process.env.GITHUB_WORKSPACE, '.');
  return result
    .replace(/-----BEGIN [^-]+-----[\s\S]*?-----END [^-]+-----/g, '[key redacted]')
    .replace(/\b(?:https?|postgres(?:ql)?|redis):\/\/[^\s"'<>]+/gi, '[URL redacted]')
    .replace(/\bbearer\s+[^\s"',;]+/gi, 'Bearer [redacted]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, '[JWT redacted]')
    .replace(
      /^.*(?:authorization|cookie|password|private.?key|access.?token|refresh.?token|api.?key)["']?\s*[:=].*$/gim,
      '[credential line redacted]',
    )
    .slice(0, limit);
}

let report;
let failures;
try {
  const raw = JSON.parse(readFileSync(input, 'utf8'));
  if (!Array.isArray(raw.testResults)) throw new Error('Missing test results');
  const suites = raw.testResults.map((suite) => ({
    file: sanitize(suite.name),
    status: suite.status,
    durationMs: suite.endTime - suite.startTime,
    error: suite.status === 'failed' && suite.message ? sanitize(suite.message) : undefined,
    tests: suite.assertionResults.map((test) => ({
      name: sanitize(test.fullName),
      status: test.status,
      durationMs: test.duration,
      failures: (test.failureMessages ?? []).map((failure) => sanitize(failure)),
    })),
  }));
  report = {
    success: raw.success,
    total: raw.numTotalTests,
    passed: raw.numPassedTests,
    failed: raw.numFailedTests,
    pending: raw.numPendingTests,
    suites,
  };
  failures = suites.flatMap((suite) => [
    ...(suite.error ? [suite.file, suite.error] : []),
    ...suite.tests
      .filter((test) => test.status === 'failed')
      .map((test) => [suite.file, test.name, ...test.failures].join('\n')),
  ]);
  if (!raw.success && !failures.length)
    failures.push('Vitest reported an unsuccessful run. See the test step log for runner errors.');
} catch {
  report = {
    success: false,
    error: 'Vitest did not produce a usable JSON report. See the job log.',
  };
  failures = [report.error];
  process.exitCode = 1;
}

// Include sanitized stderr and stdout on failure (e.g. Prisma errors logged by the
// service can explain an assertion failure without appearing in Vitest's JSON).
if (!report.success) {
  try {
    failures.push(
      'Vitest output (first 1 MiB after redaction)',
      sanitize(readFileSync(log, 'utf8'), 1024 * 1024),
    );
  } catch {
    failures.push('No Vitest output captured. See the job log.');
  }
}

writeFileSync(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
writeFileSync(join(output, 'failures.log'), (failures.join('\n\n') || 'No test failures.') + '\n');
