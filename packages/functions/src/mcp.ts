import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { bearerToken } from './agents.js';
import { GroceryList, UnknownCategoryError } from './grocery-list.js';

/** The list that a token belongs to, or null if the token gives no access (any more). */
export type Authenticate = (token: string) => Promise<GroceryList | null>;

// The app does not limit names, so only the name of a new item has a maximum length.
const knownName = z.string().trim().min(1);
const newName = knownName.max(100);
const names = z.object({
  names: z.array(knownName).min(1).max(50).describe('Item names exactly as list_known_items returns them.'),
});

const result = (value: object) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] });

function createServer(list: GroceryList): McpServer {
  const server = new McpServer({ name: 'groceries-list', version: '1.0.0' });

  server.registerTool(
    'list_items',
    { description: 'Items on the shopping list now.', annotations: { readOnlyHint: true } },
    async () => result(await list.current()),
  );
  server.registerTool(
    'list_known_items',
    {
      description:
        'Every item ever entered, whether on the list now or not, and all categories. Almost everything people add is one of these, so match what they say against it. Suitable for caching.',
      annotations: { readOnlyHint: true },
    },
    async () => result(await list.known()),
  );
  server.registerTool(
    'add_items',
    {
      description: 'Put known items on the shopping list. Names that are not known are returned in "unknown" and not added.',
      inputSchema: names,
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    async (input) => result(await list.add(input.names)),
  );
  server.registerTool(
    'remove_items',
    {
      description: 'Take items off the shopping list by marking them as done. They stay known.',
      inputSchema: names,
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    async (input) => result(await list.remove(input.names)),
  );
  server.registerTool(
    'create_item',
    {
      description:
        'Rarely needed: create an item that is not in list_known_items, and put it on the list. Ask the user first. For a known item use add_items.',
      inputSchema: z.object({
        name: newName,
        category: knownName.optional().describe('One of the categories from list_known_items. Leave out if none fits.'),
      }),
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    async (input) => {
      try {
        return result(await list.create(input.name, input.category));
      } catch (error) {
        if (!(error instanceof UnknownCategoryError)) throw error;
        return { ...result({ error: 'Unknown category', categories: error.categories }), isError: true };
      }
    },
  );
  return server;
}

/** Stateless: every request brings its token and gets a server for that token's list only. */
export function createMcpEndpoint(authenticate: Authenticate) {
  return async (req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> => {
    const token = bearerToken(req.headers.authorization);
    const list = token && (await authenticate(token));
    if (!list) {
      res.writeHead(401, { 'Content-Type': 'application/json', 'WWW-Authenticate': 'Bearer' });
      res.end(JSON.stringify({ error: 'Invalid token' }));
      return;
    }
    // Nothing here sends notifications, and an open stream would keep a paid instance busy.
    const handler = createMcpHandler(() => createServer(list), { maxSubscriptions: 0 });
    await toNodeHandler(handler)(req, res, req.method === 'POST' ? req.body : undefined);
  };
}
