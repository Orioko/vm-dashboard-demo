import http from 'node:http';
import https from 'node:https';

const REQUEST_TIMEOUT_MS = 10_000;

function describeStatus(status) {
  if (status === 401) return 'Proxmox rejected the API token';
  if (status === 403) return 'The API token has no permission for this request';
  return `Proxmox answered with HTTP ${status}`;
}

function describeFailure(error) {
  if (error.name === 'AbortError' || error.name === 'TimeoutError') return 'Proxmox did not answer in time';
  return `Cannot connect to Proxmox (${error.code ?? error.message})`;
}

export function createProxmoxClient({ url, tokenId, tokenSecret, ca, insecureTls = false }) {
  const secure = url.protocol === 'https:';
  const { request, Agent } = secure ? https : http;
  const agent = new Agent({ keepAlive: true, ...(secure && { ca, rejectUnauthorized: !insecureTls }) });
  const headers = { Authorization: `PVEAPIToken=${tokenId}=${tokenSecret}`, Accept: 'application/json' };

  function send(path) {
    return new Promise((resolve, reject) => {
      const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const req = request(new URL(`/api2/json${path}`, url), { agent, headers, signal }, async (res) => {
        try {
          const chunks = [];
          for await (const chunk of res) chunks.push(chunk);
          resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString() });
        } catch (error) {
          reject(error);
        }
      });
      req.on('error', reject);
      req.end();
    });
  }

  async function get(path) {
    let response;
    try {
      response = await send(path);
    } catch (error) {
      throw new Error(describeFailure(error), { cause: error });
    }

    if (response.status !== 200) throw new Error(describeStatus(response.status));

    try {
      return JSON.parse(response.text).data;
    } catch (error) {
      throw new Error('Proxmox returned an invalid response', { cause: error });
    }
  }

  return { get, close: () => agent.destroy() };
}
