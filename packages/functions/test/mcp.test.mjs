// Runs against the compiled code in dist: `pnpm --filter @groceries-list/functions test`.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { afterEach, beforeEach, test } from 'node:test';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { bearerToken, hashToken, isAgentId, newAgentCredentials } from '../dist/agents.js';
import { GroceryList } from '../dist/grocery-list.js';
import { createMcpEndpoint } from '../dist/mcp.js';

const { token } = newAgentCredentials();
let items, groups, server, url;

const storage = {
  items: async () => items.map((item) => ({ ...item })),
  groups: async () => groups,
  setActive: async (ids, active) => {
    for (const item of items) if (ids.includes(item.id)) item.active = active;
  },
  create: async (item) => !!items.push({ id: `new${items.length}`, active: true, modified: 9, ...item }),
};

beforeEach(async () => {
  items = [
    { id: '1', name: 'Piim', active: false, groupId: 'dairy', modified: 1 },
    { id: '2', name: 'Õunad', active: true, groupId: 'gone', modified: 1, description: '1 kg' },
    { id: '3', name: 'Või', active: false, modified: 1 },
  ];
  groups = [{ id: 'dairy', name: 'Piimatooted' }];
  const endpoint = createMcpEndpoint(async (given) => (given === token ? new GroceryList(storage) : null));
  // Cloud Functions passes requests on with an already parsed body.
  server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    if (chunks.length) req.body = JSON.parse(Buffer.concat(chunks).toString());
    await endpoint(req, res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}/mcp`;
});
afterEach(() => server.close());

async function connect(mode = { pin: '2026-07-28' }, given = token) {
  const client = new Client({ name: 'test', version: '1.0.0' }, { versionNegotiation: { mode } });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { authProvider: { token: async () => given } }));
  return client;
}

async function call(name, args = {}, mode = undefined) {
  const client = await connect(mode);
  try {
    const result = await client.callTool({ name, arguments: args });
    return { isError: result.isError === true, value: () => JSON.parse(result.content[0].text) };
  } finally {
    await client.close();
  }
}

test('without a valid token there is no access', async () => {
  for (const authorization of [null, 'Bearer x', token, `Bearer ${newAgentCredentials().token}`]) {
    const headers = { 'Content-Type': 'application/json', ...(authorization ? { Authorization: authorization } : {}) };
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });
    assert.equal((await fetch(url, { method: 'POST', headers, body })).status, 401);
  }
  assert.equal((await fetch(url)).status, 401);
  await assert.rejects(connect(undefined, newAgentCredentials().token));
});

test('credentials: the hash belongs to the token, and agents are recognisable', () => {
  const credentials = newAgentCredentials();
  assert.equal(hashToken(credentials.token), credentials.tokenHash);
  assert.ok(!credentials.tokenHash.includes(credentials.token));
  assert.equal(bearerToken(`Bearer ${credentials.token}`), credentials.token);
  assert.ok(isAgentId(credentials.agentId));
  assert.ok(!isAgentId('k3Jd82hsKQb1YtWm0PzXcVnA9sE2'));
});

test('offers the five tools, to clients of the new and the old protocol', async () => {
  for (const [mode, era] of [[undefined, 'modern'], ['legacy', 'legacy']]) {
    const client = await connect(mode);
    assert.equal(client.getProtocolEra(), era);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((tool) => tool.name).sort(), [
      'add_items',
      'create_item',
      'list_items',
      'list_known_items',
      'remove_items',
    ]);
    await client.close();
  }
  assert.deepEqual((await call('add_items', { names: ['piim'] }, 'legacy')).value().added, ['Piim']);
});

test('lists what is on the list, and separately everything that is known', async () => {
  assert.deepEqual((await call('list_items')).value(), {
    items: [{ name: 'Õunad', category: null, description: '1 kg' }],
  });
  assert.deepEqual((await call('list_known_items')).value(), {
    items: [
      { name: 'Piim', category: 'Piimatooted', onList: false },
      { name: 'Või', category: null, onList: false },
      { name: 'Õunad', category: null, onList: true },
    ],
    categories: ['Piimatooted'],
  });
});

test('adds known items only, whatever the case and spacing', async () => {
  const added = await call('add_items', { names: [' piim ', 'PIIM', 'õunad', 'Draakonivili'] });
  assert.deepEqual(added.value(), { added: ['Piim'], alreadyOnList: ['Õunad'], unknown: ['Draakonivili'] });
  assert.equal(items.length, 3);
  assert.equal(items[0].active, true);
});

test('removing marks as done and keeps the item', async () => {
  const removed = await call('remove_items', { names: ['õunad', 'piim', 'xyz'] });
  assert.deepEqual(removed.value(), { removed: ['Õunad'], notOnList: ['Piim'], unknown: ['xyz'] });
  assert.equal(items.length, 3);
  assert.equal(items[1].active, false);
});

test('of items with the same name, the one on the list is used', async () => {
  items.push({ id: '4', name: 'piim', active: true, modified: 0 }, { id: '5', name: 'piim', active: false, modified: 5 });
  assert.deepEqual((await call('add_items', { names: ['Piim'] })).value().added, []);
  await call('remove_items', { names: ['Piim'] });
  assert.ok(items.filter((item) => item.name.toLowerCase() === 'piim').every((item) => !item.active));
  await call('add_items', { names: ['Piim'] });
  assert.deepEqual(items.filter((item) => item.active).map((item) => item.id), ['2', '5']);
});

test('removes every item with the name, and reports the name once', async () => {
  items.push({ id: '4', name: 'Õunad', active: true, modified: 3 }, { id: '5', name: 'õunad', active: false, modified: 5 });
  assert.deepEqual((await call('remove_items', { names: ['Õunad', 'õunad'] })).value(), {
    removed: ['Õunad'],
    notOnList: [],
    unknown: [],
  });
  assert.deepEqual((await call('list_items')).value(), { items: [] });
});

test('known names can be of any length, new ones cannot', async () => {
  const long = 'x'.repeat(500);
  items.push({ id: '4', name: long, active: true, modified: 1 });
  assert.deepEqual((await call('remove_items', { names: [long, 'Õunad'] })).value().removed, [long, 'Õunad']);
  assert.deepEqual((await call('add_items', { names: [long] })).value().added, [long]);
  assert.ok((await call('create_item', { name: 'y'.repeat(101) })).isError);
  assert.equal(items.length, 4);
});

test('creates an item with a category, but never a second one with the same name', async () => {
  assert.deepEqual((await call('create_item', { name: ' Kohuke ', category: 'piimatooted' })).value(), { created: true, name: 'Kohuke' });
  assert.equal(items.at(-1).groupId, 'dairy');
  assert.deepEqual((await call('create_item', { name: 'või' })).value(), { created: false, name: 'Või' });
  assert.equal(items.length, 4);
  assert.equal(items[2].active, true);
});

test('an unknown category creates nothing and returns the known ones', async () => {
  const refused = await call('create_item', { name: 'Kohuke', category: 'Aed' });
  assert.ok(refused.isError);
  assert.deepEqual(refused.value().categories, ['Piimatooted']);
  assert.equal(items.length, 3);
});

test('invalid arguments change nothing', async () => {
  for (const args of [{}, { names: [] }, { names: [''] }, { names: Array(51).fill('piim') }]) {
    assert.ok((await call('add_items', args)).isError);
  }
  assert.equal(items[0].active, false);
});
