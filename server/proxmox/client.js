import http from 'node:http';
import https from 'node:https';

const REQUEST_TIMEOUT_MS = 10_000;

function describeStatus(status) {
  if (status === 401) return 'Proxmox rejected the API token';
  if (status === 403) return 'The API token has no permission for this request';
  return `Proxmox answered with HTTP ${status}`;
}

// Proxmox explains a refused command in the body or, for older versions, in the HTTP status line.
function describeRefusal({ status, statusText, text }) {
  if (status === 401) return describeStatus(status);
  try {
    const { message } = JSON.parse(text);
    if (typeof message === 'string' && message.trim()) return message.trim();
  } catch {
    // Not JSON, so only the status line is left.
  }
  return statusText || describeStatus(status);
}

function describeFailure(error) {
  if (error.name === 'AbortError' || error.name === 'TimeoutError') return 'Proxmox did not answer in time';
  return `Cannot connect to Proxmox (${error.code ?? error.message})`;
}

export function createProxmoxClient({ url, tokenId, tokenSecret, ca, insecureTls = false }) {
  const secure = url.protocol === 'https:';
  const { request, Agent } = secure ? https : http;
  const tls = secure ? { ca, rejectUnauthorized: !insecureTls } : {};
  const agent = new Agent({ keepAlive: true, ...tls });
  // A kept-alive socket may be closed by the server just as a command is sent, leaving its outcome unknown.
  const commandAgent = new Agent({ keepAlive: false, ...tls });
  const headers = { Authorization: `PVEAPIToken=${tokenId}=${tokenSecret}`, Accept: 'application/json' };

  function send(method, path, { params, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
    return new Promise((resolve, reject) => {
      const signal = AbortSignal.timeout(timeoutMs);
      const body = params && new URLSearchParams(params).toString();
      const options = {
        method,
        agent: method === 'GET' ? agent : commandAgent,
        headers: body ? { ...headers, 'Content-Type': 'application/x-www-form-urlencoded' } : headers,
        signal,
      };
      const req = request(new URL(`/api2/json${path}`, url), options, async (res) => {
        try {
          const chunks = [];
          for await (const chunk of res) chunks.push(chunk);
          resolve({ status: res.statusCode, statusText: res.statusMessage, text: Buffer.concat(chunks).toString() });
        } catch (error) {
          reject(error);
        }
      });
      req.on('error', (error) => reject(Object.assign(error, { staleSocket: req.reusedSocket })));
      req.end(body);
    });
  }

  async function exchange(method, path, options) {
    try {
      return await send(method, path, options).catch((error) => {
        // Proxmox closes idle connections after a few seconds, sometimes just as the next request goes out.
        if (method === 'GET' && error.staleSocket && error.code === 'ECONNRESET') return send(method, path, options);
        throw error;
      });
    } catch (error) {
      throw new Error(describeFailure(error), { cause: error });
    }
  }

  function readData({ text }) {
    try {
      return JSON.parse(text).data;
    } catch (error) {
      throw new Error('Proxmox returned an invalid response', { cause: error });
    }
  }

  async function get(path, options) {
    const response = await exchange('GET', path, options);
    if (response.status !== 200) throw new Error(describeStatus(response.status));
    return readData(response);
  }

  // Starts a Proxmox task and returns its id. `answered` on an error means that the command was refused;
  // without it nobody knows whether the command was carried out.
  async function command(method, path, params) {
    const response = await exchange(method, path, { params });
    if (response.status !== 200) throw Object.assign(new Error(describeRefusal(response)), { answered: true });

    const taskId = readData(response);
    if (typeof taskId !== 'string') throw new Error('Proxmox did not return a task');
    return taskId;
  }

  function close() {
    agent.destroy();
    commandAgent.destroy();
  }

  return { get, command, close };
}
