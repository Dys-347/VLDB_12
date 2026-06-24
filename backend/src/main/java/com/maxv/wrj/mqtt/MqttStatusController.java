package com.maxv.wrj.mqtt;

import com.maxv.wrj.common.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/sys/api/v1")
public class MqttStatusController {
    private final MqttInboundService mqttInboundService;

    public MqttStatusController(MqttInboundService mqttInboundService) {
        this.mqttInboundService = mqttInboundService;
    }

    @GetMapping("/mqtt/status")
    public ApiResponse<Map<String, Object>> status() {
        return ApiResponse.success(mqttInboundService.status());
    }
}
