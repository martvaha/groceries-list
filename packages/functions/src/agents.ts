import crypto from 'crypto';

// Agents are list members without a Firebase user. The prefix tells them apart in a list's `acl`:
// the UIDs that Firebase Auth generates are letters and digits only.
const AGENT_PREFIX = 'agent_';
const TOKEN_PATTERN = /^gl_[A-Za-z0-9_-]{43}$/;

/** Stored in `agents/{hash of the token}`. The token itself is never stored. */
export interface AgentData {
  agentId: string;
  listId: string;
  name: string;
  createdBy: string;
}

export const isAgentId = (uid: string): boolean => uid.startsWith(AGENT_PREFIX);

export const hashToken = (token: string): string => crypto.createHash('sha256').update(token).digest('hex');

export function newAgentCredentials() {
  const token = `gl_${crypto.randomBytes(32).toString('base64url')}`;
  return { agentId: `${AGENT_PREFIX}${crypto.randomUUID()}`, token, tokenHash: hashToken(token) };
}

/** The token of an `Authorization: Bearer …` header, or null if it cannot be one of ours. */
export function bearerToken(header: string | undefined): string | null {
  const token = header?.match(/^Bearer (\S+)$/i)?.[1];
  return token && TOKEN_PATTERN.test(token) ? token : null;
}
