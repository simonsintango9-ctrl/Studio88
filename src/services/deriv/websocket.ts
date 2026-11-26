import { DEFAULT_BUFFER_CONFIG } from '../../config/defaults';
import type { ConnectionStatus } from '../../types/market';

export interface WebSocketTransportCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onMessage: (rawJson: unknown) => void;
  onLatencyUpdate: (latencyMs: number) => void;
  onError: (code: string, message: string, recoverable: boolean) => void;
}

interface PendingRequest {
  reqId: number;
  sentAt: number;
  timer: ReturnType<typeof setTimeout>;
  resolve: (data: unknown) => void;
  reject: (err: Error) => void;
}

export class ResilientWebSocketTransport {
  private ws: WebSocket | null = null;
  private url: string = '';
  private status: ConnectionStatus = 'DISCONNECTED';
  private manualDisconnect = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private connectTimeoutTimer: ReturnType<typeof setTimeout> | null = null;
  private reqCounter = 1;
  private pendingRequests = new Map<number, PendingRequest>();
  private pingSentAt = new Map<number, number>();
  private pingBuilder: ((reqId: number) => Record<string, unknown>) | null = null;

  constructor(private readonly callbacks: WebSocketTransportCallbacks) {}

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getReconnectAttempt(): number {
    return this.reconnectAttempt;
  }

  public nextReqId(): number {
    this.reqCounter += 1;
    return this.reqCounter;
  }

  public setPingBuilder(builder: (reqId: number) => Record<string, unknown>): void {
    this.pingBuilder = builder;
  }

