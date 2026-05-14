// Quick upload bandwidth probe used as a pre-flight check before "Go Live".
//
// We POST ~1 MB of zeros to Cloudflare's public upload-speed endpoint and
// measure wall time. This gives a rough but useful estimate within 2-4 seconds
// on most connections. Cloudflare's endpoint is anycast + free + needs no auth.
//
// The number returned is the measured upload throughput in bits-per-second.
// If the probe fails (timeout, no network, blocked DNS), we return null —
// callers should treat that as "unknown" and let the user proceed.

const TEST_BYTES = 1_000_000; // 1 MB — enough for a useful sample on ~1 Mbps+
const TEST_URL = 'https://speed.cloudflare.com/__up';
const TIMEOUT_MS = 8000;

export async function measureUploadBps() {
  // Build a 1 MB payload of zeros. Uint8Array is fine as a fetch body in RN.
  const body = new Uint8Array(TEST_BYTES);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  const start = Date.now();
  try {
    const response = await fetch(TEST_URL, {
      method: 'POST',
      body,
      headers: {'Content-Type': 'application/octet-stream'},
      signal: controller.signal,
    });
    if (!response.ok) return null;
    // Drain the response so the timing reflects the full RTT.
    await response.text();
    const elapsed = (Date.now() - start) / 1000;
    if (elapsed <= 0) return null;
    return Math.round((TEST_BYTES * 8) / elapsed);
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

// Returns one of: 'ok' (>= 1.5x target), 'borderline' (1.0–1.5x), 'low' (<1x),
// or 'unknown' if the probe failed. Callers can use this to decide whether to
// warn the user.
export function classifyBandwidth(measuredBps, targetBps) {
  if (!measuredBps) return 'unknown';
  const ratio = measuredBps / targetBps;
  if (ratio >= 1.5) return 'ok';
  if (ratio >= 1.0) return 'borderline';
  return 'low';
}
