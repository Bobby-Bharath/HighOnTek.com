package com.highontek.model.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.highontek.model.enums.AuthProvider;
import com.highontek.model.enums.UserRole;
import com.highontek.model.enums.UserStatus;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false, unique = true, length = 160)
    private String email;

    @Column(unique = true, length = 30)
    private String phone;

    /**
     * BCrypt hashed password.
     * Marked with @JsonIgnore so sensitive credential hashes can NEVER leak in JSON responses.
     */
    @JsonIgnore
    @Column(length = 255)
    private String password;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private UserRole role;

    @Enumerated(EnumType.STRING)
    @Column(name = "auth_provider", nullable = false, length = 30)
    @Builder.Default
    private AuthProvider authProvider = AuthProvider.LOCAL;

    @Column(length = 500)
    private String avatar;

    @Column(length = 255)
    private String tagline;

    @Column(name = "upi_id", length = 100)
    private String upiId;

    @Column(length = 80)
    private String city;

    @Column(name = "email_verified")
    @Builder.Default
    private Boolean emailVerified = false;

    @Column(name = "phone_verified")
    @Builder.Default
    private Boolean phoneVerified = false;

    @Column(name = "is_verified")
    @Builder.Default
    private Boolean isVerified = false;

    @Enumerated(EnumType.STRING)
    @Column(name = "user_status", length = 32)
    @Builder.Default
    private UserStatus userStatus = UserStatus.ACTIVE;

    @Column(name = "is_super_admin")
    @Builder.Default
    private Boolean isSuperAdmin = false;

    @Column(length = 500)
    private String permissions;

    @Column(name = "deletion_reason", length = 500)
    private String deletionReason;

    @Column(name = "deletion_requested_at")
    private LocalDateTime deletionRequestedAt;

    /**
     * Single-use cryptographically secure token for password reset.
     * Never serialized in API output.
     */
    @JsonIgnore
    @Column(name = "reset_password_token", length = 128)
    private String resetPasswordToken;

    @JsonIgnore
    @Column(name = "reset_password_expiry")
    private LocalDateTime resetPasswordExpiry;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
