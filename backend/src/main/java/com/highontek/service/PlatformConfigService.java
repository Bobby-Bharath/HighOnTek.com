package com.highontek.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.highontek.model.entity.PlatformSetting;
import com.highontek.repository.PlatformSettingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;

/**
 * Shared persisted platform & booking configuration service (single source of truth
 * for Admin Settings, public booking options, UPI QR generation, and session defaults).
 */
@Service
@RequiredArgsConstructor
public class PlatformConfigService {

    public static final List<String> ALL_PAYMENT_METHODS = List.of("UPI_QR", "BANK_TRANSFER", "CASH_AT_PICKUP");
    public static final List<String> ALL_DELIVERY_METHODS = List.of("SELF_PICKUP", "HIGHONTEK_DELIVERY", "BUYER_COURIER");

    private final PlatformSettingRepository settingRepository;
    private final ObjectMapper objectMapper;

    private static final Map<String, Object> DEFAULTS = new LinkedHashMap<>();
    static {
        DEFAULTS.put("id", "settings_global");
        DEFAULTS.put("upi_id", "highontek.store@okhdfcbank");
        DEFAULTS.put("qr_code_url", buildQrUrl("highontek.store@okhdfcbank", null, null));
        DEFAULTS.put("banner_announcement", "Notice: Same-day BlueDart dispatch on all orders settled before 4 PM IST.");
        DEFAULTS.put("banner_enabled", 1);
        DEFAULTS.put("banned_buyers", new ArrayList<>(List.of("usr_timewaster_99")));
        DEFAULTS.put("enabled_payment_methods", new ArrayList<>(ALL_PAYMENT_METHODS));
        DEFAULTS.put("default_payment_method", "UPI_QR");
        DEFAULTS.put("enabled_delivery_methods", new ArrayList<>(ALL_DELIVERY_METHODS));
        DEFAULTS.put("default_delivery_method", "SELF_PICKUP");
        DEFAULTS.put("default_shipping_fee", 450);
    }

