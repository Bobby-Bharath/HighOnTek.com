package com.highontek.service;

import com.highontek.dto.auth.*;
import com.highontek.model.entity.User;
import com.highontek.model.entity.VerificationToken;
import com.highontek.model.enums.AuthProvider;
import com.highontek.model.enums.TokenType;
import com.highontek.model.enums.UserRole;
import com.highontek.model.enums.UserStatus;
import com.highontek.repository.UserRepository;
import com.highontek.security.JwtTokenProvider;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider tokenProvider;
    private final VerificationService verificationService;
    private final NotificationService notificationService;
    private final FirebaseTokenVerifierService firebaseTokenVerifierService;

    @Value("${highontek.security.jwt.cookie-name:hot_token}")
    private String cookieName;

    @Value("${highontek.security.password-reset.expiration-minutes:15}")
    private int resetExpiryMinutes;

    /**
     * Standard Registration with Email, Password, Name, and optional Phone.
     */
    @Transactional
    public AuthResponse register(RegisterRequest request, HttpServletResponse response) {
        String cleanEmail = request.getEmail().trim().toLowerCase();

        if (userRepository.existsByEmail(cleanEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email address is already registered.");
        }

        if (request.getPhone() != null && !request.getPhone().isBlank()) {
            if (userRepository.existsByPhone(request.getPhone().trim())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Phone number is already associated with another account.");
            }
        }

        String userId = "usr_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);

        User user = User.builder()
                .id(userId)
                .name(request.getName().trim())
                .email(cleanEmail)
                .phone(request.getPhone() != null && !request.getPhone().isBlank() ? request.getPhone().trim() : null)
                .password(passwordEncoder.encode(request.getPassword()))
                .role(request.getRole() != null ? request.getRole() : UserRole.BUYER)
                .authProvider(AuthProvider.LOCAL)
                .city(request.getCity() != null ? request.getCity().trim() : null)
                .avatar("https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80")
                .emailVerified(false)
                .phoneVerified(false)
                .build();

        User savedUser = userRepository.save(user);
        log.info("New user registered successfully: {} ({})", savedUser.getEmail(), savedUser.getRole());
        return issueSessionResponse(savedUser, response, "Registration successful. Session established.");
    }

    /**
     * Standard Login with Email/Phone and Password.
     */
    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request, HttpServletResponse response) {
        String identifier = request.getIdentifier().trim().toLowerCase();

        Optional<User> userOpt = userRepository.findByEmail(identifier);
        if (userOpt.isEmpty()) {
            userOpt = userRepository.findByPhone(identifier);
        }

        if (userOpt.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email/phone or password.");
        }

        User user = userOpt.get();

        if (user.getPassword() == null || !passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email/phone or password.");
        }

        log.info("User logged in successfully: {} ({})", user.getEmail(), user.getRole());
        return issueSessionResponse(user, response, "Login successful.");
    }

    /**
     * Firebase Authentication Sign-In / Sign-Up (handles BOTH Google Sign-In and Phone SMS OTP via Firebase ID Token).
     */
    @Transactional
    public AuthResponse loginWithFirebase(String idToken, String fallbackName, HttpServletResponse response) {
        FirebaseTokenVerifierService.VerifiedFirebaseUser fbUser = firebaseTokenVerifierService.verifyIdToken(idToken);
        boolean isPhoneProvider = "phone".equalsIgnoreCase(fbUser.signInProvider())
                || (fbUser.email() == null && fbUser.phoneNumber() != null);

        Optional<User> existingOpt = Optional.empty();
        if (fbUser.email() != null && !fbUser.email().isBlank()) {
            existingOpt = userRepository.findByEmail(fbUser.email().trim().toLowerCase());
        }
        if (existingOpt.isEmpty() && fbUser.phoneNumber() != null && !fbUser.phoneNumber().isBlank()) {
            String normalizedPhone = fbUser.phoneNumber().replaceAll("^\\+91", "").trim();
            existingOpt = userRepository.findByPhone(fbUser.phoneNumber())
                    .or(() -> userRepository.findByPhone(normalizedPhone));
        }

        User user;
        if (existingOpt.isPresent()) {
            user = existingOpt.get();
            boolean changed = false;
            if (fbUser.picture() != null && user.getAvatar() == null) {
                user.setAvatar(fbUser.picture());
                changed = true;
            }
            if (fbUser.emailVerified() && !Boolean.TRUE.equals(user.getEmailVerified())) {
                user.setEmailVerified(true);
                user.setIsVerified(true);
                changed = true;
            }
            if (fbUser.phoneNumber() != null && !Boolean.TRUE.equals(user.getPhoneVerified())) {
                user.setPhoneVerified(true);
                user.setIsVerified(true);
                changed = true;
            }
            if (changed) user = userRepository.save(user);
        } else {
            String userId = (isPhoneProvider ? "usr_p_" : "usr_g_") + UUID.randomUUID().toString().replace("-", "").substring(0, 14);
            String cleanPhone = fbUser.phoneNumber() != null ? fbUser.phoneNumber().trim() : null;
            String cleanEmail = (fbUser.email() != null && !fbUser.email().isBlank())
                    ? fbUser.email().trim().toLowerCase()
                    : "phone_" + (cleanPhone != null ? cleanPhone.replaceAll("[^0-9]", "") : fbUser.uid()) + "@highontek.buyer";
            String displayName = (fbUser.name() != null && !fbUser.name().isBlank())
                    ? fbUser.name().trim()
                    : (fallbackName != null && !fallbackName.isBlank() ? fallbackName.trim() : (isPhoneProvider ? "Verified Phone User" : "Google Verified Buyer"));

            user = User.builder()
                    .id(userId)
                    .name(displayName)
                    .email(cleanEmail)
                    .phone(cleanPhone)
                    .role(UserRole.BUYER)
                    .authProvider(isPhoneProvider ? AuthProvider.PHONE : AuthProvider.GOOGLE)
                    .avatar(fbUser.picture() != null ? fbUser.picture() : "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80")
                    .emailVerified(fbUser.emailVerified())
                    .phoneVerified(cleanPhone != null)
                    .isVerified(true)
                    .build();
            user = userRepository.save(user);
            log.info("New Firebase ({}) user provisioned: {}", fbUser.signInProvider(), user.getEmail());
        }

        return issueSessionResponse(user, response, isPhoneProvider ? "Phone verified via Firebase." : "Signed in via Google / Firebase.");
    }

    /**
     * Google OAuth2 Sign-In / Sign-Up (routes through Firebase verification; refuses unconfigured mock tokens).
     */
    @Transactional
    public AuthResponse loginWithGoogle(GoogleAuthRequest request, HttpServletResponse response) {
        if (request.getIdToken() != null && !request.getIdToken().startsWith("mock_google_id_token_")) {
            return loginWithFirebase(request.getIdToken(), request.getName(), response);
        }
        throw new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Google Sign-In requires Firebase project configuration (set FIREBASE_PROJECT_ID & VITE_FIREBASE_* env vars)."
        );
    }

    /**
     * Phone Number OTP Sign-In / Sign-Up (verifies against stored OTP in verification_tokens).
     */
    @Transactional
    public AuthResponse loginWithPhone(PhoneAuthRequest request, HttpServletResponse response) {
        String cleanPhone = request.getPhone().trim();
        if (request.getCode() == null || request.getCode().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Verification OTP code is required.");
        }

        verificationService.verifyOtp(cleanPhone, request.getCode(), TokenType.SIGNUP_VERIFY);

        Optional<User> userOpt = userRepository.findByPhone(cleanPhone);
        User user;

        if (userOpt.isPresent()) {
            user = userOpt.get();
            if (!Boolean.TRUE.equals(user.getPhoneVerified())) {
                user.setPhoneVerified(true);
                user.setIsVerified(true);
                user = userRepository.save(user);
            }
        } else {
            String userId = "usr_p_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);
            user = User.builder()
                    .id(userId)
                    .name(request.getName() != null && !request.getName().isBlank() ? request.getName() : "Verified Phone User")
                    .email("phone_" + cleanPhone.replaceAll("[^0-9]", "") + "@highontek.buyer")
                    .phone(cleanPhone)
                    .role(UserRole.BUYER)
                    .authProvider(AuthProvider.PHONE)
                    .avatar("https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=200&q=80")
                    .phoneVerified(true)
                    .isVerified(true)
                    .build();
            user = userRepository.save(user);
            log.info("New Phone OTP user created: {}", cleanPhone);
        }

        return issueSessionResponse(user, response, "Phone verification successful.");
    }

    /**
     * Password Reset Request: Generates single-use 64-char crypto token with 15-minute expiry.
     * Prevents user enumeration by returning the same generic message.
     */
    @Transactional
    public String requestPasswordReset(ForgotPasswordRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        Optional<User> userOpt = userRepository.findByEmail(email);

        if (userOpt.isPresent()) {
            User user = userOpt.get();
            String resetToken = UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", "");
            user.setResetPasswordToken(resetToken);
            user.setResetPasswordExpiry(LocalDateTime.now().plusMinutes(resetExpiryMinutes));
            userRepository.save(user);

            // Dispatch password reset email via SMTP when configured, or log URL in local dev mode
            String resetUrl = "http://localhost:5173/reset-password?token=" + resetToken;
            boolean sent = notificationService.sendPasswordResetEmail(email, resetUrl);
            if (!sent) {
                log.info("==================================================================");
                log.info("[HIGHONTEK SECURITY] Password Reset requested for: {}", email);
                log.info("[HIGHONTEK SECURITY] One-Time Reset URL (15m expiry): {}", resetUrl);
                log.info("==================================================================");
            }
        }

        return "If that email is registered with HighOnTek, password reset instructions have been dispatched.";
    }

    /**
     * Execute Password Reset with Token & New Password.
     */
    @Transactional
    public String resetPassword(ResetPasswordRequest request) {
        String token = request.getToken().trim();
        Optional<User> userOpt = userRepository.findByResetPasswordToken(token);

        if (userOpt.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid or expired password reset token.");
        }

        User user = userOpt.get();

        if (user.getResetPasswordExpiry() == null || user.getResetPasswordExpiry().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password reset token has expired. Please request a new one.");
        }

        // Set new BCrypt hashed password
        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        // Invalidate token (single-use)
        user.setResetPasswordToken(null);
        user.setResetPasswordExpiry(null);
        userRepository.save(user);

        log.info("Password successfully reset for user: {}", user.getEmail());
        return "Password successfully updated. You may now log in with your new credentials.";
    }

    /**
     * Get currently authenticated user profile safely.
     */
    @Transactional(readOnly = true)
    public UserDTO getCurrentUser(String userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User profile not found."));
        return UserDTO.fromEntity(user);
    }

    /**
     * Clear HTTP-Only authentication cookie.
     */
    public void logout(HttpServletResponse response) {
        Cookie cookie = new Cookie(cookieName, null);
        cookie.setHttpOnly(true);
        cookie.setSecure(false); // Set true in HTTPS production
        cookie.setPath("/");
        cookie.setMaxAge(0);
        response.addCookie(cookie);
    }

    /**
     * Send OTP to email or phone for Signup Verification, Password Reset, or Contact Change.
     */
    @Transactional
    public Map<String, Object> sendOtp(String contact, String channel, TokenType tokenType, String userId) {
        if (contact == null || contact.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Contact (email or phone) is required.");
        }
        String cleanContact = contact.trim().toLowerCase();

        VerificationToken vt = verificationService.generateOtp(cleanContact, tokenType, userId, null);
        boolean delivered = notificationService.sendOtpNotification(cleanContact, vt.getToken(), channel, tokenType);

        Map<String, Object> out = new java.util.LinkedHashMap<>();
        out.put("message", delivered
                ? "Verification code sent to " + cleanContact + "."
                : "Verification code generated (SMTP/SMS not configured yet — check backend console).");
        out.put("contact", cleanContact);
        out.put("tokenType", tokenType.name());
        out.put("expiresIn", 600);
        out.put("deliveryMode", delivered ? "SMTP" : "DEV_CONSOLE");
        if (!delivered && verificationService.isDevFallbackEnabled()) {
            out.put("debugCode", vt.getToken());
        }
        return out;
    }

    /**
     * Verifies an OTP code and marks account contact as verified.
     */
    @Transactional
    public Map<String, Object> verifyOtp(String contact, String code, TokenType tokenType) {
        if (contact == null || code == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Contact and code are required.");
        }
        String cleanContact = contact.trim().toLowerCase();
        verificationService.verifyOtp(cleanContact, code, tokenType);

        // If user already exists, update verified flag
        Optional<User> userOpt = userRepository.findByEmail(cleanContact);
        if (userOpt.isEmpty()) {
            userOpt = userRepository.findByPhone(cleanContact);
        }

        UserDTO updatedUser = null;
        if (userOpt.isPresent()) {
            User user = userOpt.get();
            user.setIsVerified(true);
            if (cleanContact.contains("@")) {
                user.setEmailVerified(true);
            } else {
                user.setPhoneVerified(true);
            }
            updatedUser = UserDTO.fromEntity(userRepository.save(user));
        }

        return Map.of(
                "verified", true,
                "message", "Verification successful.",
                "user", updatedUser != null ? updatedUser : Map.of()
        );
    }

    /**
     * Reset password via 6-digit OTP.
     */
    @Transactional
    public Map<String, String> resetPasswordWithOtp(String contact, String code, String newPassword) {
        if (contact == null || code == null || newPassword == null || newPassword.length() < 6) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Contact, OTP code, and new password (min 6 chars) are required.");
        }
        String cleanContact = contact.trim().toLowerCase();
        verificationService.verifyOtp(cleanContact, code, TokenType.PASSWORD_RESET);

        Optional<User> userOpt = userRepository.findByEmail(cleanContact);
        if (userOpt.isEmpty()) {
            userOpt = userRepository.findByPhone(cleanContact);
        }
        if (userOpt.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Account associated with this contact was not found.");
        }

        User user = userOpt.get();
        user.setPassword(passwordEncoder.encode(newPassword.trim()));
        userRepository.save(user);

        log.info("[HIGHONTEK SECURITY] Password successfully reset via OTP for: {}", cleanContact);
        return Map.of("message", "Password successfully updated. You may now log in with your new credentials.");
    }

    /**
     * Initiate Contact Change: dispatches OTP to new email or phone number.
     */
    @Transactional
    public Map<String, Object> requestContactChange(String userId, String newContact, String channel) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));

        String cleanNew = newContact.trim().toLowerCase();
        boolean isEmail = cleanNew.contains("@");

        if (isEmail && userRepository.existsByEmail(cleanNew)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That email address is already in use by another account.");
        } else if (!isEmail && userRepository.existsByPhone(cleanNew)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That phone number is already associated with another account.");
        }

        VerificationToken vt = verificationService.generateOtp(cleanNew, TokenType.CONTACT_CHANGE, user.getId(), null);
        boolean delivered = notificationService.sendOtpNotification(cleanNew, vt.getToken(), channel, TokenType.CONTACT_CHANGE);

        Map<String, Object> out = new java.util.LinkedHashMap<>();
        out.put("message", delivered
                ? "Verification code sent to " + cleanNew + "."
                : "Verification code generated (SMTP/SMS not configured yet — check backend console).");
        out.put("targetContact", cleanNew);
        out.put("deliveryMode", delivered ? "SMTP" : "DEV_CONSOLE");
        if (!delivered && verificationService.isDevFallbackEnabled()) {
            out.put("debugCode", vt.getToken());
        }
        return out;
    }

    /**
     * Confirm Contact Change: verifies OTP and updates user's email or phone atomically.
     */
    @Transactional
    public UserDTO confirmContactChange(String userId, String newContact, String code) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));

        String cleanNew = newContact.trim().toLowerCase();
        verificationService.verifyOtp(cleanNew, code, TokenType.CONTACT_CHANGE);

        if (cleanNew.contains("@")) {
            user.setEmail(cleanNew);
            user.setEmailVerified(true);
        } else {
            user.setPhone(cleanNew);
            user.setPhoneVerified(true);
        }
        user.setIsVerified(true);
        User saved = userRepository.save(user);

        log.info("[HIGHONTEK IDENTITY] Contact updated for user {}: {}", user.getId(), cleanNew);
        return UserDTO.fromEntity(saved);
    }

    /**
     * Request Account Deletion (Requires Admin Clearance).
     */
    @Transactional
    public Map<String, Object> requestAccountDeletion(String userId, String reason) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));

        user.setUserStatus(UserStatus.DELETION_REQUESTED);
        user.setDeletionReason(reason != null ? reason.trim() : "User requested account closure.");
        user.setDeletionRequestedAt(LocalDateTime.now());
        userRepository.save(user);

        log.info("[HIGHONTEK IDENTITY] Account deletion requested for user {}: {}", user.getId(), reason);
        return Map.of(
                "message", "Account deletion request submitted for admin review. In accordance with platform warranty and fraud policies, transaction records are preserved.",
                "userStatus", UserStatus.DELETION_REQUESTED.name()
        );
    }

    /**
     * Super Admin generates signed Admin Account Invite Token.
     */
    @Transactional
    public Map<String, Object> generateAdminInvite(String adminId, String targetContact, String permissions) {
        User superAdmin = userRepository.findById(adminId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Admin not found."));

        if (!Boolean.TRUE.equals(superAdmin.getIsSuperAdmin()) && superAdmin.getRole() != UserRole.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the Super Administrator can issue new Admin invitations.");
        }

        String perms = permissions != null && !permissions.isBlank()
                ? permissions
                : "INVENTORY_READ,INVENTORY_WRITE,NEGOTIATION_MANAGE,LEDGER_VIEW";

        VerificationToken invite = verificationService.generateAdminInvite(targetContact, superAdmin.getId(), perms);
        String inviteLink = "http://localhost:5173/admin/register?token=" + invite.getToken();

        return Map.of(
                "inviteToken", invite.getToken(),
                "inviteLink", inviteLink,
                "targetContact", targetContact,
                "permissions", perms,
                "expiresAt", invite.getExpiresAt().toString()
        );
    }

    /**
     * Subordinate Admin registers using valid Invite Token -> Enters PENDING_APPROVAL state.
     */
    @Transactional
    public AuthResponse registerAdminWithInvite(String inviteToken, RegisterRequest request, HttpServletResponse response) {
        VerificationToken invite = verificationService.validateAdminInvite(inviteToken);

        String cleanEmail = request.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmail(cleanEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already registered.");
        }

        String userId = "usr_adm_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        User newAdmin = User.builder()
                .id(userId)
                .name(request.getName().trim())
                .email(cleanEmail)
                .phone(request.getPhone() != null ? request.getPhone().trim() : null)
                .password(passwordEncoder.encode(request.getPassword()))
                .role(UserRole.ADMIN)
                .authProvider(AuthProvider.LOCAL)
                .city(request.getCity() != null ? request.getCity().trim() : "Bengaluru")
                .avatar("https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80")
                .userStatus(UserStatus.PENDING_APPROVAL)
                .isSuperAdmin(false)
                .permissions(invite.getMetadata())
                .emailVerified(true)
                .isVerified(false)
                .build();

        User saved = userRepository.save(newAdmin);
        verificationService.consumeInvite(invite);

        log.info("[HIGHONTEK SECURITY] New Admin Candidate registered (PENDING APPROVAL): {} ({})", saved.getEmail(), saved.getId());

        return AuthResponse.builder()
                .user(UserDTO.fromEntity(saved))
                .message("Admin account registration submitted. Access is pending Super Admin approval.")
                .build();
    }

    public Map<String, Object> getSessionStatus(String userId, String rawToken) {
        Map<String, Object> status = new java.util.LinkedHashMap<>();
        status.put("idle_timeout_ms", tokenProvider.getIdleTimeoutMs());
        status.put("firebase_enabled", firebaseTokenVerifierService.isConfigured());
        status.put("smtp_configured", notificationService.isSmtpConfigured());
        status.put("otp_dev_fallback", verificationService.isDevFallbackEnabled());

        if (userId == null || userId.isBlank()) {
            status.put("authenticated", false);
            return status;
        }

        User user = userRepository.findById(userId).orElse(null);
        if (user == null) {
            status.put("authenticated", false);
            return status;
        }

        long expiresAt = System.currentTimeMillis() + tokenProvider.getExpirationMsForRole(user.getRole());
        if (rawToken != null && tokenProvider.validateToken(rawToken)) {
            expiresAt = tokenProvider.getExpirationDateFromToken(rawToken).getTime();
        }
        status.put("authenticated", true);
        status.put("user", UserDTO.fromEntity(user));
        status.put("expires_at", expiresAt);
        status.put("expires_in_ms", Math.max(0L, expiresAt - System.currentTimeMillis()));
        return status;
    }

    private AuthResponse issueSessionResponse(User user, HttpServletResponse response, String message) {
        String token = tokenProvider.generateToken(user);
        long ttlMs = tokenProvider.getExpirationMsForRole(user.getRole());
        attachHttpOnlyCookie(response, token, ttlMs);

        return AuthResponse.builder()
                .token(token)
                .expiresAt(System.currentTimeMillis() + ttlMs)
                .expiresInMs(ttlMs)
                .idleTimeoutMs(tokenProvider.getIdleTimeoutMs())
                .user(UserDTO.fromEntity(user))
                .message(message)
                .build();
    }

    private void attachHttpOnlyCookie(HttpServletResponse response, String token, long ttlMs) {
        Cookie cookie = new Cookie(cookieName, token);
        cookie.setHttpOnly(true);
        cookie.setSecure(false); // set true in production with HTTPS
        cookie.setPath("/");
        cookie.setMaxAge((int) Math.max(60L, ttlMs / 1000L));
        response.addCookie(cookie);
    }
}
