package com.maxv.wrj.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "wrj")
public class WrjProperties {
    private final Jwt jwt = new Jwt();
    private final DefaultUser defaultUser = new DefaultUser();
    private final RedisState redisState = new RedisState();
    private final Live live = new Live();
    private final Control control = new Control();
    private final Wayline wayline = new Wayline();
    private final MqttInbound mqttInbound = new MqttInbound();
    private final Onboarding onboarding = new Onboarding();

    public Jwt getJwt() {
        return jwt;
    }

    public DefaultUser getDefaultUser() {
        return defaultUser;
    }

    public RedisState getRedisState() {
        return redisState;
    }

    public Live getLive() {
        return live;
    }

    public Control getControl() {
        return control;
    }

    public Wayline getWayline() {
        return wayline;
    }

    public MqttInbound getMqttInbound() {
        return mqttInbound;
    }

    public Onboarding getOnboarding() {
        return onboarding;
    }

    public static class Jwt {
        private String secret = "change-me-before-production";
        private long ttlSeconds = 86400;

        public String getSecret() {
            return secret;
        }

        public void setSecret(String secret) {
            this.secret = secret;
        }

        public long getTtlSeconds() {
            return ttlSeconds;
        }

        public void setTtlSeconds(long ttlSeconds) {
            this.ttlSeconds = ttlSeconds;
        }
    }

    public static class DefaultUser {
        private boolean enabled = true;
        private String username = "system";
        private String password = "system";
        private String userId = "system";
        private String workspaceId = "e3dea0f5-37f2-4d79-ae58-490af3228070";
        private String orgId = "group-hbgc";
        private int userType = 1;

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }

        public String getUsername() {
            return username;
        }

        public void setUsername(String username) {
            this.username = username;
        }

        public String getPassword() {
            return password;
        }

        public void setPassword(String password) {
            this.password = password;
        }

        public String getUserId() {
            return userId;
        }

        public void setUserId(String userId) {
            this.userId = userId;
        }

        public String getWorkspaceId() {
            return workspaceId;
        }

        public void setWorkspaceId(String workspaceId) {
            this.workspaceId = workspaceId;
        }

        public String getOrgId() {
            return orgId;
        }

        public void setOrgId(String orgId) {
            this.orgId = orgId;
        }

        public int getUserType() {
            return userType;
        }

