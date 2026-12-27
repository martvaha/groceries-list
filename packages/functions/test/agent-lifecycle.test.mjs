// From the repo root, run pnpm exec firebase emulators:exec --only firestore --project demo-groceries "pnpm --filter @groceries-list/functions test"
import assert from 'node:assert/strict';
import { test } from 'node:test';
import admin from 'firebase-admin';
import { hashToken } from '../dist/agents.js';
import { authenticateAgent } from '../dist/firestore-list.js';

const emulator = process.env.FIRESTORE_EMULATOR_HOST && process.env.GCLOUD_PROJECT === 'demo-groceries';
const skip = emulator ? false : 'Requires the demo-groceries Firestore emulator';

test(
  'agent revocation and list deletion stay scoped to the issuing list',
  { skip },
  async () => {
    const { createAgent, onListDeleted, removeMember } = await import('../dist/index.js');
    const db = admin.firestore();
    const auth = { uid: 'owner' };
    const original = db.collection('lists').doc();
    const copy = db.collection('lists').doc();
    const issue = async (list) => {
      const { token } = await createAgent.run({ auth, data: { listId: list.id, name: 'Assistant' } });
      const ref = db.collection('agents').doc(hashToken(token));
      return { token, ref, id: (await ref.get()).get('agentId') };
    };
    const remove = (list, agent) => removeMember.run({ auth, data: { listId: list.id, memberUid: agent.id } });
    const owner = { owner: auth.uid, acl: [auth.uid] };

    await original.set(owner);
    const first = await issue(original);
    const second = await issue(original);
    await copy.set({ owner: auth.uid, acl: [auth.uid, first.id, second.id] });
    await remove(copy, first);
    assert.ok(await authenticateAgent(first.token));

    await assert.rejects(removeMember.run({ auth, data: { listId: original.id + '/', memberUid: first.id } }), {
      code: 'invalid-argument',
    });
    await remove(original, first);
    assert.equal((await first.ref.get()).exists, false);
    assert.equal((await original.collection('members').doc(first.id).get()).exists, false);
    assert.equal(await authenticateAgent(first.token), null);
    assert.ok(await authenticateAgent(second.token));

    const a = await issue(copy);
    const b = await issue(copy);
    const event = { params: { listId: copy.id }, data: await copy.get() };
    await copy.delete();
    assert.equal(await authenticateAgent(a.token), null);

    await copy.set(owner);
    const replacement = await issue(copy);
    await onListDeleted.run(event);
    await onListDeleted.run(event);
    assert.equal((await a.ref.get()).exists, false);
    assert.equal((await b.ref.get()).exists, false);
    assert.ok(await authenticateAgent(second.token));
    assert.ok(await authenticateAgent(replacement.token));
  },
);

test('a person who leaves takes along the agents they created', { skip }, async () => {
  const { createAgent, removeMember } = await import('../dist/index.js');
  const db = admin.firestore();
  const list = db.collection('lists').doc();
  const issue = async (uid) =>
    (await createAgent.run({ auth: { uid }, data: { listId: list.id, name: 'Assistant' } })).token;
  await list.set({ owner: 'a', acl: ['a', 'b', 'c'] });
  const tokens = [await issue('a'), await issue('a')];
  const agentIds = (await list.get()).get('acl').slice(3);

  // Others can leave without any effect on the agents.
  await removeMember.run({ auth: { uid: 'c' }, data: { listId: list.id, memberUid: 'c' } });
  assert.ok(await authenticateAgent(tokens[0]));

  await removeMember.run({ auth: { uid: 'a' }, data: { listId: list.id, memberUid: 'a' } });
  assert.deepEqual((await list.get()).get('acl'), ['b']);
  assert.equal((await list.get()).get('owner'), 'b');
  for (const token of tokens) {
    assert.equal(await authenticateAgent(token), null);
    assert.equal((await db.collection('agents').doc(hashToken(token)).get()).exists, false);
  }
  for (const id of agentIds) assert.equal((await list.collection('members').doc(id).get()).exists, false);

  assert.ok(await authenticateAgent(await issue('b')));
});

test('overlapping calls create an item once, and a freed name can be used again', { skip }, async () => {
  const { createAgent } = await import('../dist/index.js');
  const list = admin.firestore().collection('lists').doc();
  await list.set({ owner: 'a', acl: ['a'] });
  const { token } = await createAgent.run({ auth: { uid: 'a' }, data: { listId: list.id, name: 'Assistant' } });
  const groceries = await authenticateAgent(token);
  const create = async () => {
    const results = await Promise.all(['Kohuke', 'kohuke', ' KOHUKE '].map((name) => groceries.create(name)));
    assert.equal(results.filter((result) => result.created).length, 1);
  };
  const onList = async () => (await groceries.current()).items.map((item) => item.name.toLowerCase());

  await create();
  assert.deepEqual(await onList(), ['kohuke']);

  const [first] = (await list.collection('items').get()).docs;
  await first.ref.update({ name: 'Juust' });
  await create();
  assert.deepEqual(await onList(), ['juust', 'kohuke']);

  const second = (await list.collection('items').get()).docs.find((doc) => doc.id !== first.id);
  await second.ref.update({ deleted: true });
  await create();
  assert.deepEqual(await onList(), ['juust', 'kohuke']);
  assert.equal((await first.ref.get()).get('name'), 'Juust');
});

// Through the REST API, because the admin SDK bypasses the rules. The emulator accepts unsigned tokens.
test('rules: on a list without an owner, only the first member can be set as owner', { skip }, async () => {
  const db = admin.firestore();
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const update = async (list, uid, field, value) => {
    const token = `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ sub: uid, user_id: uid })}.`;
    const url = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/demo-groceries/databases/(default)/documents/${list.path}?updateMask.fieldPaths=${field}`;
    const response = await fetch(url, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { [field]: { stringValue: value } } }),
    });
    return response.status;
  };

  const old = db.collection('lists').doc();
  await old.set({ name: 'Old', acl: ['a', 'b'] });
  assert.equal(await update(old, 'b', 'owner', 'b'), 403);
  assert.equal(await update(old, 'b', 'name', 'Renamed'), 200);
  assert.equal(await update(old, 'a', 'owner', 'a'), 200);
  assert.equal(await update(old, 'b', 'owner', 'b'), 403);
  assert.equal(await update(old, 'b', 'name', 'Again'), 200);
  assert.equal(await update(old, 'c', 'name', 'No'), 403);
});
