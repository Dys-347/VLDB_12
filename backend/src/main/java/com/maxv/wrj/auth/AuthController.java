package com.maxv.wrj.auth;

import com.maxv.wrj.common.ApiResponse;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/auth")
public class AuthController {
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public ApiResponse<Map<String, Object>> login(@Validated @RequestBody LoginRequest request) {
        return authService.login(request.getUsername(), request.getPassword())
                .map(ApiResponse::success)
                .orElseGet(() -> ApiResponse.fail(-1, "invalid username or password"));
    }

    @PostMapping("/register")
    public ApiResponse<Void> register() {
        return ApiResponse.success();
    }

    @GetMapping("/info")
    public ApiResponse<Map<String, Object>> info(@RequestHeader(value = "Authorization", required = false) String authorization,
                                                 @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        return ApiResponse.success(authService.infoFromToken(authorization, xAuthToken));
    }
}
