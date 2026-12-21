if (typeof window !== 'undefined' && typeof window.global === 'undefined') {
  window.global = window;
}

import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';

/**
 * Spring Boot STOMP Real-Time Bus Client for HighOnTek Negotiation-First Marketplace.
 * Interfaces with Spring Boot's WebSocket MessageBroker at /ws-negotiation-native (or SockJS /ws-negotiation),
 * providing real-time room broadcasts, structured offers, and optimistic locking settlements.
 */
class HighOnTekSocketClient {
  constructor() {
    this.client = null;
    this.connected = false;
    this.listeners = new Map();
    this.subscriptions = new Map();
    this.activeRooms = new Set();
    this.initStomp();
  }

  initStomp() {
    const isBrowser = typeof window !== 'undefined';
    if (!isBrowser) return;

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const nativeBrokerUrl = `${wsProtocol}//${window.location.host}/ws-negotiation-native`;

    this.client = new Client({
      // Prefer native WebSocket for low-latency and pure browser standard compatibility
      brokerURL: nativeBrokerUrl,
      // Fallback to SockJS if native WebSocket fails or is proxied through legacy firewalls
      webSocketFactory: () => new SockJS('/ws-negotiation'),
      reconnectDelay: 2000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,
      debug: () => {},
      onConnect: () => {
        this.connected = true;
        console.log('[STOMP] Connected to HighOnTek Spring Boot WebSocket Message Broker');
        this.emitLocal('connect');

        // Subscribe to global marketplace and sessions list topics
        this.subscribeTopic('/topic/sessions_list_updated', () => {
          this.emitLocal('sessions_list_updated');
        });

        this.subscribeTopic('/topic/marketplace.itemSold', (data) => {
          this.emitLocal('channel_locked_item_sold', { reason: 'Item sold to another buyer' });
          this.emitLocal('item_status_changed', data);
        });

        this.subscribeTopic('/topic/marketplace.itemStatusChanged', (data) => {
          this.emitLocal('item_status_changed', data);
        });

        this.subscribeTopic('/topic/marketplace.itemUpdated', (data) => {
          this.emitLocal('item_updated', data);
        });

        this.subscribeTopic('/topic/booking_options_updated', (data) => {
          this.emitLocal('booking_options_updated', data);
        });

        // Re-subscribe to any active rooms
        for (const roomId of this.activeRooms) {
          this.subscribeRoom(roomId);
        }
      },
      onDisconnect: () => {
        this.connected = false;
        console.log('[STOMP] Disconnected from HighOnTek Spring Boot bus');
        this.emitLocal('disconnect');
      },
      onStompError: (frame) => {
        console.error('[STOMP] Broker error:', frame.headers['message'], frame.body);
      }
    });

    try {
      this.client.activate();
    } catch (e) {
      console.warn('[STOMP] Activation note:', e.message);
    }
  }

  // Subscribe to room-specific topic channels
  subscribeRoom(sessionId) {
    if (!sessionId) return;
    this.activeRooms.add(sessionId);
    if (!this.connected) return;

    // Room messages channel
    this.subscribeTopic(`/topic/session.${sessionId}`, (msg) => {
      this.emitLocal('new_message', msg);
    });

    // Room state update channel
    this.subscribeTopic(`/topic/session.${sessionId}.updated`, (session) => {
      this.emitLocal('session_updated', session);
      if (session.status === 'SOLD') {
        this.emitLocal('payment_verified', { session, item: { id: session.item_id, status: 'SOLD' } });
      } else if (session.status === 'SOLD_TO_OTHER') {
        this.emitLocal('channel_locked_item_sold', { reason: 'Sold in concurrent transaction' });
      }
    });

    // Room typing indicators
    this.subscribeTopic(`/topic/session.${sessionId}.typing`, (data) => {
      this.emitLocal('user_typing', data);
    });
  }

  unsubscribeRoom(sessionId) {
    if (!sessionId) return;
    this.activeRooms.delete(sessionId);
    this.unsubscribeTopic(`/topic/session.${sessionId}`);
    this.unsubscribeTopic(`/topic/session.${sessionId}.updated`);
    this.unsubscribeTopic(`/topic/session.${sessionId}.typing`);
  }

