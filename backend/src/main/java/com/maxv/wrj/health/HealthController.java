package com.maxv.wrj.health;

import com.maxv.wrj.common.ApiResponse;
import com.maxv.wrj.config.WrjProperties;
import com.maxv.wrj.db.DatabaseService;
import com.maxv.wrj.mqtt.MqttInboundService;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/sys/api/v1")
public class HealthController {
    private final WrjProperties properties;
    private final DatabaseService database;
    private final ObjectProvider<MqttInboundService> mqttInboundService;

    public HealthController(WrjProperties properties, DatabaseService database, ObjectProvider<MqttInboundService> mqttInboundService) {
        this.properties = properties;
        this.database = database;
        this.mqttInboundService = mqttInboundService;
    }

    @GetMapping("/health")
    public ApiResponse<Map<String, Object>> health() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("status", "UP");
        data.put("time", OffsetDateTime.now(ZoneOffset.ofHours(8)).toString());
        data.put("database", Map.of(
                "manage_workspace", database.count("manage_workspace"),
                "manage_user", database.count("manage_user"),
                "manage_device", database.count("manage_device"),
                "biz_project", database.count("biz_project")
        ));
        return ApiResponse.success(data);
    }

    @GetMapping("/runtime/infrastructure")
    public ApiResponse<Map<String, Object>> infrastructure() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("mysql", true);
        data.put("redis", true);
        MqttInboundService mqtt = mqttInboundService.getIfAvailable();
        data.put("mqtt", mqtt != null && mqtt.isConnected());
        data.put("djiPublish", properties.getLive().isPublishEnabled());
        data.put("livePublish", properties.getLive().isPublishEnabled());
        data.put("controlPublish", properties.getControl().isPublishEnabled());
        data.put("mode", "mvp-dry-run");
        return ApiResponse.success(data);
    }
}
