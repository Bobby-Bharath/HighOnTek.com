package com.highontek.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.highontek.model.entity.BuyerPriceSync;
import com.highontek.model.entity.ChatSession;
import com.highontek.model.entity.InventoryItem;
import com.highontek.model.entity.Message;
import com.highontek.model.entity.User;
import com.highontek.model.enums.*;
import com.highontek.repository.BuyerPriceSyncRepository;
import com.highontek.repository.ChatSessionRepository;
import com.highontek.repository.InventoryItemRepository;
import com.highontek.repository.UserRepository;
import com.highontek.repository.WishlistItemRepository;
import com.highontek.service.NotificationService;
import com.highontek.service.PlatformConfigService;
import jakarta.persistence.OptimisticLockException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/sessions")
@RequiredArgsConstructor
@Slf4j
public class SessionController {

    private final ChatSessionRepository sessionRepository;
    private final InventoryItemRepository itemRepository;
    private final UserRepository userRepository;
    private final BuyerPriceSyncRepository buyerPriceSyncRepository;
    private final WishlistItemRepository wishlistRepository;
    private final NotificationService notificationService;
    private final PlatformConfigService platformConfigService;
    private final SimpMessagingTemplate messagingTemplate;
    private final ObjectMapper objectMapper;

    /**
     * GET /api/sessions?userId=...&role=...
     * Lists active or archived negotiation channels for the user.
     */
    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<List<Map<String, Object>>> getSessions(
            @RequestParam(required = false) String userId,
            @RequestParam(required = false, defaultValue = "BUYER") String role
    ) {
        List<ChatSession> sessions;
        if (userId != null && !userId.isBlank()) {
            if ("ADMIN".equalsIgnoreCase(role)) {
                sessions = sessionRepository.findAll();
            } else {
                sessions = sessionRepository.findByBuyerId(userId);
            }
        } else {
            sessions = sessionRepository.findAll();
        }

        List<Map<String, Object>> result = sessions.stream()
                .map(this::formatSessionSummary)
                .collect(Collectors.toList());

        return ResponseEntity.ok(result);
    }

    /**
     * GET /api/sessions/{id}
     * Retrieves full negotiation room details and message log.
     */
    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ResponseEntity<Map<String, Object>> getSessionById(@PathVariable String id) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Negotiation channel not found: " + id));

