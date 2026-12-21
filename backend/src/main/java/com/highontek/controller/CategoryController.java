package com.highontek.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.highontek.model.entity.ProductCategory;
import com.highontek.repository.InventoryItemRepository;
import com.highontek.repository.ProductCategoryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class CategoryController {

    private final ProductCategoryRepository categoryRepository;
    private final InventoryItemRepository itemRepository;
    private final ObjectMapper objectMapper;

    @GetMapping("/categories")
    public ResponseEntity<List<Map<String, Object>>> getAllCategories() {
        List<ProductCategory> cats = categoryRepository.findAllByOrderByIsSystemDescLabelAsc();
        List<Map<String, Object>> out = new ArrayList<>();
        for (ProductCategory c : cats) {
            out.add(toDto(c));
        }
        return ResponseEntity.ok(out);
    }

    @GetMapping("/brands")
    public ResponseEntity<List<String>> getDistinctBrands() {
        return ResponseEntity.ok(itemRepository.findDistinctBrands());
    }

    @PostMapping("/admin/categories")
    @Transactional
    public ResponseEntity<Map<String, Object>> createCategory(@RequestBody Map<String, Object> body) {
        String rawLabel = String.valueOf(body.getOrDefault("label", "")).trim();
        String rawSlug = String.valueOf(body.getOrDefault("slug", rawLabel)).trim();
        if (rawLabel.isBlank() && rawSlug.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Category label or slug is required.");
        }

        String slug = rawSlug.toUpperCase(Locale.ROOT)
                .replaceAll("[^A-Z0-9]+", "_")
                .replaceAll("^_+|_+$", "");
        if (slug.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid category identifier.");
        }
        String label = rawLabel.isBlank() ? slug : rawLabel;
        String groupName = String.valueOf(body.getOrDefault("group_name", body.getOrDefault("groupName", "CUSTOM"))).trim();

        Object specObj = body.containsKey("spec_blueprint") ? body.get("spec_blueprint") : body.get("specBlueprint");
        Object boxObj = body.containsKey("box_blueprint") ? body.get("box_blueprint") : body.get("boxBlueprint");

        String specJson = serializeJson(specObj, "[]");
        String boxJson = serializeJson(boxObj, "[]");

        ProductCategory cat = categoryRepository.findById(slug).orElse(
                ProductCategory.builder().slug(slug).isSystem(false).build()
        );
        cat.setLabel(label);
        cat.setGroupName(groupName.isBlank() ? "CUSTOM" : groupName);
        cat.setSpecBlueprint(specJson);
        cat.setBoxBlueprint(boxJson);

        ProductCategory saved = categoryRepository.save(cat);
        return ResponseEntity.status(HttpStatus.CREATED).body(toDto(saved));
    }

    @PutMapping("/admin/categories/{slug}")
    @Transactional
    public ResponseEntity<Map<String, Object>> updateCategory(@PathVariable String slug, @RequestBody Map<String, Object> body) {
        String normSlug = slug.trim().toUpperCase(Locale.ROOT);
        ProductCategory cat = categoryRepository.findById(normSlug)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found"));

        if (body.containsKey("label")) {
            cat.setLabel(String.valueOf(body.get("label")).trim());
        }
        if (body.containsKey("group_name") || body.containsKey("groupName")) {
            cat.setGroupName(String.valueOf(body.getOrDefault("group_name", body.get("groupName"))).trim());
        }
        if (body.containsKey("spec_blueprint") || body.containsKey("specBlueprint")) {
            cat.setSpecBlueprint(serializeJson(body.getOrDefault("spec_blueprint", body.get("specBlueprint")), cat.getSpecBlueprint()));
        }
        if (body.containsKey("box_blueprint") || body.containsKey("boxBlueprint")) {
            cat.setBoxBlueprint(serializeJson(body.getOrDefault("box_blueprint", body.get("boxBlueprint")), cat.getBoxBlueprint()));
        }

        return ResponseEntity.ok(toDto(categoryRepository.save(cat)));
    }

    @DeleteMapping("/admin/categories/{slug}")
    @Transactional
    public ResponseEntity<Map<String, Object>> deleteCategory(@PathVariable String slug) {
        String normSlug = slug.trim().toUpperCase(Locale.ROOT);
        ProductCategory cat = categoryRepository.findById(normSlug)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found"));
        if (Boolean.TRUE.equals(cat.getIsSystem())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Built-in system categories cannot be deleted, only edited.");
        }
        categoryRepository.delete(cat);
        return ResponseEntity.ok(Map.of("deleted", true, "slug", normSlug));
    }

    private String serializeJson(Object val, String fallback) {
        if (val == null) return fallback;
        if (val instanceof String s) return s.isBlank() ? fallback : s;
        try {
            return objectMapper.writeValueAsString(val);
        } catch (Exception e) {
            return fallback;
        }
    }

    private Map<String, Object> toDto(ProductCategory c) {
        List<String> specs = new ArrayList<>();
        List<Map<String, Object>> box = new ArrayList<>();
        try {
            if (c.getSpecBlueprint() != null) {
                specs = objectMapper.readValue(c.getSpecBlueprint(), new TypeReference<>() {});
            }
        } catch (Exception ignored) {}
        try {
            if (c.getBoxBlueprint() != null) {
                box = objectMapper.readValue(c.getBoxBlueprint(), new TypeReference<>() {});
            }
        } catch (Exception ignored) {}

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("slug", c.getSlug());
        m.put("label", c.getLabel());
        m.put("group_name", c.getGroupName());
        m.put("spec_blueprint", specs);
        m.put("box_blueprint", box);
        m.put("is_system", c.getIsSystem());
        return m;
    }
}
