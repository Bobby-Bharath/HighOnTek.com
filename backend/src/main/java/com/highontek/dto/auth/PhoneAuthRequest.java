package com.highontek.dto.auth;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PhoneAuthRequest {

    @NotBlank(message = "Phone number is required")
    private String phone;

    private String code;

    private String name;
}
