package com.highontek.controller;

import com.highontek.config.DataSeeder;
import com.highontek.dto.auth.UserDTO;
import com.highontek.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class UserController {

    private final UserRepository userRepository;
    private final DataSeeder dataSeeder;

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> healthCheck() {
        return ResponseEntity.ok(Map.of(
                "status", "ok",
                "service", "HighOnTek Spring Boot API",
                "framework", "Spring Boot 3.3.4",
                "timestamp", LocalDateTime.now()
        ));
    }

    @GetMapping("/users")
    public ResponseEntity<List<UserDTO>> getAllUsers() {
        List<UserDTO> users = userRepository.findAll().stream()
                .map(UserDTO::fromEntity)
                .collect(Collectors.toList());
        return ResponseEntity.ok(users);
    }

    @GetMapping("/users/{id}")
    public ResponseEntity<UserDTO> getUserById(@PathVariable String id) {
        return userRepository.findById(id)
                .map(UserDTO::fromEntity)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/users/{id}")
    public ResponseEntity<UserDTO> updateUser(@PathVariable String id, @RequestBody Map<String, Object> updates) {
        return userRepository.findById(id)
                .map(user -> {
                    if (updates.containsKey("name") && updates.get("name") != null) {
                        String name = updates.get("name").toString().trim();
                        if (!name.isEmpty()) {
                            user.setName(name);
                        }
                    }
                    if (updates.containsKey("phone") && updates.get("phone") != null) {
                        user.setPhone(updates.get("phone").toString().trim());
                    }
                    if (updates.containsKey("tagline") && updates.get("tagline") != null) {
                        user.setTagline(updates.get("tagline").toString().trim());
                    }
                    if (updates.containsKey("city") && updates.get("city") != null) {
                        user.setCity(updates.get("city").toString().trim());
                    }
                    if (updates.containsKey("upiId") && updates.get("upiId") != null) {
                        user.setUpiId(updates.get("upiId").toString().trim());
                    }
                    if (updates.containsKey("avatar") && updates.get("avatar") != null) {
                        user.setAvatar(updates.get("avatar").toString().trim());
                    }
                    com.highontek.model.entity.User saved = userRepository.save(user);
                    return ResponseEntity.ok(UserDTO.fromEntity(saved));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/reset-demo")
    public ResponseEntity<Map<String, Object>> resetDemoDatabase() {
        dataSeeder.seedData();
        return ResponseEntity.ok(Map.of(
                "message", "Demo database reset and re-seeded successfully.",
                "timestamp", LocalDateTime.now()
        ));
    }
}
