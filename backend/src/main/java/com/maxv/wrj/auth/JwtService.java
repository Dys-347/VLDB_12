package com.maxv.wrj.auth;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maxv.wrj.config.WrjProperties;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

@Service
public class JwtService {
    private static final Base64.Encoder URL_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder URL_DECODER = Base64.getUrlDecoder();

    private final WrjProperties properties;
    private final ObjectMapper objectMapper;

    public JwtService(WrjProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    public String issue(UserScope scope) {
        try {
            Map<String, Object> header = new LinkedHashMap<>();
            header.put("alg", "HS256");
            header.put("typ", "JWT");

            long now = Instant.now().getEpochSecond();
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("sub", scope.userId());
            payload.put("username", scope.username());
            payload.put("userId", scope.userId());
            payload.put("userType", scope.userType());
            payload.put("workspaceId", scope.workspaceId());
            payload.put("orgId", scope.orgId());
            payload.put("iat", now);
            payload.put("exp", now + Math.max(60, properties.getJwt().getTtlSeconds()));

            String body = encodeJson(header) + "." + encodeJson(payload);
            return body + "." + sign(body);
        } catch (Exception ex) {
            throw new IllegalStateException("failed to issue token", ex);
        }
    }

    public Optional<Map<String, Object>> parse(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            String[] parts = stripBearer(token).split("\\.");
            if (parts.length != 3) {
                return Optional.empty();
            }
            String body = parts[0] + "." + parts[1];
            if (!sign(body).equals(parts[2])) {
                return Optional.empty();
            }
            Map<String, Object> payload = objectMapper.readValue(
                    URL_DECODER.decode(parts[1]),
                    new TypeReference<Map<String, Object>>() {
                    });
            Object exp = payload.get("exp");
            if (exp instanceof Number number && number.longValue() < Instant.now().getEpochSecond()) {
                return Optional.empty();
            }
            return Optional.of(payload);
        } catch (Exception ignored) {
            return Optional.empty();
        }
    }

    public String stripBearer(String value) {
        if (value == null) {
            return "";
        }
        String trimmed = value.trim();
        return trimmed.toLowerCase().startsWith("bearer ") ? trimmed.substring(7).trim() : trimmed;
    }

    private String encodeJson(Object value) throws Exception {
        return URL_ENCODER.encodeToString(objectMapper.writeValueAsBytes(value));
    }

    private String sign(String value) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(properties.getJwt().getSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return URL_ENCODER.encodeToString(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
    }
}