  public connect(url: string): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      if (this.url === url) return;
      this.cleanupSocket();
    }

    this.url = url;
    this.manualDisconnect = false;
    this.clearReconnectTimer();
    this.openSocket(false);
  }

  public disconnect(): void {
    this.manualDisconnect = true;
    this.reconnectAttempt = 0;
    this.clearReconnectTimer();
    this.cleanupSocket();
    this.rejectAllPending('Connection closed by user.');
    this.setStatus('DISCONNECTED');
  }

  public send(payload: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch (err) {
      this.callbacks.onError(
        'WS_SEND_ERROR',
        err instanceof Error ? err.message : 'Failed to send WebSocket message',
        true,
      );
      return false;
    }
  }

  public sendRequest<T = unknown>(
    buildPayload: (reqId: number) => Record<string, unknown>,
    timeoutMs: number = DEFAULT_BUFFER_CONFIG.requestTimeoutMs,
  ): Promise<T> {
    const reqId = this.nextReqId();
    const payload = buildPayload(reqId);

    return new Promise<T>((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('WebSocket is not connected.'));
        return;
      }

      const timer = setTimeout(() => {
        this.pendingRequests.delete(reqId);
        reject(new Error(`Request ${reqId} timed out after ${timeoutMs}ms.`));
      }, timeoutMs);

      this.pendingRequests.set(reqId, {
        reqId,
        sentAt: Date.now(),
        timer,
        resolve: resolve as (data: unknown) => void,
        reject,
      });

      const ok = this.send(payload);
      if (!ok) {
        clearTimeout(timer);
        this.pendingRequests.delete(reqId);
        reject(new Error('Failed to transmit WebSocket payload.'));
      }
    });
  }

  private openSocket(isReconnect: boolean): void {
    this.cleanupSocket();
    this.setStatus(isReconnect ? 'RECONNECTING' : 'CONNECTING');

    try {
      const socket = new WebSocket(this.url);
      this.ws = socket;

      this.connectTimeoutTimer = setTimeout(() => {
        if (socket.readyState === WebSocket.CONNECTING) {
          this.callbacks.onError(
            'CONNECT_TIMEOUT',
            'WebSocket handshake timed out.',
            true,
          );
          try {
            socket.close();
          } catch {
            // ignore
          }
        }
      }, DEFAULT_BUFFER_CONFIG.requestTimeoutMs);

      socket.onopen = () => {
        this.clearConnectTimeout();
        this.reconnectAttempt = 0;
        this.setStatus('CONNECTED');
        this.startHeartbeat();
      };

      socket.onmessage = (event: MessageEvent) => {
        if (typeof event.data !== 'string') return;
        let parsed: unknown;
        try {
          parsed = JSON.parse(event.data);
        } catch {
          this.callbacks.onError('INVALID_JSON', 'Received malformed JSON frame.', true);
          return;
        }

        if (parsed && typeof parsed === 'object') {
          const obj = parsed as Record<string, unknown>;
          const reqId = typeof obj.req_id === 'number' ? obj.req_id : undefined;

          if (reqId !== undefined && this.pingSentAt.has(reqId)) {
            const sent = this.pingSentAt.get(reqId)!;
            this.pingSentAt.delete(reqId);
            this.callbacks.onLatencyUpdate(Math.max(1, Date.now() - sent));
          }

          if (reqId !== undefined && this.pendingRequests.has(reqId)) {
            const pending = this.pendingRequests.get(reqId)!;
            clearTimeout(pending.timer);
            this.pendingRequests.delete(reqId);
            if ('error' in obj && obj.error && typeof obj.error === 'object') {
              const errObj = obj.error as { message?: string };
              pending.reject(new Error(errObj.message || 'Deriv API request error'));
            } else {
              pending.resolve(parsed);
            }
          }
        }

        this.callbacks.onMessage(parsed);
      };

      socket.onerror = () => {
        this.callbacks.onError(
          'WS_TRANSPORT_ERROR',
          'WebSocket transport encountered a network error.',
          true,
        );
      };

      socket.onclose = (event: CloseEvent) => {
        this.clearConnectTimeout();
        this.stopHeartbeat();
        this.ws = null;
        this.rejectAllPending(`WebSocket closed (code ${event.code}).`);

        if (this.manualDisconnect) {
          this.setStatus('DISCONNECTED');
          return;
        }

        if (event.code === 1008 || event.code === 1003) {
          this.setStatus('ERROR');
          this.callbacks.onError(
            `WS_CLOSE_${event.code}`,
            event.reason || 'Endpoint rejected WebSocket connection.',
            false,
          );
          return;
        }

        this.scheduleReconnect();
      };
    } catch (err) {
      this.setStatus('ERROR');
      this.callbacks.onError(
        'WS_INIT_ERROR',
        err instanceof Error ? err.message : 'Unable to initialize WebSocket.',
        true,
      );
      if (!this.manualDisconnect) {
        this.scheduleReconnect();
      }
    }
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    this.reconnectAttempt += 1;
    this.setStatus('RECONNECTING');

    const expDelay = Math.min(
      DEFAULT_BUFFER_CONFIG.reconnectMaxDelayMs,
      DEFAULT_BUFFER_CONFIG.reconnectBaseDelayMs * Math.pow(2, this.reconnectAttempt - 1),
    );
    // Add +/- 25% jitter
    const jitter = expDelay * (0.75 + Math.random() * 0.5);

    this.reconnectTimer = setTimeout(() => {
      if (!this.manualDisconnect && this.url) {
        this.openSocket(true);
      }
    }, Math.round(jitter));
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.pingBuilder) return;
      const reqId = this.nextReqId();
      this.pingSentAt.set(reqId, Date.now());
      this.send(this.pingBuilder(reqId));
    }, DEFAULT_BUFFER_CONFIG.heartbeatIntervalMs);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearConnectTimeout(): void {
    if (this.connectTimeoutTimer) {
      clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
  }

  private cleanupSocket(): void {
    this.clearConnectTimeout();
    this.stopHeartbeat();
    if (this.ws) {
      const s = this.ws;
      s.onopen = null;
      s.onmessage = null;
      s.onerror = null;
      s.onclose = null;
      try {
        if (s.readyState === WebSocket.OPEN || s.readyState === WebSocket.CONNECTING) {
          s.close(1000, 'Client cleanup');
        }
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  private rejectAllPending(reason: string): void {
    for (const [id, pending] of this.pendingRequests.entries()) {
      clearTimeout(pending.timer);
      this.pendingRequests.delete(id);
      pending.reject(new Error(reason));
    }
    this.pingSentAt.clear();
  }

  private setStatus(status: ConnectionStatus): void {
    this.status = status;
    this.callbacks.onStatusChange(status);
  }
}
