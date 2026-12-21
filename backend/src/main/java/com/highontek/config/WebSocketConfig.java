package com.highontek.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * WebSocket & STOMP Configuration for HighOnTek Negotiation-First Marketplace.
 * 
 * Implements persistent, sub-millisecond bidirectional messaging over STOMP:
 * - Session-specific channels: /topic/session.{sessionId}
 * - Direct user alerts: /user/queue/notifications
 * - Inbound chat actions: /app/chat.sendMessage, /app/chat.submitOffer, /app/chat.verifyPayment
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // Enable in-memory message broker for topic subscriptions (rooms & global alerts)
        registry.enableSimpleBroker("/topic", "/queue");

        // Prefix for inbound messages sent from clients targeting @MessageMapping handlers
        registry.setApplicationDestinationPrefixes("/app");

        // Prefix for individual private user notifications (e.g. payment confirmations)
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // Primary endpoint with SockJS fallback support for broad browser compatibility
        registry.addEndpoint("/ws-negotiation")
                .setAllowedOriginPatterns("*")
                .withSockJS();

        // Native WebSocket endpoint for low-latency clients
        registry.addEndpoint("/ws-negotiation-native")
                .setAllowedOriginPatterns("*");
    }
}
