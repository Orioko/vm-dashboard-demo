import http from 'node:http';

const GB = 1024 ** 3;

export const TOKEN_ID = 'dashboard@pve!read';
export const TOKEN_SECRET = 'fake-secret';

export const guest = (vmid, overrides = {}) => ({
  id: `qemu/${vmid}`,
  type: 'qemu',
  vmid,
  name: `vm-${vmid}`,
  node: 'pve1',
  status: 'running',
  template: 0,
  cpu: 0.25,
  maxcpu: 4,
  mem: 2 * GB,
  maxmem: 8 * GB,
  ...overrides,
});

export const task = (upid, overrides = {}) => ({
  upid,
  node: 'pve1',
  type: 'qmstart',
  id: '100',
  user: 'root@pam',
  starttime: 1_700_000_000,
  ...overrides,
});

export async function startFakeProxmox({ port = 0 } = {}) {
  const state = {
    failing: false,
    resources: [{ id: 'node/pve1', type: 'node', node: 'pve1', status: 'online' }, guest(100)],
    tasks: [],
    commands: [],
    refuse: null,
    responses: {
      '/cluster/status': [{ type: 'cluster', id: 'cluster', name: 'lab' }],
      '/nodes/pve1/qemu/100/config': { ostype: 'l26' },
      '/nodes/pve1/qemu/100/agent/network-get-interfaces': {
        result: [
          { name: 'lo', 'ip-addresses': [{ 'ip-address': '127.0.0.1', 'ip-address-type': 'ipv4' }] },
          { name: 'eth0', 'ip-addresses': [{ 'ip-address': '192.168.1.10', 'ip-address-type': 'ipv4' }] },
        ],
      },
    },
  };

  const answer = (path) => {
    if (path === '/cluster/resources') return state.resources;
    if (path === '/cluster/tasks') return state.tasks;
    return state.responses[path];
  };

  const server = http.createServer(async (req, res) => {
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: data ?? null }));
    };

    if (req.headers.authorization !== `PVEAPIToken=${TOKEN_ID}=${TOKEN_SECRET}`) return send(401);
    if (state.failing) return send(503);

    if (req.method !== 'GET') {
      const [, node, , vmid, command] = req.url.match(/nodes\/(\w+)\/(\w+)\/(\d+)\/(?:status\/)?(.+)$/);
      let params = '';
      for await (const chunk of req) params += chunk;
      state.commands.push([req.method === 'POST' ? '' : req.method, command, vmid, params].filter(Boolean).join(' '));
      if (state.refuse === 'drop') return req.socket.destroy();
      if (state.refuse) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ data: null, message: `${state.refuse}\n` }));
      }
      return send(200, `UPID:${node}:0001:0002:${state.commands.length}:qm${command}:${vmid}:${TOKEN_ID}:`);
    }

    const data = answer(req.url.replace('/api2/json', ''));
    return data === undefined ? send(500) : send(200, data);
  });

  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));

  return {
    state,
    url: new URL(`http://127.0.0.1:${server.address().port}`),
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
