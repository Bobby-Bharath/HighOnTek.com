package com.highontek.controller;

import com.highontek.model.entity.ChatSession;
import com.highontek.model.entity.InventoryItem;
import com.highontek.model.entity.Message;
import com.highontek.model.enums.ItemStatus;
import com.highontek.model.enums.MessageType;
import com.highontek.model.enums.SessionStatus;
import com.highontek.model.enums.UserRole;
import com.highontek.repository.ChatSessionRepository;
import com.highontek.repository.InventoryItemRepository;
import jakarta.persistence.OptimisticLockException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Real-time STOMP WebSocket Controller for HighOnTek Negotiation Rooms.
 * Handles client chat messages, structured counter-offers, and optimistic locking settlements.
 */
@Controller
@RequiredArgsConstructor
@Slf4j
public class ChatWebSocketController {

    private final SimpMessagingTemplate messagingTemplate;
    private final ChatSessionRepository sessionRepository;
    private final InventoryItemRepository itemRepository;

    /**
     * Handles text messages or extra proof-of-condition photos.
     * Inbound: /app/chat.sendMessage/{sessionId}
     * Outbound: /topic/session.{sessionId}
     */
    @MessageMapping("/chat.sendMessage/{sessionId}")
    @Transactional
    public void sendMessage(@DestinationVariable String sessionId, @Payload Map<String, Object> payload) {
        ChatSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new IllegalArgumentException("Session not found: " + sessionId));

        if (session.getStatus() == SessionStatus.SOLD || session.getStatus() == SessionStatus.SOLD_TO_OTHER) {
            log.warn("Attempt to message in locked session: {}", sessionId);
            return;
        }

        String content = (String) payload.get("content");
        String imageUrl = (String) payload.get("imageUrl");
        String senderId = (String) payload.get("senderId");
        String senderRoleStr = (String) payload.get("senderRole");
        String senderName = (String) payload.get("senderName");

        UserRole role = UserRole.valueOf(senderRoleStr);
        MessageType type = imageUrl != null ? MessageType.IMAGE : MessageType.TEXT;

        Message message = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(role)
                .senderName(senderName)
                .type(type)
                .content(content)
                .imageUrl(imageUrl)
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(message);
        session.setUpdatedAt(LocalDateTime.now());
        sessionRepository.save(session);

        // Broadcast to all clients subscribed to this negotiation room
        messagingTemplate.convertAndSend("/topic/session." + sessionId, message);
    }

    /**
     * Admin executes payment verification and locks the unique SKU as SOLD.
     * Demonstrates handling of JPA Optimistic Locking (@Version) to prevent dual UPI sales.
     */
    @MessageMapping("/chat.verifyPayment/{sessionId}")
    @Transactional
    public void verifyPaymentAndMarkSold(@DestinationVariable String sessionId, @Payload Map<String, Object> payload) {
        ChatSession winningSession = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new IllegalArgumentException("Session not found"));

        InventoryItem item = winningSession.getItem();

        try {
            // Check if item was already sold in another concurrent transaction
            if (item.getStatus() == ItemStatus.SOLD) {
                log.warn("SKU {} is already marked SOLD. Aborting transaction.", item.getSku());
                return;
            }

            Integer finalPrice = winningSession.getAgreedPrice() != null ?
                    winningSession.getAgreedPrice() : winningSession.getAskingPrice();

            String trackingNumber = "BD-EXP-" + (1000000 + (long)(Math.random() * 9000000)) + "-IN";

            // 1. Update winning session
            winningSession.setStatus(SessionStatus.SOLD);
            winningSession.setTrackingNumber(trackingNumber);
            winningSession.setUpdatedAt(LocalDateTime.now());

            // 2. Mark unique physical unit as SOLD with version bump (Optimistic Lock)
            item.setStatus(ItemStatus.SOLD);
            item.setSoldPrice(finalPrice);
            item.setBuyer(winningSession.getBuyer());
            itemRepository.save(item); // Throws OptimisticLockException if version was modified concurrently

            // 3. Winning fulfillment message
            Message winningMsg = Message.builder()
                    .id("msg_" + UUID.randomUUID())
                    .session(winningSession)
                    .senderId("admin_tech")
                    .senderRole(UserRole.ADMIN)
                    .senderName("HighOnTek HQ (Vikram)")
                    .type(MessageType.PAYMENT_VERIFIED)
                    .content("PAYMENT VERIFIED! Bank transfer confirmed. SKU marked as SOLD. Dispatched via BlueDart AWB #" + trackingNumber)
                    .createdAt(LocalDateTime.now())
                    .build();

            winningSession.addMessage(winningMsg);
            sessionRepository.save(winningSession);

            // Broadcast winning confirmation
            messagingTemplate.convertAndSend("/topic/session." + sessionId, winningMsg);
            messagingTemplate.convertAndSend("/topic/marketplace.itemSold", Map.of(
                    "itemId", item.getId(),
                    "sku", item.getSku(),
                    "status", "SOLD"
            ));

            // 4. CONCURRENCY ENFORCEMENT: Find all other concurrent sessions for this item
            List<ChatSession> competingSessions = sessionRepository.findActiveSessionsForItem(item.getId());
            for (ChatSession competing : competingSessions) {
                if (competing.getId().equals(winningSession.getId())) continue;

                competing.setStatus(SessionStatus.SOLD_TO_OTHER);
                competing.setUpdatedAt(LocalDateTime.now());

                Message lockMsg = Message.builder()
                        .id("msg_" + UUID.randomUUID())
                        .session(competing)
                        .senderId("sys_concurrency")
                        .senderRole(UserRole.ADMIN)
                        .senderName("HighOnTek Concurrency Engine")
                        .type(MessageType.SYSTEM_LOCK)
                        .content("This unique SKU has been sold to another verified buyer who completed payment settlement first. This negotiation channel is now locked.")
                        .createdAt(LocalDateTime.now())
                        .build();

                competing.addMessage(lockMsg);
                sessionRepository.save(competing);

                // Send lock notification directly to competing room
                messagingTemplate.convertAndSend("/topic/session." + competing.getId(), lockMsg);
            }

        } catch (OptimisticLockException ole) {
            log.error("OptimisticLockException: Concurrent UPI settlement detected for SKU: {}", item.getSku());
            messagingTemplate.convertAndSend("/topic/session." + sessionId, Map.of(
                    "error", "RACE_CONDITION_DETECTED",
                    "message", "This item was settled by another buyer in a concurrent transaction."
            ));
        }
    }
}