    public Map<String, Object> getFullSettings() {
        Map<String, Object> merged = new LinkedHashMap<>(DEFAULTS);
        settingRepository.findAll().forEach(s -> {
            String key = s.getKey();
            String val = s.getValue();
            if ("gemini_api_key".equals(key)) {
                boolean configured = val != null && !val.isBlank();
                merged.put("gemini_api_key_configured", configured);
                merged.put("gemini_api_key_masked", configured && val.length() > 8
                        ? val.substring(0, 4) + "••••••" + val.substring(val.length() - 4)
                        : (configured ? "••••••" : ""));
            } else if ("banned_buyers".equals(key) || "enabled_payment_methods".equals(key) || "enabled_delivery_methods".equals(key)) {
                List<String> parsed = parseStringList(val);
                if (parsed != null) merged.put(key, parsed);
            } else if ("banner_enabled".equals(key) || "default_shipping_fee".equals(key)) {
                try {
                    merged.put(key, Integer.parseInt(val));
                } catch (Exception ignored) {}
            } else {
                merged.put(key, val);
            }
        });

        if (!merged.containsKey("gemini_api_key_configured")) {
            String envKey = System.getenv("GEMINI_API_KEY");
            boolean envConfigured = envKey != null && !envKey.isBlank();
            merged.put("gemini_api_key_configured", envConfigured);
            merged.put("gemini_api_key_masked", envConfigured ? "ENV:GEMINI_API_KEY" : "");
        }
        merged.putIfAbsent("gemini_model", "gemini-2.5-flash");

        // Ensure defaults always remain inside enabled lists
        normalizeBookingDefaults(merged);
        return merged;
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> getPublicBookingOptions() {
        Map<String, Object> full = getFullSettings();
        Map<String, Object> pub = new LinkedHashMap<>();
        String upiId = String.valueOf(full.getOrDefault("upi_id", "highontek.store@okhdfcbank"));
        pub.put("upi_id", upiId);
        pub.put("qr_code_url", buildQrUrl(upiId, null, null));
        pub.put("enabled_payment_methods", full.get("enabled_payment_methods"));
        pub.put("default_payment_method", full.get("default_payment_method"));
        pub.put("enabled_delivery_methods", full.get("enabled_delivery_methods"));
        pub.put("default_delivery_method", full.get("default_delivery_method"));
        pub.put("default_shipping_fee", full.getOrDefault("default_shipping_fee", 450));
        pub.put("banner_announcement", full.get("banner_announcement"));
        pub.put("banner_enabled", full.get("banner_enabled"));
        return pub;
    }

    @SuppressWarnings("unchecked")
    public List<String> getEnabledPaymentMethods() {
        return (List<String>) getFullSettings().get("enabled_payment_methods");
    }

    public String getDefaultPaymentMethod() {
        return String.valueOf(getFullSettings().get("default_payment_method"));
    }

    @SuppressWarnings("unchecked")
    public List<String> getEnabledDeliveryMethods() {
        return (List<String>) getFullSettings().get("enabled_delivery_methods");
    }

    public String getDefaultDeliveryMethod() {
        return String.valueOf(getFullSettings().get("default_delivery_method"));
    }

    public String getUpiId() {
        return String.valueOf(getFullSettings().getOrDefault("upi_id", "highontek.store@okhdfcbank"));
    }

    public int getDefaultShippingFee() {
        Object raw = getFullSettings().get("default_shipping_fee");
        return raw instanceof Number ? ((Number) raw).intValue() : 450;
    }

    public void saveSettings(Map<String, Object> body) {
        for (Map.Entry<String, Object> entry : body.entrySet()) {
            String key = entry.getKey();
            Object val = entry.getValue();
            if (key == null || val == null) continue;

            if ("gemini_api_key".equals(key)) {
                String strVal = String.valueOf(val).trim();
                if (strVal.startsWith("••••") || strVal.contains("••••••") || "ENV:GEMINI_API_KEY".equals(strVal)) {
                    continue;
                }
                if (strVal.isBlank()) {
                    settingRepository.deleteById("gemini_api_key");
                } else {
                    settingRepository.save(PlatformSetting.builder().key("gemini_api_key").value(strVal).build());
                }
                continue;
            }
            if ("gemini_api_key_configured".equals(key) || "gemini_api_key_masked".equals(key)) {
                continue;
            }
            if (("enabled_payment_methods".equals(key) || "enabled_delivery_methods".equals(key)) && val instanceof List<?> rawList && rawList.isEmpty()) {
                // Keep at least one enabled method
                continue;
            }

            try {
                String serialized = (val instanceof List<?> || val instanceof Map<?, ?>)
                        ? objectMapper.writeValueAsString(val)
                        : String.valueOf(val);
                settingRepository.save(PlatformSetting.builder().key(key).value(serialized).build());
            } catch (Exception ignored) {}
        }
    }

    public static String buildUpiUri(String upiId, Integer amount, String referenceId) {
        StringBuilder sb = new StringBuilder("upi://pay?pa=")
                .append(URLEncoder.encode(upiId != null ? upiId : "highontek.store@okhdfcbank", StandardCharsets.UTF_8))
                .append("&pn=").append(URLEncoder.encode("HighOnTek", StandardCharsets.UTF_8))
                .append("&cu=INR");
        if (amount != null && amount > 0) {
            sb.append("&am=").append(amount);
        }
        if (referenceId != null && !referenceId.isBlank()) {
            sb.append("&tn=").append(URLEncoder.encode("Order " + referenceId, StandardCharsets.UTF_8));
        }
        return sb.toString();
    }

    public static String buildQrUrl(String upiId, Integer amount, String referenceId) {
        String upiUri = buildUpiUri(upiId, amount, referenceId);
        return "https://api.qrserver.com/v1/create-qr-code/?size=250x250&data="
                + URLEncoder.encode(upiUri, StandardCharsets.UTF_8);
    }

    private List<String> parseStringList(String json) {
        if (json == null || json.isBlank()) return null;
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (Exception e) {
            return null;
        }
    }

    @SuppressWarnings("unchecked")
    private void normalizeBookingDefaults(Map<String, Object> map) {
        List<String> enabledPay = new ArrayList<>((List<String>) map.getOrDefault("enabled_payment_methods", ALL_PAYMENT_METHODS));
        enabledPay.retainAll(ALL_PAYMENT_METHODS);
        if (enabledPay.isEmpty()) enabledPay = new ArrayList<>(List.of("UPI_QR"));
        map.put("enabled_payment_methods", enabledPay);

        String defPay = String.valueOf(map.getOrDefault("default_payment_method", enabledPay.get(0)));
        if (!enabledPay.contains(defPay)) defPay = enabledPay.get(0);
        map.put("default_payment_method", defPay);

        List<String> enabledDel = new ArrayList<>((List<String>) map.getOrDefault("enabled_delivery_methods", ALL_DELIVERY_METHODS));
        enabledDel.retainAll(ALL_DELIVERY_METHODS);
        if (enabledDel.isEmpty()) enabledDel = new ArrayList<>(List.of("SELF_PICKUP"));
        map.put("enabled_delivery_methods", enabledDel);

        String defDel = String.valueOf(map.getOrDefault("default_delivery_method", enabledDel.get(0)));
        if (!enabledDel.contains(defDel)) defDel = enabledDel.get(0);
        map.put("default_delivery_method", defDel);
    }
}
