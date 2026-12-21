package com.highontek.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.highontek.model.entity.ProductCategory;
import com.highontek.repository.PlatformSettingRepository;
import com.highontek.repository.ProductCategoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.select.Elements;
import org.springframework.stereotype.Service;

import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class ProductAutofillService {

    private final PlatformSettingRepository settingRepository;
    private final ProductCategoryRepository categoryRepository;
    private final ObjectMapper objectMapper;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    private static final Set<String> KNOWN_SPEC_LABELS = Set.of(
            "brand", "manufacturer", "model", "part number", "sku", "series", "chipset", "architecture",
            "graphics engine", "gpu", "video memory", "vram", "memory size", "memory type", "memory interface",
            "memory bus", "memory speed", "memory clock", "engine clock", "core clock", "boost clock", "game clock",
            "cuda cores", "stream processors", "shading units", "rt cores", "tensor cores", "interface", "bus standard",
            "pcie", "power connectors", "power connector", "recommended psu", "tdp", "max power", "power consumption",
            "dimensions", "slot", "cooling", "fans", "display output", "outputs", "max resolution", "directx", "opengl",
            "socket", "cores", "total cores", "threads", "total threads", "base clock", "max turbo", "l3 cache", "l2 cache",
            "cache", "integrated graphics", "unlocked", "lithography", "process", "thermal solution",
            "form factor", "capacity", "capacity size", "read speed", "sequential read", "write speed", "sequential write",
            "nand type", "tbw", "endurance", "heatsink", "protocol", "nvme",
            "memory capacity", "kit capacity", "speed", "frequency", "cas latency", "timings", "voltage", "module type", "ecc",
            "screen size", "display size", "panel type", "panel", "resolution", "aspect ratio", "refresh rate",
            "response time", "brightness", "contrast ratio", "color gamut", "hdr", "adaptive sync", "vesa mount", "ports",
            "wattage", "max output", "efficiency", "80 plus", "modularity", "atx version", "fan size", "protection",
            "driver", "impedance", "sensitivity", "frequency response", "dac chip", "decoding", "output power", "connector",
            "sensor", "dpi", "max dpi", "polling rate", "switches", "switch type", "weight", "battery life", "connectivity",
            "layout", "actuation", "keycaps", "chipset socket", "memory slots", "max memory", "m.2 slots", "sata ports",
            "expansion slots", "wifi", "bluetooth", "ethernet", "lan", "audio codec", "usb ports",
            "motherboard support", "gpu clearance", "max gpu length", "cpu cooler height", "radiator support", "drive bays",
            "color", "colour", "product dimensions", "item weight", "package contents", "in the box", "included components"
    );

    private static final List<String> NOISE_FRAGMENTS = List.of(
            "add to cart", "buy now", "add to wishlist", "compare with", "customer review", "stars", "ratings",
            "free delivery", "cash on delivery", "sign in", "cookie", "privacy policy", "terms of use",
            "emi starts", "exchange your old", "see more product", "report an issue", "share this", "sponsored",
            "frequently bought", "no cost emi", "bank offer", "return policy", "replacement policy", "sold by"
    );

    public Map<String, Object> autofill(Map<String, Object> request) {
        String mode = String.valueOf(request.getOrDefault("mode", "SMART_PASTE")).toUpperCase(Locale.ROOT);
        String query = str(request.get("query"));
        String url = str(request.get("url"));
        String rawText = str(request.get("rawText"));
        if (rawText.isBlank()) rawText = str(request.get("raw_text"));
        String categoryHint = str(request.get("categoryHint"));
        if (categoryHint.isBlank()) categoryHint = str(request.get("category_hint"));
        String selectedVariant = str(request.get("selectedVariant"));
        if (selectedVariant.isBlank()) selectedVariant = str(request.get("selected_variant"));

        return switch (mode) {
            case "URL" -> extractFromUrl(url, categoryHint);
            case "GEMINI" -> extractWithGemini(query, rawText, selectedVariant, categoryHint);
            case "CATEGORY_TEMPLATE" -> buildCategoryTemplateResult(categoryHint);
            case "MARKDOWN_IMPORT" -> extractFromMarkdown(rawText, categoryHint);
            case "JSON_IMPORT" -> extractFromJsonImport(rawText, categoryHint);
            default -> extractFromSmartPaste(query, rawText, categoryHint);
        };
    }

    private Map<String, Object> buildCategoryTemplateResult(String categoryHint) {
        String cat = inferCategory(categoryHint, "", categoryHint);
        Optional<ProductCategory> dbCat = categoryRepository.findById(cat);

        List<String> specKeys = List.of();
        List<Map<String, Object>> boxItems = new ArrayList<>();

        if (dbCat.isPresent()) {
            try {
                if (dbCat.get().getSpecBlueprint() != null) {
                    specKeys = objectMapper.readValue(dbCat.get().getSpecBlueprint(), new TypeReference<>() {});
                }
            } catch (Exception ignored) {}
            try {
                if (dbCat.get().getBoxBlueprint() != null) {
                    boxItems = objectMapper.readValue(dbCat.get().getBoxBlueprint(), new TypeReference<>() {});
                }
            } catch (Exception ignored) {}
        }

        if (boxItems.isEmpty()) {
            boxItems = defaultFreshBoxItemsForCategory(cat);
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("source", "CATEGORY_TEMPLATE");
        result.put("category", cat);
        result.put("needs_variant_selection", false);
        result.put("variants", List.of());
        result.put("spec_blueprint", specKeys);
        result.put("fresh_box_items", boxItems);
        return result;
    }

    /**
     * Parses HighOnTek MASTER_PRODUCT_TEMPLATE.md OR exported product_verification.md sheets cleanly.
     */
    private Map<String, Object> extractFromMarkdown(String mdText, String categoryHint) {
        if (mdText.isBlank()) {
            throw new IllegalArgumentException("Upload or paste Markdown (.md) content to import.");
        }

        String title = "";
        String brand = "";
        String mdCategory = "";
        String sku = "";
        String serial = "";
        String conditionGrade = "";
        String conditionLabel = "";
        String stressTestBadge = "";
        String billType = "";
        String packagingType = "";
        String warrantyInfo = "";
        Integer msrp = null;
        Integer askingPrice = null;
        Integer minPrice = null;

        StringBuilder descBuilder = new StringBuilder();
        StringBuilder wearBuilder = new StringBuilder();
        Map<String, String> specs = new LinkedHashMap<>();
        List<String> images = new ArrayList<>();
        List<String> benchmarkImages = new ArrayList<>();
        List<String> macroPhotos = new ArrayList<>();
        List<Map<String, Object>> boxChecklist = new ArrayList<>();
        List<Map<String, Object>> variants = new ArrayList<>();

        String section = "";

        for (String rawLine : mdText.split("\\r?\\n")) {
            String line = rawLine.trim();
            if (line.startsWith("# ") && !line.startsWith("## ") && title.isBlank()) {
                title = line.substring(2).trim();
                continue;
            }
            if (line.startsWith("## ")) {
                section = line.substring(3).trim().toLowerCase(Locale.ROOT);
                continue;
            }
            if (line.startsWith(">")) {
                continue; // skip template helper callouts
            }

            // Bullet metadata: - **Key:** Value
            Matcher bulletM = Pattern.compile("^-\\s*\\*\\*(.+?):?\\*\\*:?\\s*(.+)$").matcher(line);
            if (bulletM.matches() && (section.isBlank() || section.contains("meta") || section.contains("overview"))) {
                String k = bulletM.group(1).trim().toLowerCase(Locale.ROOT);
                String v = bulletM.group(2).trim();
                if (v.isBlank() || v.equalsIgnoreCase("N/A") || v.equals("—")) continue;
                switch (k) {
                    case "brand" -> brand = v;
                    case "category" -> mdCategory = v;
                    case "sku" -> sku = v;
                    case "serial", "serial number" -> serial = v;
                    case "condition", "condition grade" -> conditionGrade = v.toUpperCase(Locale.ROOT);
                    case "condition label" -> conditionLabel = v;
                    case "stress test", "stress test badge" -> stressTestBadge = v;
                    case "price", "msrp" -> msrp = inferNumericPrice(v);
                    case "asking price", "asking" -> askingPrice = inferNumericPrice(v);
                    case "min price", "floor price", "minimum price" -> minPrice = inferNumericPrice(v);
                    case "bill", "bill type" -> billType = v.toUpperCase(Locale.ROOT);
                    case "packaging", "packaging type", "box" -> packagingType = v.toUpperCase(Locale.ROOT);
                    case "warranty", "warranty info" -> warrantyInfo = v;
                    default -> {}
                }
                continue;
            }

            if (section.contains("description") || section.contains("overview")) {
                if (!line.isBlank() && !line.equals("_No description extracted._")) {
                    if (!descBuilder.isEmpty()) descBuilder.append(" ");
                    descBuilder.append(line);
                }
                continue;
            }

            if (section.contains("wear")) {
                if (!line.isBlank()) {
                    if (!wearBuilder.isEmpty()) wearBuilder.append(" ");
                    wearBuilder.append(line);
                }
                continue;
            }

            if (section.contains("checklist") || section.contains("box item")) {
                Matcher checkM = Pattern.compile("^-\\s*\\[([xX\\s])\\]\\s*(.+)$").matcher(line);
                if (checkM.matches()) {
                    boolean present = checkM.group(1).equalsIgnoreCase("x");
                    String label = checkM.group(2).trim();
                    if (!label.isBlank()) {
                        Map<String, Object> itemMap = new LinkedHashMap<>();
                        itemMap.put("name", label);
                        itemMap.put("present", present);
                        boxChecklist.add(itemMap);
                    }
                } else if (line.startsWith("- ")) {
                    String label = line.substring(2).trim();
                    if (!label.isBlank()) {
                        Map<String, Object> itemMap = new LinkedHashMap<>();
                        itemMap.put("name", label);
                        itemMap.put("present", true);
                        boxChecklist.add(itemMap);
                    }
                }
                continue;
            }

            if (section.contains("spec") && line.startsWith("|") && line.endsWith("|")) {
                String[] cols = Arrays.stream(line.split("\\|"))
                        .map(String::trim)
                        .filter(s -> !s.isBlank())
                        .toArray(String[]::new);
                if (cols.length >= 2 && !cols[0].matches("[-:]+") && !cols[0].equalsIgnoreCase("Attribute") && !cols[0].equalsIgnoreCase("_None extracted_")) {
                    specs.putIfAbsent(normalizeSpecKey(cols[0]), cols[1]);
                }
                continue;
            }

            if (section.contains("variant") && line.startsWith("|") && line.endsWith("|")) {
                String[] cols = Arrays.stream(line.split("\\|"))
                        .map(String::trim)
                        .filter(s -> !s.isBlank())
                        .toArray(String[]::new);
                if (cols.length >= 4 && !cols[0].matches("[-:]+") && !cols[0].equalsIgnoreCase("SKU")) {
                    Map<String, Object> v = new LinkedHashMap<>();
                    v.put("sku", cols[0].equals("—") ? "" : cols[0]);
                    String colLabel = cols[1].equals("—") ? "" : cols[1];
                    String szLabel = cols[2].equals("—") ? "" : cols[2];
                    String combined = String.join(" ", List.of(title, colLabel, szLabel)).trim();
                    v.put("title", combined);
                    v.put("distinction", String.join(" • ", List.of(colLabel, szLabel).stream().filter(s -> !s.isBlank()).toList()));
                    v.put("estimated_msrp_inr", inferNumericPrice(cols[3]));
                    variants.add(v);
                }
                continue;
            }

            if (section.contains("benchmark")) {
                extractImageUrlFromLine(line).ifPresent(benchmarkImages::add);
                continue;
            }
            if (section.contains("macro")) {
                extractImageUrlFromLine(line).ifPresent(macroPhotos::add);
                continue;
            }
            if (section.contains("photo") || section.contains("image")) {
                extractImageUrlFromLine(line).ifPresent(images::add);
            }
        }

        String desc = descBuilder.toString().trim();
        String effectiveCatHint = !mdCategory.isBlank() ? mdCategory : categoryHint;
        String cat = inferCategory(title, String.join(" ", specs.keySet()) + " " + desc, effectiveCatHint);
        if (brand.isBlank()) brand = inferBrand(title);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("source", "MARKDOWN_IMPORT");
        res.put("title", title);
        res.put("brand", brand);
        res.put("category", cat);
        if (!sku.isBlank()) res.put("sku", sku);
        if (!serial.isBlank()) res.put("serial_number", serial);
        if (!conditionGrade.isBlank()) res.put("condition_grade", conditionGrade);
        if (!conditionLabel.isBlank()) res.put("condition_label", conditionLabel);
        if (!stressTestBadge.isBlank()) res.put("stress_test_badge", stressTestBadge);
        if (!billType.isBlank()) res.put("bill_type", billType);
        if (!packagingType.isBlank()) res.put("packaging_type", packagingType);
        if (!warrantyInfo.isBlank()) res.put("warranty_info", warrantyInfo);
        res.put("description", desc);
        if (!wearBuilder.isEmpty()) res.put("wear_notes", wearBuilder.toString().trim());
        if (msrp != null) res.put("estimated_msrp_inr", msrp);
        if (askingPrice != null) res.put("asking_price", askingPrice);
        if (minPrice != null) res.put("min_price", minPrice);
        res.put("specs", specs);
        res.put("images", images);
        if (!images.isEmpty()) res.put("thumbnail", images.get(0));
        res.put("benchmark_images", benchmarkImages);
        res.put("macro_photos", macroPhotos);
        res.put("variants", variants);
        res.put("needs_variant_selection", false);
        res.put("fresh_box_items", boxChecklist.isEmpty() ? defaultFreshBoxItemsForCategory(cat) : boxChecklist);
        return res;
    }

    /**
     * Parses HighOnTek JSON product payloads or external product_data.json scraper output.
     */
    @SuppressWarnings("unchecked")
    private Map<String, Object> extractFromJsonImport(String jsonText, String categoryHint) {
        if (jsonText.isBlank()) {
            throw new IllegalArgumentException("Upload or paste valid JSON content to import.");
        }
        try {
            Object parsed = objectMapper.readValue(jsonText, Object.class);
            Map<String, Object> obj;
            if (parsed instanceof List<?> list) {
                if (list.isEmpty() || !(list.get(0) instanceof Map<?, ?> first)) {
                    throw new IllegalArgumentException("JSON array is empty or contains non-object entries.");
                }
                obj = (Map<String, Object>) first;
            } else if (parsed instanceof Map<?, ?> map) {
                obj = (Map<String, Object>) map;
            } else {
                throw new IllegalArgumentException("JSON root must be a product object or array.");
            }

            String title = firstNonBlank(str(obj.get("title")), str(obj.get("name")), str(obj.get("product_name")));
            String brand = str(obj.get("brand"));
            String rawCat = firstNonBlank(str(obj.get("category")), categoryHint);
            String desc = str(obj.get("description"));

            Map<String, String> specs = new LinkedHashMap<>();
            Object rawSpecs = obj.get("specs") != null ? obj.get("specs") : obj.get("specifications");
            if (rawSpecs instanceof Map<?, ?> specMap) {
                specMap.forEach((k, v) -> {
                    if (k != null && v != null && !String.valueOf(v).isBlank()) {
                        specs.put(normalizeSpecKey(String.valueOf(k)), String.valueOf(v));
                    }
                });
            }

            List<String> images = extractStringUrls(obj.get("images") != null ? obj.get("images") : obj.get("image_urls"));
            String thumb = firstNonBlank(str(obj.get("thumbnail")), str(obj.get("primary_image")));
            if (!thumb.isBlank() && !images.contains(thumb)) {
                images.add(0, thumb);
            }
            List<String> benchmarkImages = extractStringUrls(obj.get("benchmark_images"));
            List<String> macroPhotos = extractStringUrls(obj.get("macro_photos"));

            String cat = inferCategory(title, String.join(" ", specs.keySet()) + " " + desc, rawCat);
            if (brand.isBlank()) brand = inferBrand(title);

            Integer msrp = obj.get("estimated_msrp_inr") instanceof Number n ? n.intValue()
                    : obj.get("msrp") instanceof Number n2 ? n2.intValue()
                    : inferNumericPrice(str(obj.get("price")));
            Integer asking = obj.get("asking_price") instanceof Number n ? n.intValue() : null;
            Integer minP = obj.get("min_price") instanceof Number n ? n.intValue() : null;

            Map<String, Object> res = new LinkedHashMap<>();
            res.put("source", "JSON_IMPORT");
            res.put("title", title);
            res.put("brand", brand);
            res.put("category", cat);
            if (!str(obj.get("sku")).isBlank()) res.put("sku", str(obj.get("sku")));
            if (!str(obj.get("serial_number")).isBlank()) res.put("serial_number", str(obj.get("serial_number")));
            if (!str(obj.get("condition_grade")).isBlank()) res.put("condition_grade", str(obj.get("condition_grade")).toUpperCase(Locale.ROOT));
            if (!str(obj.get("condition_label")).isBlank()) res.put("condition_label", str(obj.get("condition_label")));
            if (!str(obj.get("stress_test_badge")).isBlank()) res.put("stress_test_badge", str(obj.get("stress_test_badge")));
            if (!str(obj.get("bill_type")).isBlank()) res.put("bill_type", str(obj.get("bill_type")).toUpperCase(Locale.ROOT));
            if (!str(obj.get("packaging_type")).isBlank()) res.put("packaging_type", str(obj.get("packaging_type")).toUpperCase(Locale.ROOT));
            if (!str(obj.get("warranty_info")).isBlank()) res.put("warranty_info", str(obj.get("warranty_info")));
            res.put("description", desc);
            if (!str(obj.get("wear_notes")).isBlank()) res.put("wear_notes", str(obj.get("wear_notes")));
            if (msrp != null) res.put("estimated_msrp_inr", msrp);
            if (asking != null) res.put("asking_price", asking);
            if (minP != null) res.put("min_price", minP);
            res.put("specs", specs);
            res.put("images", images);
            if (!images.isEmpty()) res.put("thumbnail", !thumb.isBlank() ? thumb : images.get(0));
            res.put("benchmark_images", benchmarkImages);
            res.put("macro_photos", macroPhotos);

            Object boxObj = obj.get("box_checklist") != null ? obj.get("box_checklist") : obj.get("fresh_box_items");
            if (boxObj instanceof List<?> bl && !bl.isEmpty()) {
                res.put("fresh_box_items", bl);
            } else {
                res.put("fresh_box_items", defaultFreshBoxItemsForCategory(cat));
            }
            Object vars = obj.get("variants");
            res.put("variants", vars instanceof List<?> vl ? vl : List.of());
            res.put("needs_variant_selection", false);
            return res;
        } catch (IllegalArgumentException iae) {
            throw iae;
        } catch (Exception e) {
            throw new IllegalArgumentException("Failed to parse JSON product payload: " + e.getMessage());
        }
    }

    private Optional<String> extractImageUrlFromLine(String line) {
        if (line == null || line.isBlank()) return Optional.empty();
        Matcher mdImg = Pattern.compile("!\\[[^\\]]*\\]\\(([^\\)\\s]+)\\)").matcher(line);
        if (mdImg.find()) return Optional.of(mdImg.group(1).trim());
        Matcher urlM = Pattern.compile("((?:https?://|/uploads/)[^\\s\\)>\"']+)").matcher(line);
        if (urlM.find()) return Optional.of(urlM.group(1).trim());
        return Optional.empty();
    }

    private List<String> extractStringUrls(Object raw) {
        List<String> out = new ArrayList<>();
        if (raw instanceof List<?> list) {
            for (Object item : list) {
                if (item != null) {
                    String s = String.valueOf(item).trim();
                    if (!s.isBlank() && !out.contains(s)) out.add(s);
                }
            }
        }
        return out;
    }

    private String firstNonBlank(String... candidates) {
        for (String c : candidates) {
            if (c != null && !c.isBlank()) return c;
        }
        return "";
    }

    private Map<String, Object> extractFromSmartPaste(String query, String rawText, String categoryHint) {
        if (rawText.isBlank() && query.isBlank()) {
            throw new IllegalArgumentException("Paste product specification text or enter a product title.");
        }

        List<String> cleanLines = new ArrayList<>();
        if (!rawText.isBlank()) {
            for (String raw : rawText.split("\\r?\\n")) {
                String trimmed = raw.replace('\u00A0', ' ').trim();
                if (trimmed.isBlank()) continue;
                String lower = trimmed.toLowerCase(Locale.ROOT);
                if (isNoiseLine(lower)) continue;
                cleanLines.add(trimmed);
            }
        }

        Map<String, String> specs = new LinkedHashMap<>();
        List<Map<String, Object>> parsedBoxItems = new ArrayList<>();
        String extractedTitle = query.trim();
        String extractedBrand = "";
        Integer extractedMsrp = null;

        List<String> unpairedLines = new ArrayList<>();
        for (String line : cleanLines) {
            String stripped = line.replaceAll("^[•\\-*►▪✓✔]+\\s*", "").trim();
            if (stripped.isBlank()) continue;

            if (stripped.startsWith("|") && stripped.endsWith("|")) {
                String[] cols = Arrays.stream(stripped.split("\\|"))
                        .map(String::trim)
                        .filter(s -> !s.isBlank() && !s.matches("[-:]+"))
                        .toArray(String[]::new);
                if (cols.length >= 2 && isValidSpecPair(cols[0], cols[1])) {
                    putParsedSpec(specs, parsedBoxItems, cols[0], cols[1]);
                    continue;
                }
            }

            if (stripped.contains("\t") || stripped.matches("^[^:]{2,45}\\s{3,}.+$")) {
                String[] parts = stripped.contains("\t")
                        ? stripped.split("\\t+", 2)
                        : stripped.split("\\s{3,}", 2);
                if (parts.length == 2 && isValidSpecPair(parts[0].trim(), parts[1].trim())) {
                    putParsedSpec(specs, parsedBoxItems, parts[0].trim(), parts[1].trim());
                    continue;
                }
            }

            int colonIdx = stripped.indexOf(':');
            if (colonIdx > 1 && colonIdx < 48 && !stripped.substring(0, colonIdx).toLowerCase(Locale.ROOT).startsWith("http")) {
                String k = stripped.substring(0, colonIdx).trim();
                String v = stripped.substring(colonIdx + 1).trim();
                if (isValidSpecPair(k, v)) {
                    putParsedSpec(specs, parsedBoxItems, k, v);
                    continue;
                }
            }

            int dashIdx = stripped.indexOf(" - ");
            if (dashIdx > 1 && dashIdx < 40) {
                String k = stripped.substring(0, dashIdx).trim();
                String v = stripped.substring(dashIdx + 3).trim();
                if (isValidSpecPair(k, v) && (isKnownSpecLabel(k) || k.split("\\s+").length <= 3)) {
                    putParsedSpec(specs, parsedBoxItems, k, v);
                    continue;
                }
            }

            unpairedLines.add(stripped);
        }

        for (int i = 0; i < unpairedLines.size() - 1; i++) {
            String candidateKey = unpairedLines.get(i).replaceAll(":$", "").trim();
            String candidateVal = unpairedLines.get(i + 1).trim();

            if (isLikelyTwoLineKey(candidateKey) && !isLikelyTwoLineKey(candidateVal) && isValidSpecPair(candidateKey, candidateVal)) {
                putParsedSpec(specs, parsedBoxItems, candidateKey, candidateVal);
                i++;
            }
        }

        if (specs.containsKey("brand")) extractedBrand = specs.get("brand");
        else if (specs.containsKey("manufacturer")) extractedBrand = specs.get("manufacturer");

        if (extractedTitle.isBlank()) {
            if (specs.containsKey("model_name")) extractedTitle = specs.get("model_name");
            else if (specs.containsKey("product_name")) extractedTitle = specs.get("product_name");
            else if (specs.containsKey("model")) extractedTitle = specs.get("model");
            else extractedTitle = pickLikelyTitleLine(cleanLines);
        }

        if (specs.containsKey("mrp") || specs.containsKey("price")) {
            String pVal = specs.getOrDefault("mrp", specs.getOrDefault("price", ""));
            extractedMsrp = inferInrPrice(pVal);
            specs.remove("price");
        }
        if (extractedMsrp == null) {
            extractedMsrp = inferInrPrice(rawText);
        }

        specs.remove("brand");
        specs.remove("manufacturer");
        specs.remove("mrp");

        String cat = inferCategory(extractedTitle, String.join(" ", specs.keySet()) + " " + rawText, categoryHint);
        if (extractedBrand.isBlank()) {
            extractedBrand = inferBrand(!extractedTitle.isBlank() ? extractedTitle : rawText);
        }

        if (specs.size() < 2 && !rawText.isBlank()) {
            extractStrictVerbatimPatterns(rawText, cat, specs);
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("source", "SMART_PASTE");
        res.put("title", extractedTitle);
        res.put("brand", extractedBrand);
        res.put("category", cat);
        res.put("needs_variant_selection", false);
        res.put("variants", List.of());
        res.put("specs", specs);
        res.put("parsed_count", specs.size());
        res.put("fresh_box_items", parsedBoxItems);
        if (extractedMsrp != null) res.put("estimated_msrp_inr", extractedMsrp);
        if (specs.isEmpty()) {
            res.put("warning", "Could not detect structured 'Key: Value' or table spec pairs in the pasted text.");
        }
        return res;
    }

    private Map<String, Object> extractFromUrl(String url, String categoryHint) {
        if (url.isBlank()) {
            throw new IllegalArgumentException("Please enter a valid http/https product specification URL.");
        }
        try {
            URI uri = URI.create(url.trim());
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.ROOT) : "";
            if (!scheme.equals("http") && !scheme.equals("https")) {
                throw new IllegalArgumentException("Only http and https URLs are supported.");
            }
            String host = uri.getHost();
            if (host == null || host.isBlank()) {
                throw new IllegalArgumentException("Invalid URL hostname.");
            }
            InetAddress addr = InetAddress.getByName(host);
            if (addr.isLoopbackAddress() || addr.isSiteLocalAddress() || addr.isAnyLocalAddress() || addr.isLinkLocalAddress()) {
                throw new IllegalArgumentException("Private or local network URLs are not permitted.");
            }

            Document doc = Jsoup.connect(uri.toString())
                    .userAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")
                    .referrer("https://www.google.com/")
                    .timeout(10000)
                    .followRedirects(true)
                    .get();

            String title = attrOrText(doc.selectFirst("meta[property=og:title]"), "content");
            if (title.isBlank()) {
                Element h1 = doc.selectFirst("h1");
                title = h1 != null ? h1.text().trim() : doc.title().trim();
            }
            title = cleanSiteTitleSuffix(title);

            String ogImage = attrOrText(doc.selectFirst("meta[property=og:image]"), "content");
            String description = attrOrText(doc.selectFirst("meta[property=og:description]"), "content");

            String brand = "";
            Integer msrp = null;
            Map<String, String> specs = new LinkedHashMap<>();
            List<Map<String, Object>> boxItems = new ArrayList<>();

            Elements jsonLdScripts = doc.select("script[type=application/ld+json]");
            for (Element script : jsonLdScripts) {
                try {
                    JsonNode root = objectMapper.readTree(script.data());
                    List<JsonNode> nodes = new ArrayList<>();
                    if (root.isArray()) root.forEach(nodes::add);
                    else nodes.add(root);

                    for (int idx = 0; idx < nodes.size(); idx++) {
                        JsonNode node = nodes.get(idx);
                        if (node.has("@graph") && node.get("@graph").isArray()) {
                            node.get("@graph").forEach(nodes::add);
                        }
                        String type = node.path("@type").asText("");
                        if (type.toLowerCase(Locale.ROOT).contains("product")) {
                            String schemaName = node.path("name").asText("").trim();
                            if (!schemaName.isBlank() && (title.isBlank() || schemaName.length() < title.length())) {
                                title = cleanSiteTitleSuffix(schemaName);
                            }
                            if (node.has("brand")) {
                                JsonNode b = node.get("brand");
                                brand = (b.isObject() ? b.path("name").asText("") : b.asText("")).trim();
                            }
                            if (description.isBlank() && node.has("description")) {
                                description = node.path("description").asText("").trim();
                            }
                            if (node.has("additionalProperty") && node.get("additionalProperty").isArray()) {
                                for (JsonNode prop : node.get("additionalProperty")) {
                                    String pk = prop.path("name").asText("").trim();
                                    String pv = prop.path("value").asText("").trim();
                                    if (isValidSpecPair(pk, pv)) putParsedSpec(specs, boxItems, pk, pv);
                                }
                            }
                            if (node.has("offers")) {
                                JsonNode offers = node.get("offers");
                                JsonNode firstOffer = offers.isArray() && offers.size() > 0 ? offers.get(0) : offers;
                                String pStr = firstOffer.path("price").asText("");
                                if (!pStr.isBlank()) {
                                    double p = Double.parseDouble(pStr.replaceAll("[^0-9.]", ""));
                                    String currency = firstOffer.path("priceCurrency").asText("INR");
                                    if ("USD".equalsIgnoreCase(currency)) msrp = (int) Math.round(p * 86);
                                    else if ("INR".equalsIgnoreCase(currency)) msrp = (int) Math.round(p);
                                }
                            }
                        }
                    }
                } catch (Exception ignored) {}
            }

            doc.select("nav, header, footer, aside, script, style, noscript, form, button, [class*=cookie], [class*=review], [class*=comment], [class*=footer], [class*=nav], [class*=cart]").remove();

            Elements specTables = doc.select("[id*=spec] table, [class*=spec] table, [id*=tech] table, [class*=tech] table, table");
            for (Element table : specTables) {
                if (specs.size() >= 18) break;
                for (Element tr : table.select("tr")) {
                    Elements ths = tr.select("th");
                    Elements tds = tr.select("td");
                    String k = null;
                    String v = null;
                    if (!ths.isEmpty() && !tds.isEmpty()) {
                        k = ths.first().text().trim();
                        v = tds.first().text().trim();
                    } else if (tds.size() >= 2) {
                        k = tds.get(0).text().trim();
                        v = tds.get(1).text().trim();
                    }
                    if (k != null && v != null && isValidSpecPair(k, v) && !isNoiseLine(k.toLowerCase(Locale.ROOT) + " " + v.toLowerCase(Locale.ROOT))) {
                        putParsedSpec(specs, boxItems, k, v);
                        if (specs.size() >= 18) break;
                    }
                }
            }

            if (brand.isBlank() && specs.containsKey("brand")) brand = specs.get("brand");
            if (brand.isBlank() && specs.containsKey("manufacturer")) brand = specs.get("manufacturer");
            specs.remove("brand");
            specs.remove("manufacturer");

            String cat = inferCategory(title, String.join(" ", specs.keySet()) + " " + description, categoryHint);
            if (brand.isBlank()) brand = inferBrand(!title.isBlank() ? title : description);

            Map<String, Object> res = new LinkedHashMap<>();
            res.put("source", "URL_JSOUP");
            res.put("title", title);
            res.put("brand", brand);
            res.put("category", cat);
            res.put("description", description);
            res.put("og_image", ogImage);
            if (msrp != null) res.put("estimated_msrp_inr", msrp);
            res.put("needs_variant_selection", false);
            res.put("variants", List.of());
            res.put("specs", specs);
            res.put("fresh_box_items", boxItems);
            return res;
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            log.warn("URL extraction blocked or failed for {}: {}", url, e.getMessage());
            throw new IllegalStateException(
                    "Could not fetch that URL directly. Use the standalone Product Scraper app (or Smart Paste / Markdown Import)."
            );
        }
    }

    private Map<String, Object> extractWithGemini(String query, String rawText, String selectedVariant, String categoryHint) {
        String apiKey = resolveGeminiKey();
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException(
                    "Gemini API key is not configured. Add it in Admin HQ → Settings → Platform Settings (or set GEMINI_API_KEY env var)."
            );
        }
        String effectiveSubject = !selectedVariant.isBlank() ? selectedVariant : query;
        if (effectiveSubject.isBlank() && rawText.isBlank()) {
            throw new IllegalArgumentException("Enter a product name or pasted specs for Gemini Auto-Fill.");
        }

        String model = settingRepository.findById("gemini_model")
                .map(s -> s.getValue())
                .filter(v -> v != null && !v.isBlank())
                .orElse("gemini-2.5-flash");

        List<String> catSlugs = categoryRepository.findAll().stream().map(ProductCategory::getSlug).toList();
        String allowedCats = catSlugs.isEmpty() ? "GPU, CPU, MOUSE, KEYBOARD" : String.join(", ", catSlugs);
        boolean choosingVariant = !selectedVariant.isBlank();

        String prompt = """
                You are a precision PC hardware & peripheral catalog specialist for HighOnTek.
                Subject query: "%s"
                Optional category hint: "%s"
                Optional pasted text to normalize: "%s"
                Variant already chosen by admin: %s

                Known categories: [%s].

                Return ONLY a valid JSON object (no markdown fences) matching this schema:
                {
                  "title": "Exact retail model name",
                  "brand": "Manufacturer/brand",
                  "category": "MATCHING_CATEGORY_SLUG",
                  "description": "Concise 2-sentence product overview for buyers",
                  "estimated_msrp_inr": 65000,
                  "needs_variant_selection": %s,
                  "variants": [
                    {
                      "title": "Exact variant title",
                      "brand": "ASUS",
                      "category": "GPU",
                      "distinction": "Edition / capacity / color",
                      "estimated_msrp_inr": 68500
                    }
                  ],
                  "specs": {
                    "snake_case_spec_key": "accurate value"
                  },
                  "fresh_box_items": [
                    {
                      "name": "Factory retail box cable, adapter, dongle, bracket, or manual",
                      "category": "CONNECTOR | CABLE | TOOL_CASING | ACCESSORY | DOCUMENTATION",
                      "typical": true
                    }
                  ]
                }

                CRITICAL RULES:
                1. NEVER fabricate fake bench temperatures or stress-test metrics.
                2. If Variant already chosen is false AND query is generic, set "needs_variant_selection": true and list 3-6 real variants.
                3. Include realistic factory box items in "fresh_box_items".
                """.formatted(
                escapeJsonText(effectiveSubject),
                escapeJsonText(categoryHint),
                escapeJsonText(rawText),
                choosingVariant ? "true" : "false",
                allowedCats,
                choosingVariant ? "false" : "true_if_generic_else_false"
        );

        try {
            Map<String, Object> bodyMap = Map.of(
                    "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                    "generationConfig", Map.of("temperature", 0.15, "responseMimeType", "application/json")
            );
            String bodyJson = objectMapper.writeValueAsString(bodyMap);

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + apiKey.trim()))
                    .timeout(Duration.ofSeconds(25))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(bodyJson))
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new IllegalStateException("Gemini API returned HTTP " + resp.statusCode() + ". Verify your key/quota in Settings.");
            }

            JsonNode root = objectMapper.readTree(resp.body());
            String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
            text = text.replaceAll("^```json\\s*", "").replaceAll("^```\\s*", "").replaceAll("\\s*```$", "").trim();
            Map<String, Object> parsed = objectMapper.readValue(text, new TypeReference<>() {});

            String cat = inferCategory(str(parsed.get("title")), str(parsed.get("category")), str(parsed.get("category")));
            parsed.put("category", cat);
            parsed.put("source", "GEMINI_AI");
            parsed.putIfAbsent("variants", List.of());
            parsed.putIfAbsent("fresh_box_items", defaultFreshBoxItemsForCategory(cat));
            return parsed;
        } catch (IllegalStateException | IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            log.error("Gemini autofill failure", e);
            throw new IllegalStateException("Gemini autofill failed: " + e.getMessage());
        }
    }

    private String resolveGeminiKey() {
        Optional<String> fromDb = settingRepository.findById("gemini_api_key")
                .map(s -> s.getValue())
                .filter(v -> v != null && !v.isBlank());
        if (fromDb.isPresent()) return fromDb.get();
        String env = System.getenv("GEMINI_API_KEY");
        return env != null ? env.trim() : "";
    }

    private boolean isNoiseLine(String lower) {
        if (lower.length() <= 1) return true;
        for (String n : NOISE_FRAGMENTS) if (lower.contains(n)) return true;
        return false;
    }

    private boolean isLikelyTwoLineKey(String line) {
        if (line.isBlank() || line.length() > 45 || line.length() < 2) return false;
        if (isKnownSpecLabel(line)) return true;
        String[] words = line.split("\\s+");
        return words.length <= 4 && !line.matches(".*\\d.*") && Character.isUpperCase(line.charAt(0));
    }

    private boolean isKnownSpecLabel(String key) {
        return KNOWN_SPEC_LABELS.contains(key.toLowerCase(Locale.ROOT).replaceAll("[:*]+$", "").trim());
    }

    private boolean isValidSpecPair(String key, String val) {
        if (key == null || val == null) return false;
        String k = key.trim();
        String v = val.trim();
        if (k.length() < 2 || k.length() > 50 || v.isBlank() || v.length() > 160) return false;
        if (k.startsWith("http") || v.startsWith("http://") || v.startsWith("https://")) return false;
        if (isNoiseLine(k.toLowerCase(Locale.ROOT)) || isNoiseLine(v.toLowerCase(Locale.ROOT))) return false;
        return k.split("\\s+").length <= 6;
    }

    private void putParsedSpec(Map<String, String> specs, List<Map<String, Object>> boxItems, String rawKey, String rawVal) {
        String normKey = normalizeSpecKey(rawKey);
        if (normKey.isBlank()) return;
        if (normKey.equals("package_contents") || normKey.equals("in_the_box") || normKey.equals("included_components") || normKey.equals("accessories")) {
            for (String p : rawVal.split("[,;/]")) {
                String clean = p.trim();
                if (!clean.isBlank() && clean.length() <= 80) boxItems.add(boxItem(clean, inferBoxCategory(clean)));
            }
            return;
        }
        specs.putIfAbsent(normKey, rawVal.replaceAll("\\s+", " ").trim());
    }

    private String inferBoxCategory(String itemName) {
        String lower = itemName.toLowerCase(Locale.ROOT);
        if (lower.contains("cable") || lower.contains("cord") || lower.contains("hdmi") || lower.contains("displayport")) return "CABLE";
        if (lower.contains("adapter") || lower.contains("connector") || lower.contains("dongle") || lower.contains("antenna")) return "CONNECTOR";
        if (lower.contains("bracket") || lower.contains("screw") || lower.contains("case") || lower.contains("pouch") || lower.contains("stand") || lower.contains("shield")) return "TOOL_CASING";
        if (lower.contains("manual") || lower.contains("guide") || lower.contains("warranty") || lower.contains("sticker")) return "DOCUMENTATION";
        return "ACCESSORY";
    }

    private void extractStrictVerbatimPatterns(String text, String cat, Map<String, String> specs) {
        Matcher vram = Pattern.compile("(\\d+\\s?GB\\s+(?:GDDR6X|GDDR6|GDDR7|GDDR5|HBM2E?))", Pattern.CASE_INSENSITIVE).matcher(text);
        if (vram.find()) specs.putIfAbsent("vram", vram.group(1).replaceAll("\\s+", " ").toUpperCase(Locale.ROOT));

        if ("MONITOR".equals(cat)) {
            Matcher res = Pattern.compile("(\\d{3,4}\\s?[x×]\\s?\\d{3,4})").matcher(text);
            if (res.find()) specs.putIfAbsent("resolution", res.group(1).replace(" ", ""));
            Matcher hz = Pattern.compile("(\\d{2,3}\\s?Hz)", Pattern.CASE_INSENSITIVE).matcher(text);
            if (hz.find()) specs.putIfAbsent("refresh_rate", hz.group(1).toUpperCase(Locale.ROOT));
        }
        if ("PSU".equals(cat)) {
            Matcher wattage = Pattern.compile("(\\d{3,4}\\s?W)(?:\\s+(?:80\\+|ATX|PSU))?", Pattern.CASE_INSENSITIVE).matcher(text);
            if (wattage.find()) specs.putIfAbsent("wattage", wattage.group(1).toUpperCase(Locale.ROOT));
        }
        if ("STORAGE".equals(cat)) {
            Matcher storageCap = Pattern.compile("(\\d+\\s?(?:TB|GB))\\s+(?:NVMe|M\\.2|SSD|PCIe)", Pattern.CASE_INSENSITIVE).matcher(text);
            if (storageCap.find()) specs.putIfAbsent("capacity", storageCap.group(1).toUpperCase(Locale.ROOT));
        }
    }

    private String pickLikelyTitleLine(List<String> lines) {
        for (String l : lines) {
            if (!l.contains(":") && !l.contains("\t") && l.length() >= 8 && l.length() <= 110 && !isLikelyTwoLineKey(l)) {
                return l;
            }
        }
        return "";
    }

    private String cleanSiteTitleSuffix(String title) {
        if (title == null) return "";
        return title.replaceAll("\\s*[|\\-–—:]\\s*(Amazon\\.?in|Flipkart|MDComputers|Vedant|PrimeABGB|TechPowerUp|Buy Online.*)$", "").trim();
    }

    public List<Map<String, Object>> defaultFreshBoxItemsForCategory(String cat) {
        Optional<ProductCategory> dbCat = categoryRepository.findById(cat);
        if (dbCat.isPresent() && dbCat.get().getBoxBlueprint() != null) {
            try {
                List<Map<String, Object>> list = objectMapper.readValue(dbCat.get().getBoxBlueprint(), new TypeReference<>() {});
                if (!list.isEmpty()) return list;
            } catch (Exception ignored) {}
        }
        return List.of(
                boxItem("Mounting / Connection Cables", "CABLE"),
                boxItem("Protective Sleeve / Case", "TOOL_CASING"),
                boxItem("Documentation", "DOCUMENTATION")
        );
    }

    private Map<String, Object> boxItem(String name, String category) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", name);
        m.put("category", category);
        m.put("typical", true);
        return m;
    }

    private String inferCategory(String title, String body, String categoryHint) {
        if (categoryHint != null && !categoryHint.isBlank()) {
            String direct = categoryHint.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_");
            if (categoryRepository.existsById(direct)) return direct;
            String matched = matchCategoryText(categoryHint);
            if (matched != null) return matched;
        }
        String fromTitle = matchCategoryText(title);
        if (fromTitle != null) return fromTitle;
        String fromBody = matchCategoryText(body);
        return fromBody != null ? fromBody : "GPU";
    }

    private String matchCategoryText(String text) {
        if (text == null || text.isBlank()) return null;
        String t = text.toLowerCase(Locale.ROOT);
        if (t.matches("^gpu$") || t.matches(".*\\b(rtx|gtx|radeon|rx\\s?\\d|geforce|arc\\s?a\\d|graphics card|gddr\\d)\\b.*")) return "GPU";
        if (t.matches("^cpu$") || t.matches(".*\\b(ryzen|core i[3579]|core ultra|threadripper|xeon|processor)\\b.*")) return "CPU";
        if (t.matches("^motherboard$") || t.matches(".*\\b(motherboard|mainboard|x670|x870|b650|b850|z790|z890|b760)\\b.*")) return "MOTHERBOARD";
        if (t.matches("^ram$") || t.matches(".*\\b(ddr4|ddr5|cl30|cl32|trident z|vengeance|memory kit|dimm)\\b.*")) return "RAM";
        if (t.matches("^storage$") || t.matches(".*\\b(nvme|ssd|solid state|990 pro|sn850x|kc3000|hard drive)\\b.*")) return "STORAGE";
        if (t.matches("^monitor$") || t.matches(".*\\b(monitor|ultragear|odyssey|gaming display|oled display)\\b.*")) return "MONITOR";
        if (t.matches("^psu$") || t.matches(".*\\b(power supply|psu|80\\+ gold|80\\+ platinum|80 plus|sfx|rm\\d{3,4})\\b.*")) return "PSU";
        if (t.matches("^mouse$") || t.matches(".*\\b(gaming mouse|wireless mouse|superlight|deathadder|viper|zowie|pulsar|lamzu)\\b.*")) return "MOUSE";
        if (t.matches("^keyboard$") || t.matches(".*\\b(mechanical keyboard|rapid trigger|wooting|keychron|keycaps|hot-swappable)\\b.*")) return "KEYBOARD";
        if (t.matches("^headset$") || t.matches(".*\\b(gaming headset|wireless headset|hyperx cloud|arctis)\\b.*")) return "HEADSET";
        if (t.matches("^microphone$") || t.matches(".*\\b(microphone|condenser mic|dynamic mic|shure|blue yeti|elgato wave)\\b.*")) return "MICROPHONE";
        if (t.matches("^webcam$") || t.matches(".*\\b(webcam|facecam|brio|c920)\\b.*")) return "WEBCAM";
        if (t.matches("^speakers$") || t.matches(".*\\b(speakers|studio monitor|bookshelf speaker|soundbar)\\b.*")) return "SPEAKERS";
        if (t.matches("^mousepad$") || t.matches(".*\\b(mousepad|desk mat|artisan|poron pad)\\b.*")) return "MOUSEPAD";
        if (t.matches("^usb_hub_dock$") || t.matches(".*\\b(thunderbolt dock|usb hub|docking station)\\b.*")) return "USB_HUB_DOCK";
        if (t.matches("^ups$") || t.matches(".*\\b(ups|apc back-ups|sine wave ups)\\b.*")) return "UPS";
        if (t.matches("^cooler$") || t.matches(".*\\b(aio cooler|liquid cooler|cpu cooler|noctua|kraken)\\b.*")) return "COOLER";
        if (t.matches("^audio$") || t.matches(".*\\b(dac|headphone amp|planar magnetic|iem|earphone|sennheiser|fiio|hifiman)\\b.*")) return "AUDIO";
        if (t.matches("^chassis$") || t.matches(".*\\b(chassis|pc case|cabinet|mid-tower|full-tower|o11)\\b.*")) return "CHASSIS";
        if (t.matches("^peripherals$") || t.matches(".*\\b(controller|gamepad|stream deck)\\b.*")) return "PERIPHERALS";
        return null;
    }

    private String inferBrand(String text) {
        List<String> brands = List.of(
                "ASUS", "MSI", "Gigabyte", "Sapphire", "Zotac", "Galax", "Inno3D", "ASRock", "EVGA", "NVIDIA", "AMD", "Intel",
                "Corsair", "G.Skill", "Kingston", "TeamGroup", "Crucial", "Samsung", "WD", "Seagate", "LG", "BenQ", "Alienware",
                "Dell", "AOC", "ViewSonic", "Seasonic", "Cooler Master", "DeepCool", "Lian Li", "Fractal", "NZXT", "Phanteks",
                "Razer", "Logitech", "Wooting", "Pulsar", "Lamzu", "Zowie", "Finalmouse", "FiiO", "HiFiMAN", "Sennheiser",
                "Moondrop", "Keychron", "SteelSeries", "HyperX", "Elgato", "Shure", "Rode", "Anker", "APC"
        );
        String lower = text.toLowerCase(Locale.ROOT);
        for (String b : brands) {
            if (lower.matches(".*\\b" + Pattern.quote(b.toLowerCase(Locale.ROOT)) + "\\b.*")) return b;
        }
        return "";
    }

    private Integer inferInrPrice(String text) {
        if (text == null || text.isBlank()) return null;
        Matcher m = Pattern.compile("(?:₹|rs\\.?|inr)\\s*([\\d,]{3,9})", Pattern.CASE_INSENSITIVE).matcher(text);
        if (m.find()) {
            try { return Integer.parseInt(m.group(1).replace(",", "")); } catch (NumberFormatException ignored) {}
        }
        return null;
    }

    private Integer inferNumericPrice(String text) {
        if (text == null || text.isBlank()) return null;
        Matcher m = Pattern.compile("([\\d,]{3,9})(?:\\.\\d+)?").matcher(text);
        if (m.find()) {
            try { return Integer.parseInt(m.group(1).replace(",", "")); } catch (NumberFormatException ignored) {}
        }
        return null;
    }

    private String normalizeSpecKey(String key) {
        return key.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "_").replaceAll("^_+|_+$", "");
    }

    private String attrOrText(Element el, String attr) {
        return el != null ? el.attr(attr).trim() : "";
    }

    private String str(Object o) {
        return o == null ? "" : String.valueOf(o).trim();
    }

    private String escapeJsonText(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
