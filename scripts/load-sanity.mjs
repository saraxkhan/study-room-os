/**
 * Configurable load-sanity check for staging/local deployments.
 * Usage: WEB_URL=http://localhost:3000 COLLAB_URL=http://localhost:1234 node scripts/load-sanity.mjs
 */

const WEB_URL = (process.env.WEB_URL || 'http://localhost:3000').replace(/\/+$/, '');
const COLLAB_URL = (process.env.COLLAB_URL || 'http://localhost:1234').replace(/\/+$/, '');
const CONCURRENCY = Number.parseInt(process.env.LOAD_CONCURRENCY || '20', 10);
const TOTAL_REQUESTS = Number.parseInt(process.env.LOAD_TOTAL || '50', 10);

async function probeEndpoint(label, url) {
  const latencies = [];
  let failures = 0;

  const worker = async (count) => {
    for (let i = 0; i < count; i++) {
      const start = performance.now();
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) failures++;
      } catch {
        failures++;
      } finally {
        latencies.push(performance.now() - start);
      }
    }
  };

  const perWorker = Math.ceil(TOTAL_REQUESTS / CONCURRENCY);
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker(perWorker)));
  latencies.sort((a, b) => a - b);

  const p50 = latencies[Math.floor(latencies.length * 0.5)] ?? 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
  const max = latencies[latencies.length - 1] ?? 0;

  console.log(
    JSON.stringify({
      target: label,
      url,
      totalRequests: latencies.length,
      failures,
      p50Ms: Math.round(p50),
      p95Ms: Math.round(p95),
      maxMs: Math.round(max),
    }),
  );
  return failures;
}

async function main() {
  console.log(`Running load-sanity (concurrency=${CONCURRENCY}, total=${TOTAL_REQUESTS})...`);
  const webFailures = await probeEndpoint('web-health', `${WEB_URL}/api/health`);
  const collabFailures = await probeEndpoint('collab-health', `${COLLAB_URL}/health`);
  if (webFailures > 0 || collabFailures > 0) {
    process.exitCode = 1;
  }
}

void main();
