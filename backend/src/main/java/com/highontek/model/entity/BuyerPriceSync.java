package com.highontek.model.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

/**
 * Tracks the synchronized negotiated price between a specific buyer and an inventory SKU
 * across all active solo and bundle negotiation rooms.
 */
@Entity
@Table(name = "buyer_price_sync", indexes = {
    @Index(name = "idx_bps_buyer_item", columnList = "buyer_id, item_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BuyerPriceSync {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "buyer_id", nullable = false, length = 64)
    private String buyerId;

    @Column(name = "item_id", nullable = false, length = 64)
    private String itemId;

    @Column(name = "negotiated_price", nullable = false)
    private Integer negotiatedPrice;

    @Column(name = "last_session_id", length = 64)
    private String lastSessionId;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
