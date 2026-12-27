import crypto from 'crypto';
import admin from 'firebase-admin';
import { hashToken, type AgentData } from './agents.js';
import { GroceryList, normalize, type ListStorage } from './grocery-list.js';

const ALREADY_EXISTS = 6; // gRPC status code

/** Writes the same fields as the web app, so that its timestamp-based sync notices the changes. */
function firestoreStorage(db: admin.firestore.Firestore, listId: string): ListStorage {
  const items = db.collection(`lists/${listId}/items`);
  const now = admin.firestore.FieldValue.serverTimestamp;

  return {
    async items() {
      const snapshot = await items.get();
      return snapshot.docs
        .filter((doc) => !doc.get('deleted') && typeof doc.get('name') === 'string')
        .map((doc) => ({
          id: doc.id,
          name: doc.get('name'),
          active: doc.get('active') === true,
          groupId: doc.get('groupId'),
          description: doc.get('description'),
          modified: doc.updateTime.toMillis(),
        }));
    },
    async groups() {
      const snapshot = await db.collection(`lists/${listId}/groups`).get();
      return snapshot.docs
        .filter((doc) => !doc.get('deleted') && typeof doc.get('name') === 'string')
        .map((doc) => ({ id: doc.id, name: doc.get('name') }));
    },
    async setActive(itemIds, active) {
      const batch = db.batch();
      for (const id of itemIds) {
        // Like the app, adding an item again clears its old description.
        batch.update(items.doc(id), { active, modified: now(), ...(active ? { added: now(), description: null } : {}) });
      }
      await batch.commit();
    },
    async create(item) {
      const name = normalize(item.name);
      // The ID comes from the name, so that of overlapping calls only one can create the item.
      // An ID stays taken when its item is renamed or soft-deleted; then the next one is tried.
      for (let attempt = 0; ; attempt++) {
        const ref = items.doc(crypto.createHash('sha256').update(`${attempt}:${name}`).digest('hex'));
        try {
          await ref.create({ ...item, active: true, modified: now(), added: now() });
          return true;
        } catch (error) {
          if ((error as { code?: unknown }).code !== ALREADY_EXISTS) throw error;
        }
        const existing = await ref.get();
        if (existing.exists && !existing.get('deleted') && normalize(existing.get('name') ?? '') === name) return false;
      }
    },
  };
}

/** Removing the agent from the list's `acl` ends its access at once. */
export async function authenticateAgent(token: string): Promise<GroceryList | null> {
  const db = admin.firestore();
  const agent = (await db.collection('agents').doc(hashToken(token)).get()).data() as AgentData | undefined;
  if (!agent) return null;
  const list = await db.collection('lists').doc(agent.listId).get();
  if (!list.get('acl')?.includes(agent.agentId)) return null;
  return new GroceryList(firestoreStorage(db, agent.listId));
}
