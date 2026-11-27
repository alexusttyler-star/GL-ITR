import type http from 'node:http';
import { URL } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  dedupeOnlineUsers,
  extractDmThreadIdFromChannel,
  validateLiveChatText,
} from '../../shared/liveChat';
import { resolvePublicDisplayName } from '../../shared/userIdentity';
import type {
  LiveChatMessage,
  LiveChatOnlineUser,
  LiveChatWsClientEvent,
  LiveChatWsServerEvent,
} from '../../shared/types';
import { repository } from '../db/repository';
import { verifyFirebaseIdToken } from '../middleware/firebaseAuth';

interface ConnectedClient {
  ws: WebSocket;
  uid: string;
  displayName: string;
  isAlive: boolean;
  joinedChannels: Set<string>;
}

const clients = new Map<WebSocket, ConnectedClient>();
const channelSubscribers = new Map<string, Set<WebSocket>>();

function sendJson(ws: WebSocket, payload: LiveChatWsServerEvent): void {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getChannelOnlineUsers(channelId: string): LiveChatOnlineUser[] {
  const subs = channelSubscribers.get(channelId);
  if (!subs || subs.size === 0) return [];
  const users: LiveChatOnlineUser[] = [];
  for (const ws of subs) {
    const client = clients.get(ws);
    if (client && ws.readyState === ws.OPEN) {
      users.push({ uid: client.uid, displayName: client.displayName });
    }
  }
  return dedupeOnlineUsers(users);
}

function broadcastToChannel(
  channelId: string,
  payload: LiveChatWsServerEvent,
  excludeWs?: WebSocket
): void {
  const subs = channelSubscribers.get(channelId);
  if (!subs) return;
  for (const ws of subs) {
    if (excludeWs && ws === excludeWs) continue;
    sendJson(ws, payload);
  }
}

function broadcastPresence(channelId: string): void {
  broadcastToChannel(channelId, {
    type: 'presence',
    channelId,
    onlineUsers: getChannelOnlineUsers(channelId),
  });
}

function leaveChannel(client: ConnectedClient, channelId: string): void {
  if (!client.joinedChannels.has(channelId)) return;
  client.joinedChannels.delete(channelId);
  const subs = channelSubscribers.get(channelId);
  if (subs) {
    subs.delete(client.ws);
    if (subs.size === 0) {
      channelSubscribers.delete(channelId);
    } else {
      broadcastPresence(channelId);
    }
  }
}

async function resolveSocketActor(reqUrl: string): Promise<{ uid: string; displayName: string }> {
  const parsed = new URL(reqUrl, 'http://localhost');
  const token = parsed.searchParams.get('token')?.trim() || '';
  const rawClientId = parsed.searchParams.get('clientId')?.trim() || '';
  const safeClientId = /^[a-zA-Z0-9_-]{4,64}$/.test(rawClientId)
    ? rawClientId
    : `guest-${Math.random().toString(36).slice(2, 10)}`;

  if (token) {
    try {
      const verified = await verifyFirebaseIdToken(token);
      const identity = await repository.getPublicIdentity(verified.uid, { verifiedUser: verified });
      return {
        uid: verified.uid,
        displayName: resolvePublicDisplayName(identity, verified.uid),
      };
    } catch {
      // Fall back safely to guest session label if token expired mid-handshake
    }
  }

  const displayName = await repository.resolvePublicActorLabel(safeClientId, null);
  return {
    uid: safeClientId,
    displayName,
  };
}

export function broadcastLiveChatMessage(
  channelId: string,
  message: LiveChatMessage,
  clientMsgId?: string
): void {
  broadcastToChannel(channelId, {
    type: 'message:new',
    channelId,
    message,
    clientMsgId,
  });
}

export function broadcastLiveChatMessageUpdate(
  channelId: string,
  message: LiveChatMessage
): void {
  broadcastToChannel(channelId, {
    type: 'message:updated',
    channelId,
    message,
  });
}

export function attachLiveChatWebSocketServer(httpServer: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/live-chat' });

  wss.on('connection', async (ws, req) => {
    const actor = await resolveSocketActor(req.url || '/ws/live-chat');
    const client: ConnectedClient = {
      ws,
      uid: actor.uid,
      displayName: actor.displayName,
      isAlive: true,
      joinedChannels: new Set<string>(),
    };
    clients.set(ws, client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', async (rawData) => {
      let event: LiveChatWsClientEvent;
      try {
        event = JSON.parse(String(rawData)) as LiveChatWsClientEvent;
      } catch {
        sendJson(ws, { type: 'error', message: 'Invalid WebSocket JSON payload.' });
        return;
      }

      try {
        if (event.type === 'join') {
          const channelId = String(event.channelId || '').trim();
          if (!channelId) return;

          const block = await repository.isActorModerationBlocked(client.uid);
          if (block.blocked) {
            sendJson(ws, {
              type: 'error',
              message: block.reason || '[ACCOUNT_BANNED] Account is banned.',
            });
            return;
          }

          // Verify access before joining (DM threads check membership)
          const messages = await repository.listLiveChatMessages(channelId, client.uid);
          if (!channelSubscribers.has(channelId)) {
            channelSubscribers.set(channelId, new Set<WebSocket>());
          }
          channelSubscribers.get(channelId)!.add(ws);
          client.joinedChannels.add(channelId);

          // Refresh resolved pseudonym/display name on join
          client.displayName = await repository.resolvePublicActorLabel(client.uid, null);

          const onlineUsers = getChannelOnlineUsers(channelId);
          sendJson(ws, {
            type: 'joined',
            channelId,
            messages,
            onlineUsers,
          });
          broadcastPresence(channelId);
          return;
        }

        if (event.type === 'leave') {
          leaveChannel(client, String(event.channelId || '').trim());
          return;
        }

        if (event.type === 'typing') {
          const channelId = String(event.channelId || '').trim();
          if (!channelId || !client.joinedChannels.has(channelId)) return;
          broadcastToChannel(
            channelId,
            {
              type: 'typing',
              channelId,
              uid: client.uid,
              displayName: client.displayName,
              isTyping: Boolean(event.isTyping),
            },
            ws
          );
          return;
        }

        if (event.type === 'message:send') {
          const channelId = String(event.channelId || '').trim();
          const check = validateLiveChatText(String(event.text || ''));
          if (!check.ok) {
            sendJson(ws, { type: 'error', message: check.error });
            return;
          }

          if (extractDmThreadIdFromChannel(channelId) && client.uid.startsWith('guest-')) {
            sendJson(ws, { type: 'error', message: 'Sign in required for direct messages.' });
            return;
          }

          const freshName = await repository.resolvePublicActorLabel(client.uid, null);
          client.displayName = freshName;

          const message = await repository.postLiveChatMessage({
            channelId,
            uid: client.uid,
            displayName: freshName,
            text: check.text,
            replyToMessageId: event.replyToMessageId ?? null,
          });

          broadcastToChannel(channelId, {
            type: 'message:new',
            channelId,
            message,
            clientMsgId: event.clientMsgId,
          });
          return;
        }

        if (event.type === 'message:react') {
          const channelId = String(event.channelId || '').trim();
          const updated = await repository.toggleLiveChatReaction({
            channelId,
            messageId: String(event.messageId || '').trim(),
            uid: client.uid,
            emoji: String(event.emoji || '👍'),
          });
          broadcastToChannel(channelId, {
            type: 'message:updated',
            channelId,
            message: updated,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Live chat request failed.';
        sendJson(ws, {
          type: 'error',
          message: msg,
        });
        if (msg.includes('[ACCOUNT_BANNED]')) {
          for (const channelId of Array.from(client.joinedChannels)) {
            leaveChannel(client, channelId);
          }
          setTimeout(() => {
            if (ws.readyState === ws.OPEN) {
              ws.close(4003, 'Banned for moderation violation');
            }
          }, 50);
        }
      }
    });

    ws.on('close', () => {
      for (const channelId of Array.from(client.joinedChannels)) {
        leaveChannel(client, channelId);
      }
      clients.delete(ws);
    });
  });

  const heartbeat = setInterval(() => {
    for (const [ws, client] of clients.entries()) {
      if (!client.isAlive) {
        for (const channelId of Array.from(client.joinedChannels)) {
          leaveChannel(client, channelId);
        }
        clients.delete(ws);
        ws.terminate();
        continue;
      }
      client.isAlive = false;
      ws.ping();
    }
  }, 30000);

  if (typeof heartbeat.unref === 'function') {
    heartbeat.unref();
  }

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  return wss;
}