        public void setUserType(int userType) {
            this.userType = userType;
        }
    }

    public static class RedisState {
        private boolean enabled = true;
        private String namespace = "";

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }

        public String getNamespace() {
            return namespace;
        }

        public void setNamespace(String namespace) {
            this.namespace = namespace;
        }
    }

    public static class Live {
        private boolean publishEnabled = false;
        private String allowedSns = "";
        private boolean publishWithoutWhitelist = false;
        private final Agora agora = new Agora();

        public boolean isPublishEnabled() {
            return publishEnabled;
        }

        public void setPublishEnabled(boolean publishEnabled) {
            this.publishEnabled = publishEnabled;
        }

        public String getAllowedSns() {
            return allowedSns;
        }

        public void setAllowedSns(String allowedSns) {
            this.allowedSns = allowedSns;
        }

        public boolean isPublishWithoutWhitelist() {
            return publishWithoutWhitelist;
        }

        public void setPublishWithoutWhitelist(boolean publishWithoutWhitelist) {
            this.publishWithoutWhitelist = publishWithoutWhitelist;
        }

        public Agora getAgora() {
            return agora;
        }

        public static class Agora {
            private String appId = "";
            private String appCertificate = "";
            private int tokenExpireSeconds = 3600;
            private int privilegeExpireSeconds = 3600;

            public String getAppId() {
                return appId;
            }

            public void setAppId(String appId) {
                this.appId = appId;
            }

            public String getAppCertificate() {
                return appCertificate;
            }

            public void setAppCertificate(String appCertificate) {
                this.appCertificate = appCertificate;
            }

            public int getTokenExpireSeconds() {
                return tokenExpireSeconds;
            }

            public void setTokenExpireSeconds(int tokenExpireSeconds) {
                this.tokenExpireSeconds = tokenExpireSeconds;
            }

            public int getPrivilegeExpireSeconds() {
                return privilegeExpireSeconds;
            }

            public void setPrivilegeExpireSeconds(int privilegeExpireSeconds) {
                this.privilegeExpireSeconds = privilegeExpireSeconds;
            }
        }
    }

    public static class Control {
        private boolean publishEnabled = false;
        private String allowedSns = "";
        private boolean publishWithoutWhitelist = false;
        private String drcWsHost = "";
        private int drcWsPort = 8083;
        private String drcWsPath = "/mqtt";
        private boolean drcWsTls = false;

        public boolean isPublishEnabled() {
            return publishEnabled;
        }

        public void setPublishEnabled(boolean publishEnabled) {
            this.publishEnabled = publishEnabled;
        }

        public String getAllowedSns() {
            return allowedSns;
        }

        public void setAllowedSns(String allowedSns) {
            this.allowedSns = allowedSns;
        }

        public boolean isPublishWithoutWhitelist() {
            return publishWithoutWhitelist;
        }

        public void setPublishWithoutWhitelist(boolean publishWithoutWhitelist) {
            this.publishWithoutWhitelist = publishWithoutWhitelist;
        }

        public String getDrcWsHost() {
            return drcWsHost;
        }

        public void setDrcWsHost(String drcWsHost) {
            this.drcWsHost = drcWsHost;
        }

        public int getDrcWsPort() {
            return drcWsPort;
        }

        public void setDrcWsPort(int drcWsPort) {
            this.drcWsPort = drcWsPort;
        }

        public String getDrcWsPath() {
            return drcWsPath;
        }

        public void setDrcWsPath(String drcWsPath) {
            this.drcWsPath = drcWsPath;
        }

        public boolean isDrcWsTls() {
            return drcWsTls;
        }

        public void setDrcWsTls(boolean drcWsTls) {
            this.drcWsTls = drcWsTls;
        }
    }

    public static class MqttInbound {
        private boolean enabled = true;
        private String brokerUri = "tcp://127.0.0.1:1883";
        private String username = "system";
        private String password = "";
        private String clientId = "wrj-uav-backend";
        private int qos = 0;
        private String topics = "thing/product/+/osd,thing/product/+/state,thing/product/+/status,thing/product/+/requests,thing/product/+/events,thing/product/+/services_reply,sys/product/+/status";

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }

        public String getBrokerUri() {
            return brokerUri;
        }

        public void setBrokerUri(String brokerUri) {
            this.brokerUri = brokerUri;
        }

        public String getUsername() {
            return username;
        }

        public void setUsername(String username) {
            this.username = username;
        }

        public String getPassword() {
            return password;
        }

        public void setPassword(String password) {
            this.password = password;
        }

        public String getClientId() {
            return clientId;
        }

        public void setClientId(String clientId) {
            this.clientId = clientId;
        }

        public int getQos() {
            return qos;
        }

        public void setQos(int qos) {
            this.qos = qos;
        }

        public String getTopics() {
            return topics;
        }

        public void setTopics(String topics) {
            this.topics = topics;
        }
    }

    public static class Wayline {
        private String storageRoot = "/opt/wrj-mvp/backend/waylines";
        private String publicBaseUrl = "";

        public String getStorageRoot() {
            return storageRoot;
        }

        public void setStorageRoot(String storageRoot) {
            this.storageRoot = storageRoot;
        }

        public String getPublicBaseUrl() {
            return publicBaseUrl;
        }

        public void setPublicBaseUrl(String publicBaseUrl) {
            this.publicBaseUrl = publicBaseUrl;
        }
    }

    public static class Onboarding {
        private String host = "127.0.0.1";
        private String mqttHost = "127.0.0.1";
        private int mqttPort = 8883;
        private String mqttProtocol = "mqtts";
        private boolean mqttTls = true;
        private boolean mqttAnonymous = true;
        private String mqttUsername = "";
        private String mqttPassword = "";
        private String gatewayAddress = "127.0.0.1";
        private String gatewayDisplay = "127.0.0.1:8883";

        public String getHost() {
            return host;
        }

        public void setHost(String host) {
            this.host = host;
        }

        public String getMqttHost() {
            return mqttHost;
        }

        public void setMqttHost(String mqttHost) {
            this.mqttHost = mqttHost;
        }

        public int getMqttPort() {
            return mqttPort;
        }

        public void setMqttPort(int mqttPort) {
            this.mqttPort = mqttPort;
        }

        public String getMqttProtocol() {
            return mqttProtocol;
        }

        public void setMqttProtocol(String mqttProtocol) {
            this.mqttProtocol = mqttProtocol;
        }

        public boolean isMqttTls() {
            return mqttTls;
        }

        public void setMqttTls(boolean mqttTls) {
            this.mqttTls = mqttTls;
        }

        public boolean isMqttAnonymous() {
            return mqttAnonymous;
        }

        public void setMqttAnonymous(boolean mqttAnonymous) {
            this.mqttAnonymous = mqttAnonymous;
        }

        public String getMqttUsername() {
            return mqttUsername;
        }

        public void setMqttUsername(String mqttUsername) {
            this.mqttUsername = mqttUsername;
        }

        public String getMqttPassword() {
            return mqttPassword;
        }

        public void setMqttPassword(String mqttPassword) {
            this.mqttPassword = mqttPassword;
        }

        public String getGatewayAddress() {
            return gatewayAddress;
        }

        public void setGatewayAddress(String gatewayAddress) {
            this.gatewayAddress = gatewayAddress;
        }

        public String getGatewayDisplay() {
            return gatewayDisplay;
        }

        public void setGatewayDisplay(String gatewayDisplay) {
            this.gatewayDisplay = gatewayDisplay;
        }
    }
}
