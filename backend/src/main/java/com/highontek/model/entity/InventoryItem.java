package com.highontek.model.entity;

import com.highontek.model.enums.ConditionGrade;
import com.highontek.model.enums.ItemStatus;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

/**
 * Unique physical SKU inventory entity for HighOnTek.
 * Tracks specific hardware units (GPUs, CPUs, Monitors, PSUs, Towers, Audiophile DACs).
 * 
 * Includes JPA Optimistic Locking (@Version) to prevent race conditions during concurrent
 * buyer UPI settlements.
 */
@Entity
@Table(name = "inventory_items", indexes = {
    @Index(name = "idx_item_sku", columnList = "sku", unique = true),
    @Index(name = "idx_item_category", columnList = "category"),
    @Index(name = "idx_item_status", columnList = "status")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InventoryItem {

    @Id
    @Column(length = 64)
    private String id;

    @Column(unique = true, nullable = false, length = 60)
    private String sku;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false, length = 60)
    private String category;

    @Column(nullable = false, length = 80)
    private String brand;

    @Enumerated(EnumType.STRING)
    @Column(name = "condition_grade", nullable = false, length = 30)
    private ConditionGrade conditionGrade;

    @Column(name = "condition_label", nullable = false, length = 50)
    private String conditionLabel;

    @Column(name = "asking_price", nullable = false)
    private Integer askingPrice;

    @Column(name = "min_price")
    private Integer minPrice;

    @Column(name = "original_msrp", nullable = false)
    private Integer originalMsrp;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private ItemStatus status = ItemStatus.AVAILABLE;

    @Column(nullable = false, length = 500)
    private String thumbnail;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String images; // JSON Array of URLs

    @Column(name = "macro_photos", columnDefinition = "TEXT")
    private String macroPhotos; // JSON Array of { zone, description, url }

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "wear_notes", columnDefinition = "TEXT")
    private String wearNotes;

    /**
     * Dynamic specifications JSON tailored to any hardware or peripheral category.
     */
    @Column(columnDefinition = "TEXT", nullable = false)
    private String specs;

    /**
     * Legacy optional report JSON retained for backward compatibility with older seed rows.
     */
    @Column(name = "inspection_report", columnDefinition = "TEXT")
    private String inspectionReport;

    /**
     * Direct benchmark screenshot/proof URLs uploaded by admin (no text metric form required).
     */
    @Column(name = "benchmark_images", columnDefinition = "TEXT")
    private String benchmarkImages; // JSON Array of image URLs

    @Column(name = "accessories_included", columnDefinition = "TEXT")
    private String accessoriesIncluded; // JSON Array of strings (legacy summary)

    @Column(name = "bill_type", length = 40)
    private String billType; // ORIGINAL_PHYSICAL | DIGITAL_PDF | NONE

    @Column(name = "warranty_info", length = 200)
    private String warrantyInfo;

    @Column(name = "packaging_type", length = 50)
    private String packagingType; // ORIGINAL_BOX_COMPLETE | ORIGINAL_BOX_ONLY | CUSTOM_ANTISTATIC_PACK

    @Column(name = "package_checklist", columnDefinition = "TEXT")
    private String packageChecklist; // JSON Array of { name, category, status, note }

    @Column(name = "serial_number", unique = true, nullable = false, length = 100)
    private String serialNumber;

    @Column(name = "sold_price")
    private Integer soldPrice;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "buyer_id")
    private User buyer;

    @com.fasterxml.jackson.annotation.JsonProperty("buyer_id")
    public String getBuyerId() {
        return buyer != null ? buyer.getId() : null;
    }

    @Column(name = "stress_test_badge", length = 120)
    private String stressTestBadge; // e.g., "Burn-in Certified: 60m FurMark @ 71°C"

    @Column(name = "batch_group", length = 100)
    private String batchGroup; // e.g., "Batch 2026-Q1 GPU Drop", "Office Clear-out RTX 4080s"

    /**
     * JPA OPTIMISTIC LOCKING VERSION FIELD
     * 
     * Concurrency Resolution:
     * When two buyers concurrently attempt to settle payment via UPI for the exact same unique
     * physical GPU or CPU, the first transaction incrementing this version succeeds. The second
     * concurrent thread detects a stale version and throws an OptimisticLockException, immediately
     * triggering the rollback and auto-lock notification for competing negotiation rooms.
     */
    @Version
    @Column(name = "version")
    private Long version;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
