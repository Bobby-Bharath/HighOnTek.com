package com.highontek.controller;

import com.highontek.service.ProductAutofillService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestController
@RequestMapping("/api/admin/items")
@RequiredArgsConstructor
public class AdminAutofillController {

    private final ProductAutofillService autofillService;

    @PostMapping("/autofill")
    public ResponseEntity<Map<String, Object>> autofillProduct(@RequestBody Map<String, Object> body) {
        try {
            return ResponseEntity.ok(autofillService.autofill(body));
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        } catch (IllegalStateException e) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, e.getMessage());
        }
    }
}
