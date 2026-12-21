package com.highontek.model.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "product_categories")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductCategory {

    @Id
    @Column(length = 60)
    private String slug; // e.g., GPU, MOUSE, KEYBOARD, CUSTOM_VR_HEADSET

    @Column(nullable = false, length = 100)
    private String label; // Human-readable name, e.g. "Gaming Mouse"

    @Column(name = "group_name", length = 60)
    private String groupName; // CORE_COMPONENT | DESKTOP_PERIPHERAL | AUDIO_STUDIO | CUSTOM

    @Column(name = "spec_blueprint", columnDefinition = "TEXT", nullable = false)
    private String specBlueprint; // JSON Array of spec field names

    @Column(name = "box_blueprint", columnDefinition = "TEXT")
    private String boxBlueprint; // JSON Array of { name, category }

    @Column(name = "is_system", nullable = false)
    @Builder.Default
    private Boolean isSystem = false;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;
}
