package com.highontek.security;

import com.highontek.model.entity.User;
import com.highontek.model.enums.UserRole;
import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

@Slf4j
@Component
public class JwtTokenProvider {

    private final SecretKey key;
    private final long buyerExpirationMs;
    private final long adminExpirationMs;
    private final long idleTimeoutMs;

    public JwtTokenProvider(
            @Value("${highontek.security.jwt.secret}") String secret,
            @Value("${highontek.security.jwt.buyer-expiration-ms:${highontek.security.jwt.expiration-ms:86400000}}") long buyerExpirationMs,
            @Value("${highontek.security.jwt.admin-expiration-ms:3600000}") long adminExpirationMs,
            @Value("${highontek.security.jwt.idle-timeout-ms:1800000}") long idleTimeoutMs
    ) {
        // Ensure key is at least 256 bits (32 bytes) for HMAC-SHA256
        byte[] keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (keyBytes.length < 32) {
            byte[] padded = new byte[32];
            System.arraycopy(keyBytes, 0, padded, 0, Math.min(keyBytes.length, 32));
            this.key = Keys.hmacShaKeyFor(padded);
        } else {
            this.key = Keys.hmacShaKeyFor(keyBytes);
        }
        this.buyerExpirationMs = buyerExpirationMs;
        this.adminExpirationMs = adminExpirationMs;
        this.idleTimeoutMs = idleTimeoutMs;
    }

    public long getExpirationMsForRole(UserRole role) {
        return role == UserRole.ADMIN ? adminExpirationMs : buyerExpirationMs;
    }

    public long getIdleTimeoutMs() {
        return idleTimeoutMs;
    }

    /**
     * Generate signed JWT token with role-specific expiry (Admin shorter than Buyer).
     */
    public String generateToken(User user) {
        Date now = new Date();
        long ttl = getExpirationMsForRole(user.getRole());
        Date expiryDate = new Date(now.getTime() + ttl);

        return Jwts.builder()
                .subject(user.getId())
                .claim("email", user.getEmail())
                .claim("name", user.getName())
                .claim("role", user.getRole().name())
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(key)
                .compact();
    }

    public Date getExpirationDateFromToken(String token) {
        return parseClaims(token).getExpiration();
    }

    /**
     * Extract User ID (subject) from token
     */
    public String getUserIdFromToken(String token) {
        return parseClaims(token).getSubject();
    }

    /**
     * Extract User Role from token
     */
    public String getUserRoleFromToken(String token) {
        return parseClaims(token).get("role", String.class);
    }

    /**
     * Extract Email from token
     */
    public String getEmailFromToken(String token) {
        return parseClaims(token).get("email", String.class);
    }

    /**
     * Validate JWT Token cryptographically
     */
    public boolean validateToken(String token) {
        try {
            Jwts.parser().verifyWith(key).build().parseSignedClaims(token);
            return true;
        } catch (SecurityException | MalformedJwtException e) {
            log.error("Invalid JWT signature: {}", e.getMessage());
        } catch (ExpiredJwtException e) {
            log.warn("Expired JWT token: {}", e.getMessage());
        } catch (UnsupportedJwtException e) {
            log.error("Unsupported JWT token: {}", e.getMessage());
        } catch (IllegalArgumentException e) {
            log.error("JWT claims string is empty: {}", e.getMessage());
        }
        return false;
    }

    private Claims parseClaims(String token) {
        return Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
