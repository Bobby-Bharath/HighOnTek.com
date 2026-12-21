package com.highontek.model.entity;

import com.highontek.model.enums.SessionStatus;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * ChatSession Entity: The transactional and conversational hub of HighOnTek.
 * Links a specific prospective buyer and a unique physical inventory SKU.
 */
@Entity
@Table(name = "chat_sessions", indexes = {
    @Index(name = "idx_session_item", columnList = "item_id"),
    @Index(name = "idx_session_buyer", columnList = "buyer_id"),
    @Index(name = "idx_session_status", columnList = "status")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChatSession {

    @Id
    @Column(length = 64)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "item_id", nullable = false)
    private InventoryItem item;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "buyer_id", nullable = false)
    private User buyer;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private SessionStatus status = SessionStatus.OPEN;

    @Column(name = "asking_price", nullable = false)
    private Integer askingPrice;

    @Column(name = "agreed_price")
    private Integer agreedPrice;

    @Column(name = "last_offer_amount")
    private Integer lastOfferAmount;

    @Column(name = "last_offer_by", length = 30)
    private String lastOfferBy;

    @Column(name = "offer_status", length = 30)
    private String offerStatus;

    @Column(name = "payment_method", length = 30)
    @Builder.Default
    private String paymentMethod = "UPI";

    @Column(name = "payment_utr", length = 60)
    private String paymentUtr;

    @Column(name = "payment_screenshot", length = 500)
    private String paymentScreenshot;

    @Column(name = "shipping_address", columnDefinition = "TEXT")
    private String shippingAddress;

    @Column(name = "tracking_number", length = 100)
    private String trackingNumber;

    @Column(length = 60)
    @Builder.Default
    private String carrier = "BlueDart Apex Express";

    @Column(name = "shipping_fee")
    @Builder.Default
    private Integer shippingFee = 0;

    @Column(name = "insurance_fee")
    @Builder.Default
    private Integer insuranceFee = 0;

    @Column(name = "handling_fee")
    @Builder.Default
    private Integer handlingFee = 0;

    @Column(name = "total_amount")
    private Integer totalAmount;

    @Column(name = "cancellation_reason", columnDefinition = "TEXT")
    private String cancellationReason;

    @Column(name = "cancellation_requested_by", length = 30)
    private String cancellationRequestedBy;

    @Column(name = "return_reason", columnDefinition = "TEXT")
    private String returnReason;

    @Column(name = "return_requested_by", length = 30)
    private String returnRequestedBy;

    @Column(name = "return_tracking_number", length = 100)
    private String returnTrackingNumber;

    @Column(name = "fulfillment_type", length = 30)
    @Builder.Default
    private String fulfillmentType = "SELF_PICKUP";

    @Column(name = "pickup_status", length = 40)
    @Builder.Default
    private String pickupStatus = "NOT_APPLICABLE";

    @Column(name = "delivery_requested")
    @Builder.Default
    private Boolean deliveryRequested = false;

    @Column(name = "delivery_notes", columnDefinition = "TEXT")
    private String deliveryNotes;

    @Column(name = "bundle_items", columnDefinition = "TEXT")
    private String bundleItems;

    @Column(name = "unread_admin")
    @Builder.Default
    private Integer unreadAdmin = 0;

    @Column(name = "unread_buyer")
    @Builder.Default
    private Integer unreadBuyer = 0;

    @OneToMany(mappedBy = "session", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("createdAt ASC")
    @Builder.Default
    private List<Message> messages = new ArrayList<>();

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public void addMessage(Message message) {
        messages.add(message);
        message.setSession(this);
    }
}
