package com.highontek.controller;

import com.highontek.dto.auth.*;
import com.highontek.model.enums.TokenType;
import com.highontek.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(
            @Valid @RequestBody RegisterRequest request,
            HttpServletResponse response
    ) {
        AuthResponse authResponse = authService.register(request, response);
        return ResponseEntity.status(HttpStatus.CREATED).body(authResponse);
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletResponse response
    ) {
        AuthResponse authResponse = authService.login(request, response);
        return ResponseEntity.ok(authResponse);
    }

    @PostMapping("/google")
    public ResponseEntity<AuthResponse> loginWithGoogle(
            @RequestBody GoogleAuthRequest request,
            HttpServletResponse response
    ) {
        AuthResponse authResponse = authService.loginWithGoogle(request, response);
        return ResponseEntity.ok(authResponse);
    }

    @PostMapping("/firebase")
    public ResponseEntity<AuthResponse> loginWithFirebase(
            @RequestBody Map<String, String> body,
            HttpServletResponse response
    ) {
        String idToken = body.get("idToken");
        String name = body.get("name");
        AuthResponse authResponse = authService.loginWithFirebase(idToken, name, response);
        return ResponseEntity.ok(authResponse);
    }

    @PostMapping("/phone")
    public ResponseEntity<AuthResponse> loginWithPhone(
            @Valid @RequestBody PhoneAuthRequest request,
            HttpServletResponse response
    ) {
        AuthResponse authResponse = authService.loginWithPhone(request, response);
        return ResponseEntity.ok(authResponse);
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request
    ) {
        String msg = authService.requestPasswordReset(request);
        return ResponseEntity.ok(Map.of("message", msg));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Map<String, String>> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request
    ) {
        String msg = authService.resetPassword(request);
        return ResponseEntity.ok(Map.of("message", msg));
    }

    @PostMapping("/send-otp")
    public ResponseEntity<Map<String, Object>> sendOtp(@RequestBody Map<String, String> body) {
        String contact = body.containsKey("contact") ? body.get("contact") : body.get("targetContact");
        String channel = body.getOrDefault("channel", "EMAIL");
        String purposeStr = body.containsKey("purpose") ? body.get("purpose") : body.getOrDefault("type", "SIGNUP_VERIFY");
        String userId = body.get("userId");
        TokenType tokenType = TokenType.valueOf(purposeStr);

        Map<String, Object> res = new HashMap<>(authService.sendOtp(contact, channel, tokenType, userId));
        res.put("success", true);
        return ResponseEntity.ok(res);
    }

    @PostMapping("/verify-otp")
    public ResponseEntity<Map<String, Object>> verifyOtp(@RequestBody Map<String, String> body) {
        String contact = body.containsKey("contact") ? body.get("contact") : body.get("targetContact");
        String code = body.containsKey("code") ? body.get("code") : body.get("otp");
        String purposeStr = body.containsKey("purpose") ? body.get("purpose") : body.getOrDefault("type", "SIGNUP_VERIFY");
        TokenType tokenType = TokenType.valueOf(purposeStr);

        Map<String, Object> res = new HashMap<>(authService.verifyOtp(contact, code, tokenType));
        res.put("verified", true);
        return ResponseEntity.ok(res);
    }

    @PostMapping("/forgot-password-otp")
    public ResponseEntity<Map<String, Object>> forgotPasswordOtp(@RequestBody Map<String, String> body) {
        String contact = body.containsKey("contact") ? body.get("contact") : body.get("targetContact");
        String channel = body.getOrDefault("channel", "EMAIL");
        Map<String, Object> res = new HashMap<>(authService.sendOtp(contact, channel, TokenType.PASSWORD_RESET, null));
        res.put("success", true);
        return ResponseEntity.ok(res);
    }

    @PostMapping("/reset-password-otp")
    public ResponseEntity<Map<String, String>> resetPasswordOtp(@RequestBody Map<String, String> body) {
        String contact = body.containsKey("contact") ? body.get("contact") : body.get("targetContact");
        String code = body.containsKey("code") ? body.get("code") : body.get("otp");
        String newPassword = body.get("newPassword");
        Map<String, String> res = authService.resetPasswordWithOtp(contact, code, newPassword);
        return ResponseEntity.ok(res);
    }

    @PostMapping("/change-contact/request")
    public ResponseEntity<Map<String, Object>> requestContactChange(@RequestBody Map<String, String> body) {
        String userId = body.get("userId");
        String newContact = body.get("newContact");
        String channel = body.getOrDefault("channel", "EMAIL");
        Map<String, Object> res = new HashMap<>(authService.requestContactChange(userId, newContact, channel));
        res.put("success", true);
        return ResponseEntity.ok(res);
    }

    @PostMapping("/change-contact/confirm")
    public ResponseEntity<Map<String, Object>> confirmContactChange(@RequestBody Map<String, String> body) {
        String userId = body.get("userId");
        String newContact = body.get("newContact");
        String code = body.containsKey("code") ? body.get("code") : body.get("otp");
        UserDTO res = authService.confirmContactChange(userId, newContact, code);
        return ResponseEntity.ok(Map.of("message", "Contact updated successfully", "user", res));
    }

    @PostMapping("/delete-account-request")
    public ResponseEntity<Map<String, Object>> requestAccountDeletion(@RequestBody Map<String, String> body) {
        String userId = body.get("userId");
        String reason = body.get("reason");
        Map<String, Object> res = authService.requestAccountDeletion(userId, reason);
        return ResponseEntity.ok(res);
    }

    @PostMapping("/admin-invite")
    public ResponseEntity<Map<String, Object>> generateAdminInvite(@RequestBody Map<String, String> body) {
        String adminId = body.get("adminId");
        if (adminId == null || adminId.isBlank()) {
            adminId = "usr_admin_01";
        }
        String targetContact = body.get("targetContact");
        String permissions = body.get("permissions");
        Map<String, Object> res = new HashMap<>(authService.generateAdminInvite(adminId, targetContact, permissions));
        res.put("token", res.get("inviteToken"));
        return ResponseEntity.ok(res);
    }

    @PostMapping("/register-admin")
    public ResponseEntity<AuthResponse> registerAdminWithInvite(
            @RequestParam(required = false) String token,
            @RequestBody Map<String, String> body,
            HttpServletResponse response
    ) {
        String inviteToken = token != null ? token : body.get("inviteToken");
        RegisterRequest req = new RegisterRequest();
        req.setName(body.get("name"));
        req.setEmail(body.get("email"));
        req.setPassword(body.get("password"));
        req.setPhone(body.get("phone"));
        AuthResponse res = authService.registerAdminWithInvite(inviteToken, req, response);
        return ResponseEntity.status(HttpStatus.CREATED).body(res);
    }

    @GetMapping("/me")
    public ResponseEntity<UserDTO> getCurrentUser(Authentication authentication) {
        if (authentication == null || authentication.getPrincipal() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        String userId = (String) authentication.getPrincipal();
        UserDTO user = authService.getCurrentUser(userId);
        return ResponseEntity.ok(user);
    }

    @GetMapping("/session")
    public ResponseEntity<Map<String, Object>> getSessionStatus(
            Authentication authentication,
            HttpServletRequest request
    ) {
        String userId = (authentication != null && authentication.getPrincipal() != null)
                ? String.valueOf(authentication.getPrincipal())
                : null;
        String authHeader = request.getHeader("Authorization");
        String rawToken = (authHeader != null && authHeader.startsWith("Bearer "))
                ? authHeader.substring(7)
                : null;
        if (rawToken == null && request.getCookies() != null) {
            for (jakarta.servlet.http.Cookie c : request.getCookies()) {
                if ("hot_token".equals(c.getName())) {
                    rawToken = c.getValue();
                    break;
                }
            }
        }
        return ResponseEntity.ok(authService.getSessionStatus(userId, rawToken));
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, String>> logout(HttpServletResponse response) {
        authService.logout(response);
        return ResponseEntity.ok(Map.of("message", "Logged out successfully."));
    }
}
