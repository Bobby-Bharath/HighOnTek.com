package com.highontek.dto.auth;

import com.highontek.model.entity.User;
import com.highontek.model.enums.AuthProvider;
import com.highontek.model.enums.UserRole;
import com.highontek.model.enums.UserStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * Safe public representation of a User.
 * Strictly omits passwords, reset tokens, and any internal authentication secrets.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserDTO {
    private String id;
    private String name;
    private String email;
    private String phone;
    private UserRole role;
    private AuthProvider authProvider;
    private String avatar;
    private String tagline;
    private String upiId;
    private String city;
    private Boolean emailVerified;
    private Boolean phoneVerified;
    private Boolean isVerified;
    private UserStatus userStatus;
    private Boolean isSuperAdmin;
    private String permissions;
    private LocalDateTime deletionRequestedAt;
    private LocalDateTime createdAt;

    public static UserDTO fromEntity(User user) {
        if (user == null) return null;
        return UserDTO.builder()
                .id(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .phone(user.getPhone())
                .role(user.getRole())
                .authProvider(user.getAuthProvider())
                .avatar(user.getAvatar())
                .tagline(user.getTagline())
                .upiId(user.getUpiId())
                .city(user.getCity())
                .emailVerified(user.getEmailVerified())
                .phoneVerified(user.getPhoneVerified())
                .isVerified(user.getIsVerified())
                .userStatus(user.getUserStatus())
                .isSuperAdmin(user.getIsSuperAdmin())
                .permissions(user.getPermissions())
                .deletionRequestedAt(user.getDeletionRequestedAt())
                .createdAt(user.getCreatedAt())
                .build();
    }
}
