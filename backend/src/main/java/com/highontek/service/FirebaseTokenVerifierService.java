package com.highontek.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.Locator;
import io.jsonwebtoken.ProtectedHeader;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.Key;
import java.security.PublicKey;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Verifies Firebase Authentication ID Tokens (Phone OTP & Google Sign-In)
 * cryptographically against Google's official X.509 public certificates.
 * Requires only FIREBASE_PROJECT_ID (no service-account JSON file needed).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class FirebaseTokenVerifierService {

    private static final String CERTS_URL =
            "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    @Value("${highontek.security.firebase.project-id:}")
    private String firebaseProjectId;

    private final Map<String, PublicKey> cachedCerts = new ConcurrentHashMap<>();
    private volatile long cacheExpiresAtMs = 0L;

    public boolean isConfigured() {
        return firebaseProjectId != null && !firebaseProjectId.isBlank()
                && !firebaseProjectId.startsWith("YOUR_");
    }

    public String getProjectId() {
        return firebaseProjectId;
    }

    public record VerifiedFirebaseUser(
            String uid,
            String email,
            boolean emailVerified,
            String phoneNumber,
            String name,
            String picture,
            String signInProvider
    ) {}

    @SuppressWarnings("unchecked")
    public VerifiedFirebaseUser verifyIdToken(String idToken) {
        if (!isConfigured()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Firebase Authentication is not configured yet on this server. Set FIREBASE_PROJECT_ID and Vite Firebase env vars to enable real Google & Phone OTP verification."
            );
        }
        if (idToken == null || idToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Firebase ID token is required.");
        }

        try {
            Locator<Key> keyLocator = header -> {
                if (header instanceof ProtectedHeader ph) {
                    String kid = ph.getKeyId();
                    if (kid != null) {
                        try {
                            PublicKey pk = getPublicKey(kid);
                            if (pk != null) return pk;
                        } catch (Exception e) {
                            throw new IllegalStateException("Unable to load Firebase public key", e);
                        }
                    }
                }
                throw new IllegalArgumentException("Unknown Firebase signing key id");
            };

            String expectedIssuer = "https://securetoken.google.com/" + firebaseProjectId.trim();

            Claims claims = Jwts.parser()
                    .keyLocator(keyLocator)
                    .requireIssuer(expectedIssuer)
                    .requireAudience(firebaseProjectId.trim())
                    .build()
                    .parseSignedClaims(idToken)
                    .getPayload();

            String uid = claims.getSubject();
            if (uid == null || uid.isBlank()) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Firebase token subject.");
            }

            String email = claims.get("email", String.class);
            Boolean emailVerified = claims.get("email_verified", Boolean.class);
            String phoneNumber = claims.get("phone_number", String.class);
            String name = claims.get("name", String.class);
            String picture = claims.get("picture", String.class);
            String provider = "firebase";
            Object fbClaim = claims.get("firebase");
            if (fbClaim instanceof Map<?, ?> fbMap && fbMap.get("sign_in_provider") != null) {
                provider = String.valueOf(fbMap.get("sign_in_provider"));
            }

            return new VerifiedFirebaseUser(
                    uid,
                    email,
                    Boolean.TRUE.equals(emailVerified),
                    phoneNumber,
                    name,
                    picture,
                    provider
            );
        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (Exception e) {
            log.warn("Firebase token verification failed: {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid or expired Firebase authentication token.");
        }
    }

    private PublicKey getPublicKey(String kid) throws Exception {
        long now = System.currentTimeMillis();
        if (now >= cacheExpiresAtMs || !cachedCerts.containsKey(kid)) {
            refreshCertificates();
        }
        return cachedCerts.get(kid);
    }

    private synchronized void refreshCertificates() throws Exception {
        long now = System.currentTimeMillis();
        if (now < cacheExpiresAtMs && !cachedCerts.isEmpty()) {
            return;
        }
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(CERTS_URL))
                .GET()
                .timeout(Duration.ofSeconds(10))
                .build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() != 200) {
            throw new IllegalStateException("Failed to fetch Firebase public keys: HTTP " + resp.statusCode());
        }

        Map<String, String> pemMap = objectMapper.readValue(resp.body(), new TypeReference<>() {});
        CertificateFactory cf = CertificateFactory.getInstance("X.509");
        Map<String, PublicKey> fresh = new ConcurrentHashMap<>();
        for (Map.Entry<String, String> e : pemMap.entrySet()) {
            byte[] pemBytes = e.getValue().getBytes(StandardCharsets.UTF_8);
            X509Certificate cert = (X509Certificate) cf.generateCertificate(new ByteArrayInputStream(pemBytes));
            fresh.put(e.getKey(), cert.getPublicKey());
        }

        cachedCerts.clear();
        cachedCerts.putAll(fresh);
        // Refresh at least every 60 minutes
        cacheExpiresAtMs = now + 3_600_000L;
    }
}
