import type { Server as HttpServer } from 'node:http';
import type { Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { logger } from './logger.ts';

export type RealtimeEventType =
  | 'CONNECTED'
  | 'OVERSTAY_ALERT'
  | 'ACCESS_LOG'
  | 'VISITOR_UPDATED'
  | 'DEVICE_UPDATED'
  | 'NOTIFICATION_UPDATED';

export interface RealtimePayload {
  type: RealtimeEventType;
  timestamp: string;
  data: Record<string, unknown>;
}

const wsClients = new Set<WebSocket>();
const sseClients = new Set<Response>();

export function attachRealtimeServer(server: HttpServer): void {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    wsClients.add(ws);
    logger.info('REALTIME', 'WebSocket client connected', {
      remoteAddress: req.socket.remoteAddress,
      wsClients: wsClients.size,
      sseClients: sseClients.size,
    });

    ws.send(
      JSON.stringify({
        type: 'CONNECTED',
        timestamp: new Date().toISOString(),
        data: { activeConnections: wsClients.size + sseClients.size },
      } satisfies RealtimePayload)
    );

    ws.on('close', (code) => {
      wsClients.delete(ws);
      logger.info('REALTIME', 'WebSocket client disconnected', {
        code,
        wsClients: wsClients.size,
      });
    });
    ws.on('error', (err) => {
      wsClients.delete(ws);
      logger.warn('REALTIME', 'WebSocket client socket error', {
        message: err.message,
      });
    });
  });
}

export function registerSseClient(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.add(res);
  logger.info('REALTIME', 'SSE client connected', {
    wsClients: wsClients.size,
    sseClients: sseClients.size,
  });

  res.write(
    `data: ${JSON.stringify({
      type: 'CONNECTED',
      timestamp: new Date().toISOString(),
      data: { activeConnections: wsClients.size + sseClients.size },
    })}\n\n`
  );

  res.on('close', () => {
    sseClients.delete(res);
    logger.info('REALTIME', 'SSE client disconnected', { sseClients: sseClients.size });
  });
}

export function broadcastEvent(type: RealtimeEventType, data: Record<string, unknown>): void {
  const payload: RealtimePayload = {
    type,
    timestamp: new Date().toISOString(),
    data,
  };
  const serialized = JSON.stringify(payload);
  let delivered = 0;

  for (const client of wsClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
      delivered++;
    }
  }

  for (const res of sseClients) {
    res.write(`data: ${serialized}\n\n`);
    delivered++;
  }

  logger.info('REALTIME', 'Broadcasted event', {
    eventType: type,
    deliveredClients: delivered,
  });
}

export function getRealtimeClientCount(): number {
  return wsClients.size + sseClients.size;
}