  subscribeBuyer(buyerId) {
    if (!buyerId) return;
    this.subscribeTopic(`/topic/buyer.${buyerId}.price_sync`, (data) => {
      this.emitLocal('price_synced', data);
    });
  }

  subscribeTopic(destination, callback) {
    if (!this.client || !this.connected) return;
    if (this.subscriptions.has(destination)) return;

    try {
      const sub = this.client.subscribe(destination, (message) => {
        try {
          const parsed = JSON.parse(message.body);
          callback(parsed);
        } catch {
          callback(message.body);
        }
      });
      this.subscriptions.set(destination, sub);
    } catch (err) {
      console.warn('[STOMP] Subscribe error on', destination, err);
    }
  }

  unsubscribeTopic(destination) {
    const sub = this.subscriptions.get(destination);
    if (sub) {
      try {
        sub.unsubscribe();
      } catch (e) {}
      this.subscriptions.delete(destination);
    }
  }

  // Event listener registration
  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(handler);
  }

  off(event, handler) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).delete(handler);
    }
  }

  emitLocal(event, data) {
    if (this.listeners.has(event)) {
      for (const fn of this.listeners.get(event)) {
        try {
          fn(data);
        } catch (err) {
          console.error('[STOMP] Listener exception on event:', event, err);
        }
      }
    }
  }

  // Dispatch actions to Spring Boot (WebSocket or REST Fallback)
  emit(event, data = {}) {
    const sessionId = typeof data === 'string' ? data : (data.sessionId || data.session_id);

    switch (event) {
      case 'join_session':
        this.subscribeRoom(sessionId);
        break;

      case 'leave_session':
        this.unsubscribeRoom(sessionId);
        break;

      case 'typing_start':
        if (sessionId && this.connected) {
          this.client.publish({
            destination: `/topic/session.${sessionId}.typing`,
            body: JSON.stringify({ isTyping: true, ...data })
          });
        }
        break;

      case 'typing_stop':
        if (sessionId && this.connected) {
          this.client.publish({
            destination: `/topic/session.${sessionId}.typing`,
            body: JSON.stringify({ isTyping: false, ...data })
          });
        }
        break;

      case 'send_message':
        this.apiCall(`/api/sessions/${sessionId}/messages`, 'POST', data);
        break;

      case 'submit_offer':
        this.apiCall(`/api/sessions/${sessionId}/offer`, 'POST', data);
        break;

      case 'accept_offer':
        this.apiCall(`/api/sessions/${sessionId}/accept-offer`, 'POST', data);
        break;

      case 'decline_offer':
        this.apiCall(`/api/sessions/${sessionId}/decline-offer`, 'POST', data);
        break;

      case 'request_upi':
        this.apiCall(`/api/sessions/${sessionId}/request-upi`, 'POST', data);
        break;

      case 'submit_payment':
        this.apiCall(`/api/sessions/${sessionId}/submit-payment`, 'POST', data);
        break;

      case 'verify_payment':
        this.apiCall(`/api/sessions/${sessionId}/verify-payment`, 'POST', data);
        break;

      case 'drop_session':
        this.apiCall(`/api/sessions/${sessionId}/drop`, 'POST', data);
        break;

      case 'item_offer':
        this.apiCall(`/api/sessions/${sessionId}/item-offer`, 'POST', data);
        break;

      case 'add_session_item':
        this.apiCall(`/api/sessions/${sessionId}/items`, 'POST', data);
        break;

      case 'remove_session_item':
        this.apiCall(`/api/sessions/${sessionId}/items/${data.itemId}`, 'DELETE');
        break;

      default:
        console.warn('[STOMP] Unhandled socket event:', event);
    }
  }

  async apiCall(url, method, payload) {
    try {
      const token = localStorage.getItem('hot_token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(url, {
        method,
        headers,
        body: JSON.stringify(payload)
      });
      return await res.json();
    } catch (err) {
      console.error('[API Bridge Error]', url, err);
    }
  }
}

export const socket = new HighOnTekSocketClient();
