package com.maxv.wrj.db;

import com.maxv.wrj.config.WrjProperties;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;

@Service
public class RedisStateService {
    private final WrjProperties properties;
    private final ObjectProvider<StringRedisTemplate> redisProvider;

    public RedisStateService(WrjProperties properties, ObjectProvider<StringRedisTemplate> redisProvider) {
        this.properties = properties;
        this.redisProvider = redisProvider;
    }

    public String get(String key) {
        if (!properties.getRedisState().isEnabled() || key == null || key.isBlank()) {
            return null;
        }
        StringRedisTemplate redis = redisProvider.getIfAvailable();
        if (redis == null) {
            return null;
        }
        try {
            String direct = redis.opsForValue().get(key);
            if (direct != null) {
                return direct;
            }
            String namespaced = namespaced(key);
            return namespaced.equals(key) ? null : redis.opsForValue().get(namespaced);
        } catch (Exception ignored) {
            return null;
        }
    }

    public void set(String key, String value) {
        set(key, value, null);
    }

    public void set(String key, String value, Duration ttl) {
        if (!properties.getRedisState().isEnabled() || key == null || key.isBlank() || value == null) {
            return;
        }
        StringRedisTemplate redis = redisProvider.getIfAvailable();
        if (redis == null) {
            return;
        }
        try {
            String namespaced = namespaced(key);
            if (ttl == null || ttl.isZero() || ttl.isNegative()) {
                redis.opsForValue().set(namespaced, value);
            } else {
                redis.opsForValue().set(namespaced, value, ttl);
            }
            if (!namespaced.equals(key)) {
                if (ttl == null || ttl.isZero() || ttl.isNegative()) {
                    redis.opsForValue().set(key, value);
                } else {
                    redis.opsForValue().set(key, value, ttl);
                }
            }
        } catch (Exception ignored) {
        }
    }

    public String hashGet(String key, String hashKey) {
        if (!properties.getRedisState().isEnabled() || key == null || key.isBlank() || hashKey == null || hashKey.isBlank()) {
            return null;
        }
        StringRedisTemplate redis = redisProvider.getIfAvailable();
        if (redis == null) {
            return null;
        }
        try {
            Object direct = redis.opsForHash().get(key, hashKey);
            if (direct != null) {
                return String.valueOf(direct);
            }
            String namespaced = namespaced(key);
            if (namespaced.equals(key)) {
                return null;
            }
            Object value = redis.opsForHash().get(namespaced, hashKey);
            return value == null ? null : String.valueOf(value);
        } catch (Exception ignored) {
            return null;
        }
    }

    public void hashSet(String key, String hashKey, String value) {
        if (!properties.getRedisState().isEnabled()
                || key == null || key.isBlank()
                || hashKey == null || hashKey.isBlank()
                || value == null) {
            return;
        }
        StringRedisTemplate redis = redisProvider.getIfAvailable();
        if (redis == null) {
            return;
        }
        try {
            String namespaced = namespaced(key);
            redis.opsForHash().put(namespaced, hashKey, value);
            if (!namespaced.equals(key)) {
                redis.opsForHash().put(key, hashKey, value);
            }
        } catch (Exception ignored) {
        }
    }

    public void delete(String key) {
        if (!properties.getRedisState().isEnabled() || key == null || key.isBlank()) {
            return;
        }
        StringRedisTemplate redis = redisProvider.getIfAvailable();
        if (redis == null) {
            return;
        }
        try {
            String namespaced = namespaced(key);
            redis.delete(namespaced);
            if (!namespaced.equals(key)) {
                redis.delete(key);
            }
        } catch (Exception ignored) {
        }
    }

    private String namespaced(String key) {
        String namespace = properties.getRedisState().getNamespace();
        if (namespace == null || namespace.isBlank()) {
            return key;
        }
        return namespace.endsWith(":") ? namespace + key : namespace + ":" + key;
    }
}
