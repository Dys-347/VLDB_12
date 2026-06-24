package com.maxv.wrj.mqtt;

public class MqttPublishOutcome {
    private final boolean enabled;
    private final boolean published;
    private final String error;

    private MqttPublishOutcome(boolean enabled, boolean published, String error) {
        this.enabled = enabled;
        this.published = published;
        this.error = error;
    }

    public static MqttPublishOutcome disabled() {
        return new MqttPublishOutcome(false, false, null);
    }

    public static MqttPublishOutcome success() {
        return new MqttPublishOutcome(true, true, null);
    }

    public static MqttPublishOutcome failed(String error) {
        return new MqttPublishOutcome(true, false, error);
    }

    public boolean isEnabled() {
        return enabled;
    }

    public boolean isPublished() {
        return published;
    }

    public String getError() {
        return error;
    }
}
