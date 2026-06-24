/**
 * Tiny HTTP helpers built on `curl`.
 *
 * Node's built-in fetch (undici) ignores the HTTPS_PROXY environment variable,
 * so in proxied sandboxes (like Claude Code web sessions) direct fetch is
 * blocked. curl honors HTTPS_PROXY and the system CA bundle, so we shell out to
 * it. This also works fine on a normal machine with direct network access.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileP = promisify(execFile);
const UA = 'sd-catalog-update';

/** GET the URL and return the response body as text. Throws on HTTP error. */
export async function getText(url) {
  const { stdout } = await execFileP(
    'curl',
    ['-fsSL', '--retry', '2', '-H', `User-Agent: ${UA}`, url],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  return stdout;
}

/** GET the URL and parse JSON. */
export async function getJSON(url) {
  return JSON.parse(await getText(url));
}

/**
 * Return the HTTP status code for a GET (body discarded), or 0 if the request
 * could not be made at all (DNS/connect/proxy failure).
 */
export async function getStatus(url) {
  try {
    const { stdout } = await execFileP(
      'curl',
      ['-sS', '-o', '/dev/null', '-w', '%{http_code}', '-H', `User-Agent: ${UA}`, url],
      { maxBuffer: 1024 * 1024 },
    );
    return parseInt(stdout.trim(), 10) || 0;
  } catch {
    return 0;
  }
}