        return ResponseEntity.ok(formatSessionDetail(session));
    }

    /**
     * POST /api/sessions
     * Initiates a new negotiation session or returns existing active session for item and buyer.
     */
    @PostMapping
    @Transactional
    public ResponseEntity<Map<String, Object>> createOrGetSession(@RequestBody Map<String, String> body) {
        String itemId = body.get("itemId");
        String buyerId = body.get("buyerId");

        if (itemId == null || buyerId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "itemId and buyerId are required");
        }

        // Check if an active session already exists (excluding CLOSED, SOLD_TO_OTHER, DROPPED)
        Optional<ChatSession> existing = sessionRepository.findFirstByItemIdAndBuyerIdAndStatusNotIn(
                itemId, buyerId, List.of(SessionStatus.CLOSED, SessionStatus.SOLD_TO_OTHER, SessionStatus.DROPPED)
        );

        if (existing.isPresent()) {
            return ResponseEntity.ok(formatSessionDetail(existing.get()));
        }

        InventoryItem item = itemRepository.findById(itemId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item not found: " + itemId));

        User buyer = userRepository.findById(buyerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Buyer not found: " + buyerId));

        String catPrefix = item.getCategory() != null ? item.getCategory().toLowerCase() : "hw";
        String sessionId = "cs_" + catPrefix + "_" + UUID.randomUUID().toString().substring(0, 8);

        ChatSession newSession = ChatSession.builder()
                .id(sessionId)
                .item(item)
                .buyer(buyer)
                .status(SessionStatus.OPEN)
                .askingPrice(item.getAskingPrice())
                .bundleItems("[]")
                .messages(new ArrayList<>())
                .build();
        applyDefaultBookingSettings(newSession, item.getAskingPrice());

        // Add welcome bot message
        Message welcomeMsg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(newSession)
                .senderId("sys_bot")
                .senderRole(UserRole.ADMIN)
                .senderName("HighOnTek Escrow Bot")
                .type(MessageType.TEXT)
                .content(String.format("Negotiation channel opened for SKU: %s (%s). Verified stress-tested stock. Discuss thermals, benchmark scores, or propose counter-offers in ₹.",
                        item.getSku(), item.getTitle()))
                .metadata(String.format("{\"origin_type\":\"SINGLE_SKU\",\"item_id\":\"%s\",\"sku\":\"%s\",\"asking_price\":%d}",
                        item.getId(), item.getSku(), item.getAskingPrice()))
                .createdAt(LocalDateTime.now())
                .build();

        newSession.addMessage(welcomeMsg);
        ChatSession saved = sessionRepository.save(newSession);

        // Mark item as in negotiation if it was available
        if (item.getStatus() == ItemStatus.AVAILABLE) {
            item.setStatus(ItemStatus.IN_NEGOTIATION);
            itemRepository.save(item);
        }

        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", sessionId));

        return ResponseEntity.status(HttpStatus.CREATED).body(formatSessionDetail(saved));
    }

    /**
     * POST /api/sessions/bundle
     * Creates a single unified negotiation session directly from Wishlist or catalog bundle selection.
     * The first item becomes the lead item, and remaining items are attached in bundle_items.
     */
    @PostMapping("/bundle")
    @Transactional
    public ResponseEntity<Map<String, Object>> createBundleSession(@RequestBody Map<String, Object> body) {
        @SuppressWarnings("unchecked")
        List<String> rawItemIds = (List<String>) body.get("itemIds");
        String buyerId = (String) body.get("buyerId");
        String bundleName = (String) body.get("bundleName");

        if (rawItemIds == null || rawItemIds.isEmpty() || buyerId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "itemIds (non-empty list) and buyerId are required");
        }

        User buyer = userRepository.findById(buyerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Buyer not found: " + buyerId));

        // Filter to strictly currently available items (AVAILABLE or IN_NEGOTIATION, excluding SOLD/LOCKED/STAGED/DRAFT/SALE_PENDING)
        List<InventoryItem> eligibleItems = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (String id : rawItemIds) {
            if (id == null || !seen.add(id)) continue;
            itemRepository.findById(id).ifPresent(item -> {
                ItemStatus st = item.getStatus();
                if (st == ItemStatus.AVAILABLE || st == ItemStatus.IN_NEGOTIATION) {
                    eligibleItems.add(item);
                }
            });
            if (eligibleItems.size() >= 30) break;
        }

        if (eligibleItems.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "None of the selected items are currently available for negotiation.");
        }

        InventoryItem leadItem = eligibleItems.get(0);
        String leadItemId = leadItem.getId();

        List<Map<String, Object>> bundleItemsList = new ArrayList<>();
        int combinedAsking = leadItem.getAskingPrice();

        if (leadItem.getStatus() == ItemStatus.AVAILABLE) {
            leadItem.setStatus(ItemStatus.IN_NEGOTIATION);
            itemRepository.save(leadItem);
        }

        for (int i = 1; i < eligibleItems.size(); i++) {
            InventoryItem extraItem = eligibleItems.get(i);
            if (extraItem.getId().equals(leadItemId)) continue;

            Map<String, Object> bi = new LinkedHashMap<>();
            bi.put("id", extraItem.getId());
            bi.put("sku", extraItem.getSku());
            bi.put("title", extraItem.getTitle());
            bi.put("brand", extraItem.getBrand());
            bi.put("category", extraItem.getCategory());
            bi.put("thumbnail", extraItem.getThumbnail());
            bi.put("condition_grade", extraItem.getConditionGrade().name());
            bi.put("condition_label", extraItem.getConditionLabel());
            bi.put("asking_price", extraItem.getAskingPrice());
            bundleItemsList.add(bi);

            combinedAsking += extraItem.getAskingPrice();

            if (extraItem.getStatus() == ItemStatus.AVAILABLE) {
                extraItem.setStatus(ItemStatus.IN_NEGOTIATION);
                itemRepository.save(extraItem);
            }
        }

        String sessionId = "cs_bundle_" + UUID.randomUUID().toString().substring(0, 8);
        ChatSession newSession = ChatSession.builder()
                .id(sessionId)
                .item(leadItem)
                .buyer(buyer)
                .status(SessionStatus.OPEN)
                .askingPrice(combinedAsking)
                .bundleItems(serializeBundleItems(bundleItemsList))
                .messages(new ArrayList<>())
                .build();
        applyDefaultBookingSettings(newSession, combinedAsking);

        int shippingFee = newSession.getShippingFee() != null ? newSession.getShippingFee() : 0;
        int insuranceFee = newSession.getInsuranceFee() != null ? newSession.getInsuranceFee() : 0;
        String originType = (bundleName != null && !bundleName.isBlank()) ? "BUNDLE_FOLDER" : "WISHLIST_BUNDLE";
        String labelPrefix = (bundleName != null && !bundleName.isBlank())
                ? String.format("Bundle Folder \"%s\"", bundleName.trim())
                : "Direct Wishlist Bundle Channel";

        Message welcomeMsg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(newSession)
                .senderId("sys_bot")
                .senderRole(UserRole.ADMIN)
                .senderName("HighOnTek Escrow Bot")
                .type(MessageType.TEXT)
                .content(String.format("%s opened with %d verified hardware items. Combined asking price: ₹%s. Negotiate individual items or counter on the entire bundle.",
                        labelPrefix, eligibleItems.size(), String.format("%,d", combinedAsking)))
                .metadata(String.format("{\"origin_type\":\"%s\",\"is_bundle\":true,\"item_count\":%d,\"total_asking_price\":%d,\"shipping_fee\":%d,\"insurance_fee\":%d}",
                        originType, eligibleItems.size(), combinedAsking, shippingFee, insuranceFee))
                .createdAt(LocalDateTime.now())
                .build();

        newSession.addMessage(welcomeMsg);
        ChatSession saved = sessionRepository.save(newSession);

        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", sessionId));
        return ResponseEntity.status(HttpStatus.CREATED).body(formatSessionDetail(saved));
    }

    /**
     * POST /api/sessions/{id}/messages
     * Appends a message to the negotiation room and broadcasts.
     */
    @PostMapping("/{id}/messages")
    @Transactional
    public ResponseEntity<Map<String, Object>> addMessage(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found: " + id));

        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : (String) body.getOrDefault("sender", "BUYER");
        String senderId = (String) body.get("senderId");
        if (senderId == null || senderId.isBlank()) {
            senderId = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getId() : "usr_admin_01";
        }
        String senderName = (String) body.get("senderName");
        if (senderName == null || senderName.isBlank()) {
            senderName = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getName() : "HighOnTek Billing Desk";
        }
        String content = (String) body.get("content");
        String imageUrl = (String) body.get("imageUrl");
        String metadata = (String) body.get("metadata");

        if (content == null || content.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message content is required");
        }

        UserRole senderRole = UserRole.valueOf(senderRoleStr != null ? senderRoleStr : "BUYER");
        MessageType type = imageUrl != null ? MessageType.IMAGE : MessageType.TEXT;

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(senderRole)
                .senderName(senderName != null ? senderName : "Anonymous")
                .type(type)
                .content(content)
                .imageUrl(imageUrl)
                .metadata(metadata)
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);

        if (senderRole == UserRole.ADMIN) {
            session.setUnreadBuyer(session.getUnreadBuyer() + 1);
        } else {
            session.setUnreadAdmin(session.getUnreadAdmin() + 1);
        }
        session.setUpdatedAt(LocalDateTime.now());
        sessionRepository.save(session);

        Map<String, Object> msgMap = formatMessage(msg);
        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.status(HttpStatus.CREATED).body(msgMap);
    }

    /**
     * POST /api/sessions/{id}/offer
     * Proposes a structured counter-offer in ₹. Synchronizes negotiated price across sessions.
     */
    @PostMapping("/{id}/offer")
    @Transactional
    public ResponseEntity<Map<String, Object>> submitOffer(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : (String) body.getOrDefault("sender", "BUYER");
        String senderId = (String) body.get("senderId");
        if (senderId == null || senderId.isBlank()) {
            senderId = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getId() : "usr_admin_01";
        }
        String senderName = (String) body.get("senderName");
        if (senderName == null || senderName.isBlank()) {
            senderName = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getName() : "HighOnTek Billing Desk";
        }
        int amount = ((Number) body.get("amount")).intValue();
        String messageText = (String) body.get("messageText");

        session.setLastOfferAmount(amount);
        session.setLastOfferBy(senderRoleStr);
        session.setOfferStatus("PENDING");
        session.setStatus(SessionStatus.OFFER_MADE);
        session.setUpdatedAt(LocalDateTime.now());

        // Price Synchronization across negotiations
        String buyerId = session.getBuyer().getId();
        List<Map<String, Object>> bundleItems = parseBundleItems(session.getBundleItems());
        if (body.containsKey("items")) {
            try {
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> itemOffers = (List<Map<String, Object>>) body.get("items");
                int calculatedTotal = 0;
                for (Map<String, Object> io : itemOffers) {
                    String itId = (String) io.get("itemId");
                    int itPrice = ((Number) io.get("price")).intValue();
                    calculatedTotal += itPrice;
                    updateBuyerItemPrice(buyerId, itId, itPrice, id);
                    for (Map<String, Object> bi : bundleItems) {
                        if (itId.equals(bi.get("id"))) {
                            bi.put("item_negotiated_price", itPrice);
                        }
                    }
                }
                if (!bundleItems.isEmpty()) {
                    session.setBundleItems(serializeBundleItems(bundleItems));
                }
                if (amount <= 0 && calculatedTotal > 0) {
                    amount = calculatedTotal;
                    session.setLastOfferAmount(amount);
                }
            } catch (Exception e) {
                log.warn("Failed to parse itemized offers: {}", e.getMessage());
            }
        } else if (bundleItems.isEmpty()) {
            updateBuyerItemPrice(buyerId, session.getItem().getId(), amount, id);
        }

        List<Map<String, Object>> activeItemsForBill = getAllActiveItemsForSession(session);
        int hardwareSubtotal = activeItemsForBill.stream()
                .mapToInt(it -> it.get("negotiated_price") != null ? ((Number) it.get("negotiated_price")).intValue() : ((Number) it.get("asking_price")).intValue())
                .sum();
        int totalAsking = activeItemsForBill.stream()
                .mapToInt(it -> it.get("asking_price") != null ? ((Number) it.get("asking_price")).intValue() : 0)
                .sum();

        Map<String, Object> offerBillMeta = new LinkedHashMap<>();
        offerBillMeta.put("offer_amount", amount);
        offerBillMeta.put("offered_by", senderRoleStr);
        offerBillMeta.put("message", messageText != null ? messageText : "");
        offerBillMeta.put("line_items", activeItemsForBill);
        offerBillMeta.put("hardware_subtotal", hardwareSubtotal);
        offerBillMeta.put("total_asking_price", totalAsking);
        offerBillMeta.put("fulfillment_type", session.getFulfillmentType() != null ? session.getFulfillmentType() : "SELF_PICKUP");
        offerBillMeta.put("shipping_fee", session.getShippingFee() != null ? session.getShippingFee() : 0);
        offerBillMeta.put("insurance_fee", session.getInsuranceFee() != null ? session.getInsuranceFee() : 0);
        offerBillMeta.put("handling_fee", session.getHandlingFee() != null ? session.getHandlingFee() : 0);
        offerBillMeta.put("grand_total", hardwareSubtotal + (session.getShippingFee() != null ? session.getShippingFee() : 0) + (session.getInsuranceFee() != null ? session.getInsuranceFee() : 0) + (session.getHandlingFee() != null ? session.getHandlingFee() : 0));

        String meta = "{}";
        try {
            meta = objectMapper.writeValueAsString(offerBillMeta);
        } catch (Exception e) {}

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(UserRole.valueOf(senderRoleStr))
                .senderName(senderName)
                .type(MessageType.OFFER)
                .content(messageText != null ? messageText : senderRoleStr + " proposed an offer of ₹" + amount)
                .metadata(meta)
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/item-offer
     * Proposes a structured counter-offer on a specific item within an individual or bundle deal.
     */
    @PostMapping("/{id}/item-offer")
    @Transactional
    public ResponseEntity<Map<String, Object>> submitItemOffer(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : (String) body.getOrDefault("sender", "BUYER");
        String senderId = (String) body.get("senderId");
        if (senderId == null || senderId.isBlank()) {
            senderId = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getId() : "usr_admin_01";
        }
        String senderName = (String) body.get("senderName");
        if (senderName == null || senderName.isBlank()) {
            senderName = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getName() : "HighOnTek Billing Desk";
        }
        String itemId = (String) body.get("itemId");
        int itemPrice = ((Number) body.get("itemOfferPrice")).intValue();
        String messageText = (String) body.get("messageText");

        // Find the item details
        InventoryItem targetItem = itemRepository.findById(itemId).orElse(null);
        String itemSku = targetItem != null ? targetItem.getSku() : itemId;
        String itemTitle = targetItem != null ? targetItem.getTitle() : "Item";

        // Update in BuyerPriceSync
        updateBuyerItemPrice(session.getBuyer().getId(), itemId, itemPrice, id);

        // Update in session bundleItems if present
        List<Map<String, Object>> bundleItems = parseBundleItems(session.getBundleItems());
        boolean inBundle = false;
        for (Map<String, Object> bi : bundleItems) {
            if (itemId.equals(bi.get("id"))) {
                bi.put("item_negotiated_price", itemPrice);
                inBundle = true;
                break;
            }
        }
        if (inBundle) {
            session.setBundleItems(serializeBundleItems(bundleItems));
        }

        // Recalculate total bundle offer
        int totalBundleOffer = 0;
        List<Map<String, Object>> allItems = getAllActiveItemsForSession(session);
        for (Map<String, Object> it : allItems) {
            String curId = (String) it.get("id");
            if (curId.equals(itemId)) {
                totalBundleOffer += itemPrice;
            } else if (it.get("item_negotiated_price") != null) {
                totalBundleOffer += ((Number) it.get("item_negotiated_price")).intValue();
            } else if (it.get("synced_negotiated_price") != null) {
                totalBundleOffer += ((Number) it.get("synced_negotiated_price")).intValue();
            } else {
                totalBundleOffer += ((Number) it.get("asking_price")).intValue();
            }
        }

        session.setLastOfferAmount(totalBundleOffer);
        session.setLastOfferBy(senderRoleStr);
        session.setOfferStatus("PENDING");
        session.setStatus(SessionStatus.OFFER_MADE);
        session.setUpdatedAt(LocalDateTime.now());

        Map<String, Object> metaMap = new LinkedHashMap<>();
        metaMap.put("item_id", itemId);
        metaMap.put("item_sku", itemSku);
        metaMap.put("item_title", itemTitle);
        metaMap.put("item_price", itemPrice);
        metaMap.put("total_bundle_price", totalBundleOffer);
        List<Map<String, Object>> activeItemsForBill = getAllActiveItemsForSession(session);
        int hardwareSubtotal = activeItemsForBill.stream()
                .mapToInt(it -> it.get("negotiated_price") != null ? ((Number) it.get("negotiated_price")).intValue() : ((Number) it.get("asking_price")).intValue())
                .sum();
        int totalAsking = activeItemsForBill.stream()
                .mapToInt(it -> it.get("asking_price") != null ? ((Number) it.get("asking_price")).intValue() : 0)
                .sum();
        metaMap.put("line_items", activeItemsForBill);
        metaMap.put("hardware_subtotal", hardwareSubtotal);
        metaMap.put("total_asking_price", totalAsking);
        metaMap.put("fulfillment_type", session.getFulfillmentType() != null ? session.getFulfillmentType() : "SELF_PICKUP");
        metaMap.put("shipping_fee", session.getShippingFee() != null ? session.getShippingFee() : 0);
        metaMap.put("insurance_fee", session.getInsuranceFee() != null ? session.getInsuranceFee() : 0);
        metaMap.put("handling_fee", session.getHandlingFee() != null ? session.getHandlingFee() : 0);
        metaMap.put("grand_total", hardwareSubtotal + (session.getShippingFee() != null ? session.getShippingFee() : 0) + (session.getInsuranceFee() != null ? session.getInsuranceFee() : 0) + (session.getHandlingFee() != null ? session.getHandlingFee() : 0));

        String metaStr;
        try {
            metaStr = objectMapper.writeValueAsString(metaMap);
        } catch (Exception e) {
            metaStr = "{}";
        }

        String displayContent = messageText != null && !messageText.isBlank()
                ? messageText
                : String.format("%s proposed ₹%s for %s (%s). Total bundle: ₹%s",
                senderRoleStr, String.format("%,d", itemPrice), itemTitle, itemSku, String.format("%,d", totalBundleOffer));

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(UserRole.valueOf(senderRoleStr))
                .senderName(senderName)
                .type(MessageType.ITEM_OFFER)
                .content(displayContent)
                .metadata(metaStr)
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/items
     * Adds an additional product into an active negotiation, turning it into or expanding a bundle deal.
     */
    @PostMapping("/{id}/items")
    @Transactional
    public ResponseEntity<Map<String, Object>> addItemToSession(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        String itemId = (String) body.get("itemId");
        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : (String) body.getOrDefault("sender", "BUYER");
        String senderId = (String) body.get("senderId");
        if (senderId == null || senderId.isBlank()) {
            senderId = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getId() : "usr_admin_01";
        }
        String senderName = (String) body.get("senderName");
        if (senderName == null || senderName.isBlank()) {
            senderName = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getName() : "HighOnTek Billing Desk";
        }

        if (itemId == null || itemId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "itemId is required");
        }

        InventoryItem newItem = itemRepository.findById(itemId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item not found: " + itemId));

        if (session.getItem().getId().equals(itemId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Item already present in this negotiation");
        }

        List<Map<String, Object>> bundleItems = parseBundleItems(session.getBundleItems());
        for (Map<String, Object> bi : bundleItems) {
            if (itemId.equals(bi.get("id"))) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Item already in bundle");
            }
        }

        Map<String, Object> itemData = new LinkedHashMap<>();
        itemData.put("id", newItem.getId());
        itemData.put("sku", newItem.getSku());
        itemData.put("title", newItem.getTitle());
        itemData.put("brand", newItem.getBrand());
        itemData.put("category", newItem.getCategory());
        itemData.put("thumbnail", newItem.getThumbnail());
        itemData.put("condition_grade", newItem.getConditionGrade().name());
        itemData.put("condition_label", newItem.getConditionLabel());
        itemData.put("asking_price", newItem.getAskingPrice());
        bundleItems.add(itemData);

        session.setBundleItems(serializeBundleItems(bundleItems));

        int totalAsking = session.getItem().getAskingPrice();
        for (Map<String, Object> bi : bundleItems) {
            totalAsking += ((Number) bi.get("asking_price")).intValue();
        }
        session.setAskingPrice(totalAsking);
        session.setUpdatedAt(LocalDateTime.now());

        if (newItem.getStatus() == ItemStatus.AVAILABLE) {
            newItem.setStatus(ItemStatus.IN_NEGOTIATION);
            itemRepository.save(newItem);
            messagingTemplate.convertAndSend("/topic/marketplace.itemStatusChanged", Map.of(
                    "itemId", newItem.getId(),
                    "status", "IN_NEGOTIATION"
            ));
        }

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(UserRole.valueOf(senderRoleStr))
                .senderName(senderName)
                .type(MessageType.ITEM_ADDED)
                .content(String.format("Added %s (SKU: %s) to this negotiation deal. Total bundle asking price is now ₹%s.",
                        newItem.getTitle(), newItem.getSku(), String.format("%,d", totalAsking)))
                .metadata(String.format("{\"item_id\":\"%s\",\"sku\":\"%s\",\"title\":\"%s\",\"total_asking_price\":%d}",
                        newItem.getId(), newItem.getSku(), newItem.getTitle(), totalAsking))
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * DELETE /api/sessions/{id}/items/{itemId}
     * Removes a product from a multi-item bundle negotiation deal.
     */
    @DeleteMapping("/{id}/items/{itemId}")
    @Transactional
    public ResponseEntity<Map<String, Object>> removeItemFromSession(
            @PathVariable String id,
            @PathVariable String itemId,
            @RequestParam(required = false, defaultValue = "BUYER") String senderRole,
            @RequestParam(required = false, defaultValue = "User") String senderName
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        List<Map<String, Object>> bundleItems = parseBundleItems(session.getBundleItems());
        boolean isLead = session.getItem().getId().equals(itemId);

        if (bundleItems.isEmpty() && isLead) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot remove the only item. Use Drop Deal to cancel.");
        }

        String removedTitle = "";
        String removedSku = "";

        if (isLead) {
            removedTitle = session.getItem().getTitle();
            removedSku = session.getItem().getSku();
            Map<String, Object> nextItemMap = bundleItems.remove(0);
            InventoryItem nextLeadItem = itemRepository.findById((String) nextItemMap.get("id"))
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Next lead item not found"));
            session.setItem(nextLeadItem);
            session.setBundleItems(serializeBundleItems(bundleItems));
        } else {
            Iterator<Map<String, Object>> iterator = bundleItems.iterator();
            while (iterator.hasNext()) {
                Map<String, Object> bi = iterator.next();
                if (itemId.equals(bi.get("id"))) {
                    removedTitle = (String) bi.get("title");
                    removedSku = (String) bi.get("sku");
                    iterator.remove();
                    break;
                }
            }
            session.setBundleItems(serializeBundleItems(bundleItems));
        }

        int totalAsking = session.getItem().getAskingPrice();
        for (Map<String, Object> bi : bundleItems) {
            totalAsking += ((Number) bi.get("asking_price")).intValue();
        }
        session.setAskingPrice(totalAsking);
        session.setUpdatedAt(LocalDateTime.now());

        InventoryItem removedItem = itemRepository.findById(itemId).orElse(null);
        if (removedItem != null) {
            List<ChatSession> otherSessions = sessionRepository.findActiveSessionsForItem(itemId);
            long activeOtherCount = otherSessions.stream()
                    .filter(cs -> !cs.getId().equals(id) && cs.getStatus() != SessionStatus.DROPPED && cs.getStatus() != SessionStatus.CLOSED)
                    .count();
            if (activeOtherCount == 0) {
                removedItem.setStatus(ItemStatus.AVAILABLE);
                itemRepository.save(removedItem);
                messagingTemplate.convertAndSend("/topic/marketplace.itemStatusChanged", Map.of(
                        "itemId", removedItem.getId(),
                        "status", "AVAILABLE"
                ));
            }
        }

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId("sys_bundle")
                .senderRole(UserRole.valueOf(senderRole))
                .senderName(senderName)
                .type(MessageType.ITEM_REMOVED)
                .content(String.format("Removed %s (SKU: %s) from negotiation deal. Total asking price updated to ₹%s.",
                        removedTitle, removedSku, String.format("%,d", totalAsking)))
                .metadata(String.format("{\"removed_item_id\":\"%s\",\"total_asking_price\":%d}", itemId, totalAsking))
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/drop
     * Drops/cancels an active negotiation channel, releases hardware back to stock.
     */
    @PostMapping("/{id}/drop")
    @Transactional
    public ResponseEntity<Map<String, Object>> dropSession(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        if (session.getStatus() == SessionStatus.SOLD) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot drop a completed or settled order.");
        }

        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : (String) body.getOrDefault("sender", "BUYER");
        String senderId = (String) body.get("senderId");
        if (senderId == null || senderId.isBlank()) {
            senderId = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getId() : "usr_admin_01";
        }
        String senderName = (String) body.get("senderName");
        if (senderName == null || senderName.isBlank()) {
            senderName = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getName() : "HighOnTek Billing Desk";
        }
        String reason = (String) body.get("reason");

        session.setStatus(SessionStatus.DROPPED);
        session.setUpdatedAt(LocalDateTime.now());

        // Release hardware reservations for all items in the session
        List<Map<String, Object>> activeItems = getAllActiveItemsForSession(session);
        for (Map<String, Object> it : activeItems) {
            String itemId = (String) it.get("id");
            InventoryItem invItem = itemRepository.findById(itemId).orElse(null);
            if (invItem != null && invItem.getStatus() == ItemStatus.IN_NEGOTIATION) {
                List<ChatSession> competing = sessionRepository.findActiveSessionsForItem(itemId);
                long activeOtherCount = competing.stream()
                        .filter(cs -> !cs.getId().equals(id) && cs.getStatus() != SessionStatus.DROPPED && cs.getStatus() != SessionStatus.CLOSED)
                        .count();
                if (activeOtherCount == 0) {
                    invItem.setStatus(ItemStatus.AVAILABLE);
                    itemRepository.save(invItem);
                    messagingTemplate.convertAndSend("/topic/marketplace.itemStatusChanged", Map.of(
                            "itemId", invItem.getId(),
                            "status", "AVAILABLE"
                    ));
                }
            }
        }

        String dropMsgText = reason != null && !reason.isBlank()
                ? String.format("Negotiation dropped by %s (%s). Reason: %s. Reserved hardware released back to showroom.",
                senderName, senderRoleStr, reason)
                : String.format("Negotiation dropped by %s (%s). Deal archived and hardware released back to showroom.",
                senderName, senderRoleStr);

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(UserRole.valueOf(senderRoleStr))
                .senderName(senderName)
                .type(MessageType.DROPPED)
                .content(dropMsgText)
                .metadata(String.format("{\"dropped_by\":\"%s\",\"reason\":\"%s\"}",
                        senderRoleStr, reason != null ? reason : ""))
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);

        // Multi-channel notification on deal drop/cancellation
        try {
            notificationService.sendCancellationOrReturnAlert(session, session.getBuyer(), reason != null ? reason : "Deal dropped", "DEAL_DROPPED");
        } catch (Exception e) {
            log.warn("Failed to dispatch drop notification: {}", e.getMessage());
        }

        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * GET /api/sessions/orders?buyerId=...
     * Retrieves confirmed, payment-pending, and completed past orders for a buyer.
     */
    @GetMapping("/orders")
    @Transactional(readOnly = true)
    public ResponseEntity<List<Map<String, Object>>> getBuyerOrders(
            @RequestParam(required = true) String buyerId
    ) {
        List<ChatSession> buyerSessions = sessionRepository.findByBuyerId(buyerId);
        List<Map<String, Object>> orders = buyerSessions.stream()
                .filter(s -> s.getStatus() == SessionStatus.AGREED 
                          || s.getStatus() == SessionStatus.PAYMENT_PENDING 
                          || s.getStatus() == SessionStatus.SOLD
                          || s.getStatus() == SessionStatus.CANCELLATION_REQUESTED
                          || s.getStatus() == SessionStatus.CANCELLED
                          || s.getStatus() == SessionStatus.RETURN_REQUESTED
                          || s.getStatus() == SessionStatus.RETURNED)
                .map(this::formatSessionDetail)
                .sorted((a, b) -> ((LocalDateTime) b.get("updated_at")).compareTo((LocalDateTime) a.get("updated_at")))
                .collect(Collectors.toList());

        return ResponseEntity.ok(orders);
    }

    /**
     * POST /api/sessions/{id}/accept-offer
     * Agrees to the proposed price.
     */
    @PostMapping("/{id}/accept-offer")
    @Transactional
    public ResponseEntity<Map<String, Object>> acceptOffer(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : (String) body.getOrDefault("sender", "BUYER");
        String senderId = (String) body.get("senderId");
        if (senderId == null || senderId.isBlank()) {
            senderId = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getId() : "usr_admin_01";
        }
        String senderName = (String) body.get("senderName");
        if (senderName == null || senderName.isBlank()) {
            senderName = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getName() : "HighOnTek Billing Desk";
        }

        int finalPrice = session.getLastOfferAmount() != null ? session.getLastOfferAmount() : session.getAskingPrice();
        session.setAgreedPrice(finalPrice);
        session.setOfferStatus("ACCEPTED");
        session.setStatus(SessionStatus.AGREED);
        session.setUpdatedAt(LocalDateTime.now());

        String meta = String.format("{\"agreed_price\":%d,\"accepted_by\":\"%s\"}", finalPrice, senderRoleStr);

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(UserRole.valueOf(senderRoleStr))
                .senderName(senderName)
                .type(MessageType.OFFER_ACCEPT)
                .content(String.format("Offer of ₹%d accepted! Price finalized. Ready for manual UPI settlement.", finalPrice))
                .metadata(meta)
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/decline-offer
     */
    @PostMapping("/{id}/decline-offer")
    @Transactional
    public ResponseEntity<Map<String, Object>> declineOffer(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : (String) body.getOrDefault("sender", "BUYER");
        String senderId = (String) body.get("senderId");
        if (senderId == null || senderId.isBlank()) {
            senderId = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getId() : "usr_admin_01";
        }
        String senderName = (String) body.get("senderName");
        if (senderName == null || senderName.isBlank()) {
            senderName = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getName() : "HighOnTek Billing Desk";
        }
        String reason = (String) body.get("reason");

        session.setOfferStatus("DECLINED");
        session.setStatus(SessionStatus.OPEN);
        session.setUpdatedAt(LocalDateTime.now());

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(UserRole.valueOf(senderRoleStr))
                .senderName(senderName)
                .type(MessageType.OFFER_DECLINE)
                .content(reason != null ? reason : "Offer was declined.")
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/bill
     * Generates an official itemized bill breakdown in the chat showing each hardware price,
     * subtotal, additional charges (shipping, transit insurance, handling), and grand total.
     */
    /**
     * POST /api/sessions/{id}/fulfillment
     * Buyer or Admin updates fulfillment mode (SELF_PICKUP, BUYER_COURIER, HIGHONTEK_DELIVERY).
     * If SELF_PICKUP or BUYER_COURIER, shipping and insurance are set to ₹0.
     */
    @PostMapping("/{id}/fulfillment")
    @Transactional
    public ResponseEntity<Map<String, Object>> updateFulfillment(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        String fulfillmentType = body.get("fulfillmentType") != null ? String.valueOf(body.get("fulfillmentType")).toUpperCase() : platformConfigService.getDefaultDeliveryMethod();
        List<String> enabledDelivery = platformConfigService.getEnabledDeliveryMethods();
        if (!enabledDelivery.contains(fulfillmentType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Delivery mode '" + fulfillmentType + "' is currently disabled by HighOnTek Admin.");
        }
        boolean deliveryRequested = Boolean.TRUE.equals(body.get("deliveryRequested")) || "HIGHONTEK_DELIVERY".equalsIgnoreCase(fulfillmentType);
        String deliveryNotes = (String) body.get("deliveryNotes");
        String shippingAddress = (String) body.get("shippingAddress");

        session.setFulfillmentType(fulfillmentType);
        session.setDeliveryRequested(deliveryRequested);
        if (deliveryNotes != null) session.setDeliveryNotes(deliveryNotes);
        if (shippingAddress != null) session.setShippingAddress(shippingAddress);

        List<Map<String, Object>> activeItems = getAllActiveItemsForSession(session);
        int hardwareSubtotal = activeItems.stream()
                .mapToInt(it -> it.get("negotiated_price") != null ? ((Number) it.get("negotiated_price")).intValue() : ((Number) it.get("asking_price")).intValue())
                .sum();

        if ("SELF_PICKUP".equalsIgnoreCase(fulfillmentType)) {
            session.setShippingFee(0);
            session.setInsuranceFee(0);
            session.setTrackingNumber(null);
            session.setPickupStatus(session.getStatus() == SessionStatus.SOLD ? "READY_FOR_PICKUP" : "NOT_APPLICABLE");
            session.setCarrier("Self-Pickup / Bench Collection");
        } else if ("BUYER_COURIER".equalsIgnoreCase(fulfillmentType)) {
            session.setShippingFee(0);
            session.setInsuranceFee(0);
            session.setPickupStatus(session.getStatus() == SessionStatus.SOLD ? "READY_FOR_PICKUP" : "NOT_APPLICABLE");
            session.setCarrier("Buyer-Arranged Courier / Porter");
        } else if ("HIGHONTEK_DELIVERY".equalsIgnoreCase(fulfillmentType)) {
            session.setCarrier("BlueDart Apex Express");
            session.setPickupStatus(session.getTrackingNumber() != null && !session.getTrackingNumber().isBlank() ? "DISPATCHED" : "AWAITING_DISPATCH");
            if (body.get("shippingFee") != null) {
                session.setShippingFee(((Number) body.get("shippingFee")).intValue());
            } else if (session.getShippingFee() == null || session.getShippingFee() == 0) {
                session.setShippingFee(platformConfigService.getDefaultShippingFee());
            }
            if (body.get("insuranceFee") != null) {
                session.setInsuranceFee(((Number) body.get("insuranceFee")).intValue());
            }
        }

        int total = hardwareSubtotal + (session.getShippingFee() != null ? session.getShippingFee() : 0) + (session.getInsuranceFee() != null ? session.getInsuranceFee() : 0) + (session.getHandlingFee() != null ? session.getHandlingFee() : 0);
        session.setTotalAmount(total);
        session.setUpdatedAt(LocalDateTime.now());

        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : "BUYER";
        String senderId = "ADMIN".equalsIgnoreCase(senderRoleStr) ? "usr_admin_01" : session.getBuyer().getId();
        String senderName = "ADMIN".equalsIgnoreCase(senderRoleStr) ? "HighOnTek Billing Desk" : session.getBuyer().getName();

        String label = "SELF_PICKUP".equalsIgnoreCase(fulfillmentType) ? "Self-Pickup / Bench Collection (₹0 freight)" :
                "BUYER_COURIER".equalsIgnoreCase(fulfillmentType) ? "Buyer-Arranged Courier / Porter (₹0 freight)" :
                String.format("HighOnTek Insured Express Delivery (+₹%s freight, +₹%s insurance)",
                        String.format("%,d", session.getShippingFee() != null ? session.getShippingFee() : 0),
                        String.format("%,d", session.getInsuranceFee() != null ? session.getInsuranceFee() : 0));

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(UserRole.valueOf(senderRoleStr))
                .senderName(senderName)
                .type(MessageType.FULFILLMENT_UPDATED)
                .content(String.format("Fulfillment method updated: %s. Total Amount Payable: ₹%s.", label, String.format("%,d", total)))
                .metadata(String.format("{\"fulfillment_type\":\"%s\",\"shipping_fee\":%d,\"insurance_fee\":%d,\"grand_total\":%d,\"notes\":\"%s\"}",
                        fulfillmentType, session.getShippingFee() != null ? session.getShippingFee() : 0, session.getInsuranceFee() != null ? session.getInsuranceFee() : 0, total, deliveryNotes != null ? deliveryNotes : ""))
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);

        // Automated multi-channel bill notification upon fulfillment confirmation
        try {
            notificationService.sendBillNotification(session, session.getBuyer(), fulfillmentType, total);
        } catch (Exception e) {
            log.warn("Failed to dispatch bill notification: {}", e.getMessage());
        }

        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);
        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/payment-method
     * Buyer or Admin selects payment mode (UPI_QR, BANK_TRANSFER, CASH_AT_PICKUP) from admin-enabled choices.
     * When UPI_QR is chosen on an agreed/active bill, dynamically prepares exact bill UPI QR details.
     */
    @PostMapping("/{id}/payment-method")
    @Transactional
    public ResponseEntity<Map<String, Object>> updatePaymentMethod(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        String method = body.get("paymentMethod") != null
                ? String.valueOf(body.get("paymentMethod")).toUpperCase()
                : platformConfigService.getDefaultPaymentMethod();
        List<String> enabledPay = platformConfigService.getEnabledPaymentMethods();
        if (!enabledPay.contains(method)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Payment method '" + method + "' is disabled by Admin.");
        }

        session.setPaymentMethod(method);
        if (session.getTotalAmount() == null) {
            int base = session.getAgreedPrice() != null ? session.getAgreedPrice() : session.getAskingPrice();
            session.setTotalAmount(base + (session.getShippingFee() != null ? session.getShippingFee() : 0)
                    + (session.getInsuranceFee() != null ? session.getInsuranceFee() : 0)
                    + (session.getHandlingFee() != null ? session.getHandlingFee() : 0));
        }
        session.setUpdatedAt(LocalDateTime.now());

        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : "BUYER";
        String senderId = "ADMIN".equalsIgnoreCase(senderRoleStr) ? "usr_admin_01" : session.getBuyer().getId();
        String senderName = "ADMIN".equalsIgnoreCase(senderRoleStr) ? "HighOnTek Billing Desk" : session.getBuyer().getName();

        int grandTotal = session.getTotalAmount();
        String upiId = platformConfigService.getUpiId();
        String qrUrl = PlatformConfigService.buildQrUrl(upiId, grandTotal, session.getId());
        String upiUri = PlatformConfigService.buildUpiUri(upiId, grandTotal, session.getId());

        Map<String, Object> metaMap = new LinkedHashMap<>();
        metaMap.put("payment_method", method);
        metaMap.put("amount", grandTotal);
        metaMap.put("total_amount", grandTotal);
        if ("UPI_QR".equals(method)) {
            metaMap.put("upi_id", upiId);
            metaMap.put("qr_url", qrUrl);
            metaMap.put("upi_uri", upiUri);
            session.setStatus(SessionStatus.PAYMENT_PENDING);
        }

        String metaStr = "{}";
        try { metaStr = objectMapper.writeValueAsString(metaMap); } catch (Exception ignored) {}

        String label = switch (method) {
            case "UPI_QR" -> String.format("UPI QR Payment Selected for ₹%s (UPI: %s). Scan QR and upload screenshot or UTR.", String.format("%,d", grandTotal), upiId);
            case "BANK_TRANSFER" -> String.format("Bank Transfer / IMPS Selected for ₹%s. Upload payment screenshot or UTR once transferred.", String.format("%,d", grandTotal));
            case "CASH_AT_PICKUP" -> String.format("Cash at Bench Pickup Selected (₹%s). Admin will confirm upon collection.", String.format("%,d", grandTotal));
            default -> "Payment method updated to " + method;
        };

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(UserRole.valueOf(senderRoleStr))
                .senderName(senderName)
                .type("UPI_QR".equals(method) ? MessageType.PAYMENT_REQUEST : MessageType.CHARGES_UPDATED)
                .content(label)
                .metadata(metaStr)
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);

        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);
        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/charges
     * Admin modifies logistics, freight, insurance, or handling charges at any time during negotiation.
     */
    @PostMapping("/{id}/charges")
    @Transactional
    public ResponseEntity<Map<String, Object>> updateCharges(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        int shippingFee = body.get("shippingFee") != null ? ((Number) body.get("shippingFee")).intValue() : (session.getShippingFee() != null ? session.getShippingFee() : 0);
        int insuranceFee = body.get("insuranceFee") != null ? ((Number) body.get("insuranceFee")).intValue() : (session.getInsuranceFee() != null ? session.getInsuranceFee() : 0);
        int handlingFee = body.get("handlingFee") != null ? ((Number) body.get("handlingFee")).intValue() : (session.getHandlingFee() != null ? session.getHandlingFee() : 0);

        session.setShippingFee(shippingFee);
        session.setInsuranceFee(insuranceFee);
        session.setHandlingFee(handlingFee);

        if (shippingFee > 0 && "SELF_PICKUP".equals(session.getFulfillmentType())) {
            session.setFulfillmentType("HIGHONTEK_DELIVERY");
            session.setCarrier("BlueDart Apex Express");
        }

        List<Map<String, Object>> activeItems = getAllActiveItemsForSession(session);
        int hardwareSubtotal = activeItems.stream()
                .mapToInt(it -> it.get("negotiated_price") != null ? ((Number) it.get("negotiated_price")).intValue() : ((Number) it.get("asking_price")).intValue())
                .sum();

        int grandTotal = hardwareSubtotal + shippingFee + insuranceFee + handlingFee;
        session.setTotalAmount(grandTotal);
        session.setUpdatedAt(LocalDateTime.now());

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId("usr_admin_01")
                .senderRole(UserRole.ADMIN)
                .senderName("HighOnTek Billing Desk")
                .type(MessageType.CHARGES_UPDATED)
                .content(String.format("Logistics & Charges updated by Admin: Express Freight: ₹%s | Transit Insurance: ₹%s | Handling: ₹%s. Total Amount Payable: ₹%s.",
                        String.format("%,d", shippingFee), String.format("%,d", insuranceFee), String.format("%,d", handlingFee), String.format("%,d", grandTotal)))
                .metadata(String.format("{\"shipping_fee\":%d,\"insurance_fee\":%d,\"handling_fee\":%d,\"grand_total\":%d,\"hardware_subtotal\":%d}",
                        shippingFee, insuranceFee, handlingFee, grandTotal, hardwareSubtotal))
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);
        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    @PostMapping("/{id}/bill")
    @Transactional
    public ResponseEntity<Map<String, Object>> generateBill(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        int shippingFee = body.get("shippingFee") != null ? ((Number) body.get("shippingFee")).intValue() : (session.getShippingFee() != null ? session.getShippingFee() : 450);
        int insuranceFee = body.get("insuranceFee") != null ? ((Number) body.get("insuranceFee")).intValue() : (session.getInsuranceFee() != null ? session.getInsuranceFee() : 250);
        int handlingFee = body.get("handlingFee") != null ? ((Number) body.get("handlingFee")).intValue() : (session.getHandlingFee() != null ? session.getHandlingFee() : 0);

        List<Map<String, Object>> activeItems = getAllActiveItemsForSession(session);
        int hardwareSubtotal = 0;
        List<Map<String, Object>> lineItems = new ArrayList<>();

        for (Map<String, Object> it : activeItems) {
            String itId = (String) it.get("id");
            String title = (String) it.get("title");
            String sku = (String) it.get("sku");
            int asking = ((Number) it.get("asking_price")).intValue();
            int unitPrice = asking;
            if (it.get("item_negotiated_price") != null) {
                unitPrice = ((Number) it.get("item_negotiated_price")).intValue();
            } else if (it.get("synced_negotiated_price") != null) {
                unitPrice = ((Number) it.get("synced_negotiated_price")).intValue();
            } else if (session.getAgreedPrice() != null && activeItems.size() == 1) {
                unitPrice = session.getAgreedPrice();
            }
            hardwareSubtotal += unitPrice;

            Map<String, Object> li = new LinkedHashMap<>();
            li.put("id", itId);
            li.put("title", title);
            li.put("sku", sku);
            li.put("asking_price", asking);
            li.put("unit_price", unitPrice);
            li.put("discount", Math.max(0, asking - unitPrice));
            lineItems.add(li);
        }

        int grandTotal = hardwareSubtotal + shippingFee + insuranceFee + handlingFee;

        session.setShippingFee(shippingFee);
        session.setInsuranceFee(insuranceFee);
        session.setHandlingFee(handlingFee);
        session.setTotalAmount(grandTotal);
        session.setUpdatedAt(LocalDateTime.now());

        Map<String, Object> billMeta = new LinkedHashMap<>();
        billMeta.put("line_items", lineItems);
        billMeta.put("hardware_subtotal", hardwareSubtotal);
        billMeta.put("shipping_fee", shippingFee);
        billMeta.put("insurance_fee", insuranceFee);
        billMeta.put("handling_fee", handlingFee);
        billMeta.put("grand_total", grandTotal);
        billMeta.put("carrier", session.getCarrier());

        String billMetaStr = "{}";
        try {
            billMetaStr = objectMapper.writeValueAsString(billMeta);
        } catch (Exception e) {}

        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : "ADMIN";
        String senderId = "ADMIN".equalsIgnoreCase(senderRoleStr) ? "usr_admin_01" : session.getBuyer().getId();
        String senderName = "ADMIN".equalsIgnoreCase(senderRoleStr) ? "HighOnTek Billing Desk" : session.getBuyer().getName();

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(UserRole.valueOf(senderRoleStr))
                .senderName(senderName)
                .type(MessageType.BILL_BREAKDOWN)
                .content(String.format("COMPLETE ITEMIZED BILL: Hardware Subtotal: ₹%s | Shipping: ₹%s | Insurance: ₹%s | Total Payable: ₹%s",
                        String.format("%,d", hardwareSubtotal), String.format("%,d", shippingFee), String.format("%,d", insuranceFee), String.format("%,d", grandTotal)))
                .metadata(billMetaStr)
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/request-upi
     * Admin dispatches UPI payment details and QR code with complete itemized bill.
     */
    @PostMapping("/{id}/request-upi")
    @Transactional
    public ResponseEntity<Map<String, Object>> requestUPI(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        String senderId = (String) body.get("senderId");
        String senderName = (String) body.get("senderName");
        String upiId = (String) body.get("upiId");
        if (upiId == null || upiId.isBlank()) {
            upiId = platformConfigService.getUpiId();
        }

        boolean isOwnLogistics = "SELF_PICKUP".equalsIgnoreCase(session.getFulfillmentType())
                || "BUYER_COURIER".equalsIgnoreCase(session.getFulfillmentType());
        int defaultShip = isOwnLogistics ? 0 : platformConfigService.getDefaultShippingFee();
        int shippingFee = body.get("shippingFee") != null ? ((Number) body.get("shippingFee")).intValue() : (session.getShippingFee() != null ? session.getShippingFee() : defaultShip);
        int insuranceFee = body.get("insuranceFee") != null ? ((Number) body.get("insuranceFee")).intValue() : (session.getInsuranceFee() != null ? session.getInsuranceFee() : 0);
        int handlingFee = body.get("handlingFee") != null ? ((Number) body.get("handlingFee")).intValue() : (session.getHandlingFee() != null ? session.getHandlingFee() : 0);

        int hardwareAmount = session.getAgreedPrice() != null ? session.getAgreedPrice() : session.getAskingPrice();
        int grandTotal = hardwareAmount + shippingFee + insuranceFee + handlingFee;

        session.setShippingFee(shippingFee);
        session.setInsuranceFee(insuranceFee);
        session.setHandlingFee(handlingFee);
        session.setTotalAmount(grandTotal);
        session.setPaymentMethod("UPI_QR");
        session.setStatus(SessionStatus.PAYMENT_PENDING);
        session.setUpdatedAt(LocalDateTime.now());

        String qrUrl = PlatformConfigService.buildQrUrl(upiId, grandTotal, session.getId());
        String upiUri = PlatformConfigService.buildUpiUri(upiId, grandTotal, session.getId());

        List<Map<String, Object>> activeItems = getAllActiveItemsForSession(session);
        List<Map<String, Object>> lineItems = new ArrayList<>();
        for (Map<String, Object> it : activeItems) {
            Map<String, Object> li = new LinkedHashMap<>();
            li.put("id", it.get("id"));
            li.put("title", it.get("title"));
            li.put("sku", it.get("sku"));
            li.put("price", it.get("item_negotiated_price") != null ? it.get("item_negotiated_price") : (it.get("synced_negotiated_price") != null ? it.get("synced_negotiated_price") : it.get("asking_price")));
            lineItems.add(li);
        }

        Map<String, Object> metaMap = new LinkedHashMap<>();
        metaMap.put("amount", grandTotal);
        metaMap.put("hardware_subtotal", hardwareAmount);
        metaMap.put("shipping_fee", shippingFee);
        metaMap.put("insurance_fee", insuranceFee);
        metaMap.put("handling_fee", handlingFee);
        metaMap.put("total_amount", grandTotal);
        metaMap.put("upi_id", upiId);
        metaMap.put("qr_url", qrUrl);
        metaMap.put("upi_uri", upiUri);
        metaMap.put("line_items", lineItems);

        String metaStr = "{}";
        try {
            metaStr = objectMapper.writeValueAsString(metaMap);
        } catch (Exception e) {}

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId != null ? senderId : "usr_admin_01")
                .senderRole(UserRole.ADMIN)
                .senderName(senderName != null ? senderName : "HighOnTek Billing Desk")
                .type(MessageType.PAYMENT_REQUEST)
                .content(String.format("UPI payment request generated for ₹%s (Hardware: ₹%s | Shipping: ₹%s | Insurance: ₹%s). Scan QR or transfer to %s.",
                        String.format("%,d", grandTotal), String.format("%,d", hardwareAmount), String.format("%,d", shippingFee), String.format("%,d", insuranceFee), upiId))
                .metadata(metaStr)
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/cancel-request
     * Buyer or Admin requests cancellation of an active deal.
     */
    @PostMapping("/{id}/cancel-request")
    @Transactional
    public ResponseEntity<Map<String, Object>> requestCancellation(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        if (session.getStatus() == SessionStatus.CANCELLED || session.getStatus() == SessionStatus.DROPPED || session.getStatus() == SessionStatus.RETURNED) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot request cancellation on an archived/closed deal.");
        }

        String reason = (String) body.getOrDefault("reason", "Order cancellation requested by user.");
        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : (String) body.getOrDefault("sender", "BUYER");
        String senderId = (String) body.get("senderId");
        if (senderId == null || senderId.isBlank()) {
            senderId = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getId() : "usr_admin_01";
        }
        String senderName = (String) body.get("senderName");
        if (senderName == null || senderName.isBlank()) {
            senderName = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getName() : "HighOnTek Billing Desk";
        }

        session.setStatus(SessionStatus.CANCELLATION_REQUESTED);
        session.setCancellationReason(reason);
        session.setCancellationRequestedBy(senderRoleStr);
        session.setUpdatedAt(LocalDateTime.now());

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(UserRole.valueOf(senderRoleStr))
                .senderName(senderName)
                .type(MessageType.CANCEL_REQUEST)
                .content(String.format("ORDER CANCELLATION REQUESTED by %s (%s). Reason: %s", senderName, senderRoleStr, reason))
                .metadata(String.format("{\"reason\":\"%s\",\"requested_by\":\"%s\"}", reason, senderRoleStr))
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/cancel-approve
     * Admin approves cancellation, unlocks all reserved hardware back to showroom.
     */
    @PostMapping("/{id}/cancel-approve")
    @Transactional
    public ResponseEntity<Map<String, Object>> approveCancellation(
            @PathVariable String id,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        session.setStatus(SessionStatus.CANCELLED);
        session.setUpdatedAt(LocalDateTime.now());

        // Release hardware reservations for all items in the session
        List<Map<String, Object>> activeItems = getAllActiveItemsForSession(session);
        for (Map<String, Object> it : activeItems) {
            String itemId = (String) it.get("id");
            InventoryItem invItem = itemRepository.findById(itemId).orElse(null);
            if (invItem != null) {
                List<ChatSession> competing = sessionRepository.findActiveSessionsForItem(itemId);
                long activeOtherCount = competing.stream()
                        .filter(cs -> !cs.getId().equals(id) && cs.getStatus() != SessionStatus.DROPPED && cs.getStatus() != SessionStatus.CANCELLED && cs.getStatus() != SessionStatus.CLOSED)
                        .count();
                if (activeOtherCount == 0) {
                    invItem.setStatus(ItemStatus.AVAILABLE);
                    itemRepository.save(invItem);
                    messagingTemplate.convertAndSend("/topic/marketplace.itemStatusChanged", Map.of(
                            "itemId", invItem.getId(),
                            "status", "AVAILABLE"
                    ));
                }
            }
        }

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId("usr_admin_01")
                .senderRole(UserRole.ADMIN)
                .senderName("HighOnTek Escrow Desk")
                .type(MessageType.CANCEL_APPROVED)
                .content("CANCELLATION APPROVED: Deal cancelled and all reserved inventory released back to showroom.")
                .metadata("{\"status\":\"CANCELLED\"}")
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);

        // Multi-channel notification on cancellation approval
        try {
            notificationService.sendCancellationOrReturnAlert(session, session.getBuyer(), session.getCancellationReason() != null ? session.getCancellationReason() : "Order cancellation approved", "CANCELLATION");
        } catch (Exception e) {
            log.warn("Failed to dispatch cancellation alert: {}", e.getMessage());
        }

        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/return-request
     * Buyer raises a return & refund request under 7-day bench warranty.
     */
    @PostMapping("/{id}/return-request")
    @Transactional
    public ResponseEntity<Map<String, Object>> requestReturn(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        if (session.getStatus() != SessionStatus.SOLD && session.getStatus() != SessionStatus.PAYMENT_PENDING) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Return request can only be filed for completed or settled hardware orders.");
        }

        String reason = (String) body.getOrDefault("reason", "Hardware return request under 7-day bench warranty.");
        String defectNotes = (String) body.getOrDefault("defectNotes", "");
        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : (String) body.getOrDefault("sender", "BUYER");
        String senderId = (String) body.get("senderId");
        if (senderId == null || senderId.isBlank()) {
            senderId = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getId() : "usr_admin_01";
        }
        String senderName = (String) body.get("senderName");
        if (senderName == null || senderName.isBlank()) {
            senderName = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getName() : "HighOnTek Billing Desk";
        }

        session.setStatus(SessionStatus.RETURN_REQUESTED);
        session.setReturnReason(reason + (defectNotes.isBlank() ? "" : " | Notes: " + defectNotes));
        session.setReturnRequestedBy(senderRoleStr);
        session.setUpdatedAt(LocalDateTime.now());

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(UserRole.valueOf(senderRoleStr))
                .senderName(senderName)
                .type(MessageType.RETURN_REQUEST)
                .content(String.format("RETURN & REFUND REQUEST RAISED: %s. Reason: %s%s",
                        session.getItem().getTitle(), reason, defectNotes.isBlank() ? "" : " (Diagnostics: " + defectNotes + ")"))
                .metadata(String.format("{\"reason\":\"%s\",\"defect_notes\":\"%s\"}", reason, defectNotes))
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/return-approve
     * Admin approves return, issues BlueDart reverse pickup AWB, moves stock to STAGED for re-inspection.
     */
    @PostMapping("/{id}/return-approve")
    @Transactional
    public ResponseEntity<Map<String, Object>> approveReturn(
            @PathVariable String id,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        String returnAwb = "BLUEDART-RTN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        session.setStatus(SessionStatus.RETURNED);
        session.setReturnTrackingNumber(returnAwb);
        session.setUpdatedAt(LocalDateTime.now());

        // Revert items to STAGED for re-inspection
        List<Map<String, Object>> activeItems = getAllActiveItemsForSession(session);
        for (Map<String, Object> it : activeItems) {
            String itemId = (String) it.get("id");
            InventoryItem invItem = itemRepository.findById(itemId).orElse(null);
            if (invItem != null) {
                invItem.setStatus(ItemStatus.STAGED);
                invItem.setBuyer(null);
                itemRepository.save(invItem);
                messagingTemplate.convertAndSend("/topic/marketplace.itemStatusChanged", Map.of(
                        "itemId", invItem.getId(),
                        "status", "STAGED"
                ));
            }
        }

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId("usr_admin_01")
                .senderRole(UserRole.ADMIN)
                .senderName("HighOnTek Returns Desk")
                .type(MessageType.RETURN_APPROVED)
                .content(String.format("RETURN APPROVED! BlueDart reverse pickup scheduled with AWB #%s. Refund will be processed to original UPI account upon workbench diagnostics.", returnAwb))
                .metadata(String.format("{\"return_awb\":\"%s\"}", returnAwb))
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/submit-payment
     * Prospective buyer uploads bank UTR reference and delivery address.
     */
    @PostMapping("/{id}/submit-payment")
    @Transactional
    public ResponseEntity<Map<String, Object>> submitPayment(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        String senderRoleStr = body.get("senderRole") != null ? (String) body.get("senderRole") : (String) body.getOrDefault("sender", "BUYER");
        String senderId = (String) body.get("senderId");
        if (senderId == null || senderId.isBlank()) {
            senderId = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getId() : "usr_admin_01";
        }
        String senderName = (String) body.get("senderName");
        if (senderName == null || senderName.isBlank()) {
            senderName = "BUYER".equalsIgnoreCase(senderRoleStr) ? session.getBuyer().getName() : "HighOnTek Billing Desk";
        }
        String utr = body.get("utr") != null ? String.valueOf(body.get("utr")).trim() : null;
        String screenshotUrl = body.get("screenshotUrl") != null ? String.valueOf(body.get("screenshotUrl")).trim() : null;
        String shippingAddress = (String) body.get("shippingAddress");

        boolean hasUtr = utr != null && !utr.isBlank();
        boolean hasScreenshot = screenshotUrl != null && !screenshotUrl.isBlank();
        if (!hasUtr && !hasScreenshot) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please provide a Transaction/UTR ID or upload a Payment Screenshot.");
        }

        if (hasUtr) session.setPaymentUtr(utr);
        if (hasScreenshot) session.setPaymentScreenshot(screenshotUrl);
        if (shippingAddress != null && !shippingAddress.isBlank()) session.setShippingAddress(shippingAddress);
        if (session.getStatus() == SessionStatus.AGREED || session.getStatus() == SessionStatus.OPEN || session.getStatus() == SessionStatus.OFFER_MADE) {
            session.setStatus(SessionStatus.PAYMENT_PENDING);
        }
        session.setUpdatedAt(LocalDateTime.now());

        String meta = String.format("{\"utr\":\"%s\",\"screenshot\":\"%s\",\"shipping_address\":\"%s\"}",
                hasUtr ? utr : "", hasScreenshot ? screenshotUrl : "", shippingAddress != null ? shippingAddress : "");

        String proofDesc = hasUtr && hasScreenshot
                ? String.format("Payment proof submitted! UTR: %s + Payment Screenshot uploaded. Awaiting admin confirmation.", utr)
                : hasUtr
                    ? String.format("Payment proof submitted! Transaction/UTR ID: %s. Awaiting admin confirmation.", utr)
                    : "Payment proof screenshot uploaded! Awaiting admin confirmation to place the order.";

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(session)
                .senderId(senderId)
                .senderRole(UserRole.valueOf(senderRoleStr))
                .senderName(senderName)
                .type(MessageType.PAYMENT_PROOF)
                .content(proofDesc)
                .metadata(meta)
                .createdAt(LocalDateTime.now())
                .build();

        session.addMessage(msg);
        sessionRepository.save(session);


        Map<String, Object> msgMap = formatMessage(msg);
        Map<String, Object> sessionMap = formatSessionDetail(session);

        messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
        messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

        return ResponseEntity.ok(Map.of("message", msgMap, "session", sessionMap));
    }

    /**
     * POST /api/sessions/{id}/verify-payment
     * Confirms payment credit, locks 1-of-1 SKU as SOLD, locks out competing buyer rooms.
     */
    @PostMapping("/{id}/verify-payment")
    @Transactional
    public ResponseEntity<Map<String, Object>> verifyPayment(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        ChatSession winningSession = sessionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));

        InventoryItem item = winningSession.getItem();

        // 1. Concurrency Check
        if (item.getStatus() == ItemStatus.SOLD) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Transaction Conflict: SKU already marked as SOLD.");
        }

        try {
            int finalPrice = winningSession.getAgreedPrice() != null ? winningSession.getAgreedPrice() : winningSession.getAskingPrice();
            String fulfillmentType = winningSession.getFulfillmentType() != null ? winningSession.getFulfillmentType() : "SELF_PICKUP";
            String requestedTracking = body != null && body.get("trackingNumber") != null ? String.valueOf(body.get("trackingNumber")).trim() : null;
            if (requestedTracking != null && requestedTracking.isBlank()) requestedTracking = null;

            String trackingNumber = null;
            String pickupStatus;
            String verifyMessage;
            if ("SELF_PICKUP".equalsIgnoreCase(fulfillmentType)) {
                pickupStatus = "READY_FOR_PICKUP";
                verifyMessage = "PAYMENT CONFIRMED! Order placed for Self-Pickup / Bench Collection (no tracking ID required).";
            } else if ("BUYER_COURIER".equalsIgnoreCase(fulfillmentType)) {
                trackingNumber = requestedTracking;
                pickupStatus = "READY_FOR_PICKUP";
                verifyMessage = "PAYMENT CONFIRMED! Order placed. Hardware packed & Ready for Pickup by your courier/Porter.";
            } else {
                // HIGHONTEK_DELIVERY: Admin updates tracking later once transport is booked, or uses provided tracking
                trackingNumber = requestedTracking;
                pickupStatus = trackingNumber != null ? "DISPATCHED" : "AWAITING_DISPATCH";
                verifyMessage = trackingNumber != null
                        ? "PAYMENT CONFIRMED! Order placed & dispatched via AWB #" + trackingNumber
                        : "PAYMENT CONFIRMED! Order placed for Company Delivery. Admin will update Tracking ID once transport is arranged.";
            }

            // 2. Mark item as SOLD
            item.setStatus(ItemStatus.SOLD);
            item.setSoldPrice(finalPrice);
            item.setBuyer(winningSession.getBuyer());
            itemRepository.save(item);

            // Also mark any bundle items as SOLD
            List<Map<String, Object>> bundleItems = parseBundleItems(winningSession.getBundleItems());
            for (Map<String, Object> bi : bundleItems) {
                String biId = (String) bi.get("id");
                itemRepository.findById(biId).ifPresent(biItem -> {
                    biItem.setStatus(ItemStatus.SOLD);
                    biItem.setBuyer(winningSession.getBuyer());
                    if (bi.get("price") != null) {
                        biItem.setSoldPrice(((Number) bi.get("price")).intValue());
                    }
                    itemRepository.save(biItem);
                });
            }

            // 3. Mark winning session as SOLD
            winningSession.setStatus(SessionStatus.SOLD);
            winningSession.setTrackingNumber(trackingNumber);
            winningSession.setPickupStatus(pickupStatus);
            winningSession.setUpdatedAt(LocalDateTime.now());

            Message winningMsg = Message.builder()
                    .id("msg_" + UUID.randomUUID())
                    .session(winningSession)
                    .senderId((String) body.getOrDefault("adminId", "sys_admin"))
                    .senderRole(UserRole.ADMIN)
                    .senderName("HighOnTek HQ (Vikram)")
                    .type(MessageType.PAYMENT_VERIFIED)
                    .content(verifyMessage)
                    .createdAt(LocalDateTime.now())
                    .build();

            winningSession.addMessage(winningMsg);
            sessionRepository.save(winningSession);

            // Dispatch tracking notification only when an actual AWB tracking number was assigned
            if (trackingNumber != null) {
                try {
                    notificationService.sendTrackingNotification(winningSession, winningSession.getBuyer(), trackingNumber);
                } catch (Exception e) {
                    log.warn("Failed to dispatch tracking notification: {}", e.getMessage());
                }
            }

            // Notify users who wishlisted this 1-of-1 hardware unit
            try {
                List<User> wishlisted = wishlistRepository.findUsersByItemId(item.getId());
                notificationService.sendWishlistStockAlert(item, wishlisted, "SOLD");
            } catch (Exception e) {
                log.warn("Failed to dispatch wishlist alert: {}", e.getMessage());
            }

            Map<String, Object> msgMap = formatMessage(winningMsg);
            Map<String, Object> sessionMap = formatSessionDetail(winningSession);

            messagingTemplate.convertAndSend("/topic/session." + id, msgMap);
            messagingTemplate.convertAndSend("/topic/session." + id + ".updated", sessionMap);
            messagingTemplate.convertAndSend("/topic/marketplace.itemSold", Map.of(
                    "itemId", item.getId(),
                    "sku", item.getSku(),
                    "status", "SOLD"
            ));

            // 4. Lock out competing sessions for the same item
            List<ChatSession> competing = sessionRepository.findActiveSessionsForItem(item.getId());
            for (ChatSession comp : competing) {
                if (comp.getId().equals(winningSession.getId())) continue;

                comp.setStatus(SessionStatus.SOLD_TO_OTHER);
                comp.setUpdatedAt(LocalDateTime.now());

                Message lockMsg = Message.builder()
                        .id("msg_" + UUID.randomUUID())
                        .session(comp)
                        .senderId("sys_concurrency")
                        .senderRole(UserRole.ADMIN)
                        .senderName("HighOnTek Concurrency Engine")
                        .type(MessageType.SYSTEM_LOCK)
                        .content("This unique SKU has been sold to another verified buyer who completed payment settlement first. This negotiation channel is now locked.")
                        .createdAt(LocalDateTime.now())
                        .build();

                comp.addMessage(lockMsg);
                sessionRepository.save(comp);

                try {
                    notificationService.sendCancellationOrReturnAlert(comp, comp.getBuyer(), "Item sold to another buyer who settled payment first.", "SOLD_TO_OTHER");
                } catch (Exception e) {
                    log.warn("Failed to notify competing buyer: {}", e.getMessage());
                }

                messagingTemplate.convertAndSend("/topic/session." + comp.getId(), formatMessage(lockMsg));
                messagingTemplate.convertAndSend("/topic/session." + comp.getId() + ".updated", formatSessionDetail(comp));
            }

            messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", id));

            return ResponseEntity.ok(Map.of(
                    "session", sessionMap,
                    "message", msgMap,
                    "item", Map.of(
                            "id", item.getId(),
                            "sku", item.getSku(),
                            "status", "SOLD",
                            "sold_price", finalPrice
                    )
            ));

        } catch (OptimisticLockException ole) {
            log.error("OptimisticLockException during payment verification for SKU: {}", item.getSku());
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Concurrent transaction detected. SKU already settled.");
        }
    }

    // =========================================================================
    // HELPER METHODS & SERIALIZATION
    // =========================================================================

    private void updateBuyerItemPrice(String buyerId, String itemId, int price, String sessionId) {
        if (buyerId == null || itemId == null || price <= 0) return;
        try {
            BuyerPriceSync sync = buyerPriceSyncRepository.findByBuyerIdAndItemId(buyerId, itemId)
                    .orElse(BuyerPriceSync.builder()
                            .buyerId(buyerId)
                            .itemId(itemId)
                            .build());
            sync.setNegotiatedPrice(price);
            sync.setLastSessionId(sessionId);
            buyerPriceSyncRepository.saveAndFlush(sync);

            messagingTemplate.convertAndSend("/topic/buyer." + buyerId + ".price_sync", Map.of(
                    "buyerId", buyerId,
                    "itemId", itemId,
                    "price", price,
                    "sessionId", sessionId != null ? sessionId : ""
            ));
        } catch (Exception e) {
            log.warn("Failed to update buyer item price sync: {}", e.getMessage());
        }
    }

    private List<Map<String, Object>> parseBundleItems(String bundleItemsJson) {
        if (bundleItemsJson == null || bundleItemsJson.isBlank()) return new ArrayList<>();
        try {
            return objectMapper.readValue(bundleItemsJson, new TypeReference<List<Map<String, Object>>>() {});
        } catch (Exception e) {
            log.error("Failed to parse bundle_items JSON: {}", e.getMessage());
            return new ArrayList<>();
        }
    }

    private String serializeBundleItems(List<Map<String, Object>> items) {
        try {
            return objectMapper.writeValueAsString(items);
        } catch (Exception e) {
            log.error("Failed to serialize bundle_items: {}", e.getMessage());
            return "[]";
        }
    }

    private List<Map<String, Object>> getAllActiveItemsForSession(ChatSession cs) {
        List<Map<String, Object>> allItems = new ArrayList<>();
        InventoryItem leadItem = cs.getItem();
        String buyerId = cs.getBuyer() != null ? cs.getBuyer().getId() : null;

        // 1. Lead item
        Map<String, Object> leadMap = new LinkedHashMap<>();
        leadMap.put("id", leadItem.getId());
        leadMap.put("sku", leadItem.getSku());
        leadMap.put("title", leadItem.getTitle());
        leadMap.put("brand", leadItem.getBrand());
        leadMap.put("category", leadItem.getCategory());
        leadMap.put("thumbnail", leadItem.getThumbnail());
        leadMap.put("condition_grade", leadItem.getConditionGrade().name());
        leadMap.put("condition_label", leadItem.getConditionLabel());
        leadMap.put("serial_number", leadItem.getSerialNumber());
        leadMap.put("asking_price", leadItem.getAskingPrice());
        leadMap.put("status", leadItem.getStatus().name());
        leadMap.put("is_lead", true);

        if (buyerId != null) {
            buyerPriceSyncRepository.findByBuyerIdAndItemId(buyerId, leadItem.getId())
                    .ifPresent(bps -> leadMap.put("synced_negotiated_price", bps.getNegotiatedPrice()));
        }
        allItems.add(leadMap);

        // 2. Additional bundle items
        List<Map<String, Object>> bundleItems = parseBundleItems(cs.getBundleItems());
        for (Map<String, Object> bi : bundleItems) {
            String itemId = (String) bi.get("id");
            if (itemId == null || itemId.equals(leadItem.getId())) continue;

            Map<String, Object> itemMap = new LinkedHashMap<>(bi);
            itemMap.put("is_lead", false);
            if (buyerId != null) {
                buyerPriceSyncRepository.findByBuyerIdAndItemId(buyerId, itemId)
                        .ifPresent(bps -> itemMap.put("synced_negotiated_price", bps.getNegotiatedPrice()));
            }
            allItems.add(itemMap);
        }

        // Compute live negotiated pricing & discount percentage for every component
        for (Map<String, Object> it : allItems) {
            int asking = it.get("asking_price") != null ? ((Number) it.get("asking_price")).intValue() : 0;
            int negotiated = asking;
            if (it.get("item_negotiated_price") != null) {
                negotiated = ((Number) it.get("item_negotiated_price")).intValue();
            } else if (it.get("synced_negotiated_price") != null) {
                negotiated = ((Number) it.get("synced_negotiated_price")).intValue();
            } else if (allItems.size() == 1 && cs.getLastOfferAmount() != null) {
                negotiated = cs.getLastOfferAmount();
            }
            int discountAmt = Math.max(0, asking - negotiated);
            double discountPct = asking > 0 ? ((double) discountAmt / asking) * 100.0 : 0.0;

            it.put("negotiated_price", negotiated);
            it.put("discount_amount", discountAmt);
            it.put("discount_percent", Math.round(discountPct * 10.0) / 10.0);
        }

        return allItems;
    }

    private void applyDefaultBookingSettings(ChatSession cs, int baseAsking) {
        String defDelivery = platformConfigService.getDefaultDeliveryMethod();
        String defPayment = platformConfigService.getDefaultPaymentMethod();
        int ship = "HIGHONTEK_DELIVERY".equalsIgnoreCase(defDelivery) ? platformConfigService.getDefaultShippingFee() : 0;
        cs.setFulfillmentType(defDelivery);
        cs.setDeliveryRequested("HIGHONTEK_DELIVERY".equalsIgnoreCase(defDelivery));
        cs.setCarrier("SELF_PICKUP".equalsIgnoreCase(defDelivery) ? "Self-Pickup / Bench Collection"
                : "BUYER_COURIER".equalsIgnoreCase(defDelivery) ? "Buyer-Arranged Courier / Porter"
                : "BlueDart Apex Express");
        cs.setPaymentMethod(defPayment);
        cs.setPickupStatus("NOT_APPLICABLE");
        cs.setShippingFee(ship);
        cs.setInsuranceFee(0);
        cs.setHandlingFee(0);
        cs.setTotalAmount(baseAsking + ship);
    }

    private void putCommonSessionFields(Map<String, Object> map, ChatSession cs) {
        String fType = cs.getFulfillmentType() != null ? cs.getFulfillmentType() : "SELF_PICKUP";
        map.put("id", cs.getId());
        map.put("item_id", cs.getItem().getId());
        map.put("buyer_id", cs.getBuyer().getId());
        map.put("status", cs.getStatus().name());
        map.put("asking_price", cs.getAskingPrice());
        map.put("agreed_price", cs.getAgreedPrice());
        map.put("last_offer_amount", cs.getLastOfferAmount());
        map.put("last_offer_by", cs.getLastOfferBy());
        map.put("offer_status", cs.getOfferStatus());
        map.put("shipping_fee", cs.getShippingFee() != null ? cs.getShippingFee() : 0);
        map.put("insurance_fee", cs.getInsuranceFee() != null ? cs.getInsuranceFee() : 0);
        map.put("handling_fee", cs.getHandlingFee() != null ? cs.getHandlingFee() : 0);
        map.put("total_amount", cs.getTotalAmount() != null ? cs.getTotalAmount() : (cs.getAgreedPrice() != null ? cs.getAgreedPrice() : cs.getAskingPrice()));
        map.put("fulfillment_type", fType);
        map.put("pickup_status", cs.getPickupStatus() != null ? cs.getPickupStatus() : "NOT_APPLICABLE");
        map.put("delivery_requested", cs.getDeliveryRequested() != null ? cs.getDeliveryRequested() : false);
        map.put("delivery_notes", cs.getDeliveryNotes());
        map.put("payment_method", cs.getPaymentMethod() != null ? cs.getPaymentMethod() : "UPI_QR");
        map.put("payment_utr", cs.getPaymentUtr());
        map.put("payment_screenshot", cs.getPaymentScreenshot());
        map.put("shipping_address", cs.getShippingAddress());
        map.put("tracking_number", "SELF_PICKUP".equalsIgnoreCase(fType) ? null : cs.getTrackingNumber());
        map.put("carrier", cs.getCarrier());
        map.put("cancellation_reason", cs.getCancellationReason());
        map.put("cancellation_requested_by", cs.getCancellationRequestedBy());
        map.put("return_reason", cs.getReturnReason());
        map.put("return_requested_by", cs.getReturnRequestedBy());
        map.put("return_tracking_number", cs.getReturnTrackingNumber());
        map.put("unread_admin", cs.getUnreadAdmin());
        map.put("unread_buyer", cs.getUnreadBuyer());
        map.put("created_at", cs.getCreatedAt());
        map.put("updated_at", cs.getUpdatedAt());
    }

    // Helper: Formats session detail matching frontend schema
    private Map<String, Object> formatSessionDetail(ChatSession cs) {
        Map<String, Object> map = new LinkedHashMap<>();
        putCommonSessionFields(map, cs);

        // Item metadata
        InventoryItem item = cs.getItem();
        map.put("item_title", item.getTitle());
        map.put("item_sku", item.getSku());
        map.put("item_brand", item.getBrand());
        map.put("item_category", item.getCategory());
        map.put("item_thumbnail", item.getThumbnail());
        map.put("item_status", item.getStatus().name());
        map.put("item_buyer_id", item.getBuyer() != null ? item.getBuyer().getId() : null);
        map.put("serial_number", item.getSerialNumber());
        map.put("condition_grade", item.getConditionGrade().name());
        map.put("condition_label", item.getConditionLabel());
        map.put("stress_test_badge", item.getStressTestBadge());
        map.put("min_price", item.getMinPrice());

        try {
            map.put("item_specs", item.getSpecs() != null ? objectMapper.readValue(item.getSpecs(), new TypeReference<Map<String, Object>>() {}) : Map.of());
            map.put("item_inspection_report", item.getInspectionReport() != null ? objectMapper.readValue(item.getInspectionReport(), new TypeReference<Map<String, Object>>() {}) : Map.of());
        } catch (Exception e) {
            map.put("item_specs", Map.of());
            map.put("item_inspection_report", Map.of());
        }

        // Active bundle items & count
        List<Map<String, Object>> activeItems = getAllActiveItemsForSession(cs);
        map.put("items", activeItems);
        map.put("is_bundle", activeItems.size() > 1);
        map.put("bundle_count", activeItems.size());
        map.put("origin_type", activeItems.size() > 1 ? "WISHLIST_BUNDLE" : (cs.getId() != null && cs.getId().startsWith("cs_bundle_") ? "BUNDLE_FOLDER" : "SINGLE_SKU"));

        // Buyer metadata
        User buyer = cs.getBuyer();
        map.put("buyer_name", buyer.getName());
        map.put("buyer_email", buyer.getEmail());
        map.put("buyer_avatar", buyer.getAvatar());
        map.put("buyer_city", buyer.getCity());

        // Messages
        List<Map<String, Object>> msgs = cs.getMessages().stream()
                .map(this::formatMessage)
                .collect(Collectors.toList());
        map.put("messages", msgs);

        return map;
    }

    private Map<String, Object> formatSessionSummary(ChatSession cs) {
        Map<String, Object> map = new LinkedHashMap<>();
        putCommonSessionFields(map, cs);
        map.put("item_title", cs.getItem().getTitle());
        map.put("item_sku", cs.getItem().getSku());
        map.put("item_thumbnail", cs.getItem().getThumbnail());
        map.put("item_status", cs.getItem().getStatus().name());
        map.put("item_buyer_id", cs.getItem().getBuyer() != null ? cs.getItem().getBuyer().getId() : null);
        map.put("buyer_name", cs.getBuyer().getName());
        map.put("buyer_avatar", cs.getBuyer().getAvatar());

        List<Map<String, Object>> activeItems = getAllActiveItemsForSession(cs);
        map.put("items_count", activeItems.size());
        map.put("is_bundle", activeItems.size() > 1);
        map.put("origin_type", activeItems.size() > 1 ? "WISHLIST_BUNDLE" : (cs.getId() != null && cs.getId().startsWith("cs_bundle_") ? "BUNDLE_FOLDER" : "SINGLE_SKU"));
        map.put("items", activeItems);

        return map;
    }

    private Map<String, Object> formatMessage(Message m) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", m.getId());
        map.put("session_id", m.getSession().getId());
        map.put("sender_id", m.getSenderId());
        map.put("sender_role", m.getSenderRole().name());
        map.put("sender_name", m.getSenderName());
        map.put("type", m.getType().name());
        map.put("content", m.getContent());
        map.put("image_url", m.getImageUrl());
        map.put("created_at", m.getCreatedAt());

        if (m.getMetadata() != null && !m.getMetadata().isBlank()) {
            try {
                map.put("metadata", objectMapper.readValue(m.getMetadata(), new TypeReference<Map<String, Object>>() {}));
            } catch (Exception e) {
                map.put("metadata", m.getMetadata());
            }
        } else {
            map.put("metadata", null);
        }

        return map;
    }
}
