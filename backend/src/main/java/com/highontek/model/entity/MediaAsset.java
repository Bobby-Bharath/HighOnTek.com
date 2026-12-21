package com.highontek.model.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "media_assets", indexes = {
    @Index(name = "idx_media_status", columnList = "status"),
    @Index(name = "idx_media_item", columnList = "item_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MediaAsset {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "item_id", length = 64)
    private String itemId;

    @Column(name = "original_name", length = 255)
    private String originalName;

    @Column(name = "url", nullable = false, length = 500)
    private String url;

    @Column(name = "thumb_url", length = 500)
    private String thumbUrl;

    @Column(name = "storage_key", nullable = false, length = 500)
    private String storageKey;

    @Column(name = "thumb_storage_key", length = 500)
    private String thumbStorageKey;

    @Column(name = "trash_key", length = 500)
    private String trashKey;

    @Column(name = "thumb_trash_key", length = 500)
    private String thumbTrashKey;

    @Column(name = "mime_type", length = 80)
    private String mimeType;

    @Column(name = "size_bytes")
    private Long sizeBytes;

    @Column(name = "width")
    private Integer width;

    @Column(name = "height")
    private Integer height;

    @Column(nullable = false, length = 30)
    @Builder.Default
    private String status = "ACTIVE"; // ACTIVE | RECYCLE_BIN

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;
}
