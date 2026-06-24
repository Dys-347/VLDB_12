package com.maxv.wrj.live;

import com.maxv.wrj.config.WrjProperties;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayOutputStream;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.zip.Deflater;

@Service
public class AgoraTokenService {
    private static final String TOKEN_VERSION = "007";
    private static final short SERVICE_TYPE_RTC = 1;
    private static final short PRIVILEGE_JOIN_CHANNEL = 1;
    private static final short PRIVILEGE_PUBLISH_AUDIO_STREAM = 2;
    private static final short PRIVILEGE_PUBLISH_VIDEO_STREAM = 3;
    private static final short PRIVILEGE_PUBLISH_DATA_STREAM = 4;

    private final SecureRandom random = new SecureRandom();
    private final WrjProperties properties;

    public AgoraTokenService(WrjProperties properties) {
        this.properties = properties;
    }

    public boolean configured() {
        WrjProperties.Live.Agora agora = properties.getLive().getAgora();
        return isUuid(agora.getAppId()) && isUuid(agora.getAppCertificate());
    }

    public AgoraLiveTokens create(String channel, String sn) {
        WrjProperties.Live.Agora agora = properties.getLive().getAgora();
        int publisherUid = positiveUid();
        int subscriberUid = 0;
        String publisherToken = buildRtcToken(channel, publisherUid, true);
        String subscriberToken = buildRtcToken(channel, subscriberUid, false);
        return new AgoraLiveTokens(
                agora.getAppId(),
                channel,
                sn,
                publisherUid,
                publisherToken,
                subscriberUid,
                subscriberToken);
    }

    public String pushUrl(AgoraLiveTokens tokens) {
        return "channel=" + tokens.channel()
                + "&sn=" + tokens.sn()
                + "&token=" + URLEncoder.encode(tokens.publisherToken(), StandardCharsets.UTF_8)
                + "&uid=" + tokens.publisherUid();
    }

    private String buildRtcToken(String channel, int uid, boolean publisher) {
        WrjProperties.Live.Agora agora = properties.getLive().getAgora();
        if (!configured() || !hasText(channel)) {
            return "";
        }
        try {
            AccessToken token = new AccessToken(
                    agora.getAppId(),
                    agora.getAppCertificate(),
                    Math.max(60, agora.getTokenExpireSeconds()),
                    random.nextInt());
            ServiceRtc rtc = new ServiceRtc(channel, uid == 0 ? "" : String.valueOf((long) uid & 0xFFFFFFFFL));
            rtc.addPrivilege(PRIVILEGE_JOIN_CHANNEL, Math.max(60, agora.getPrivilegeExpireSeconds()));
            if (publisher) {
                rtc.addPrivilege(PRIVILEGE_PUBLISH_AUDIO_STREAM, Math.max(60, agora.getPrivilegeExpireSeconds()));
                rtc.addPrivilege(PRIVILEGE_PUBLISH_VIDEO_STREAM, Math.max(60, agora.getPrivilegeExpireSeconds()));
                rtc.addPrivilege(PRIVILEGE_PUBLISH_DATA_STREAM, Math.max(60, agora.getPrivilegeExpireSeconds()));
            }
            token.addService(rtc);
            return token.build();
        } catch (Exception ignored) {
            return "";
        }
    }

    private int positiveUid() {
        int value = Math.abs(random.nextInt());
        return value == 0 ? 1 : value;
    }

    private boolean isUuid(String value) {
        if (!hasText(value) || value.length() != 32) {
            return false;
        }
        try {
            UUID.fromString(value.replaceFirst(
                    "([0-9a-fA-F]{8})([0-9a-fA-F]{4})([0-9a-fA-F]{4})([0-9a-fA-F]{4})([0-9a-fA-F]{12})",
                    "$1-$2-$3-$4-$5"));
            return true;
        } catch (IllegalArgumentException ignored) {
            return false;
        }
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    public record AgoraLiveTokens(String appId,
                                  String channel,
                                  String sn,
                                  int publisherUid,
                                  String publisherToken,
                                  int subscriberUid,
                                  String subscriberToken) {
    }

    private static class AccessToken {
        private final String appId;
        private final String appCertificate;
        private final int expire;
        private final int issueTs;
        private final int salt;
        private final Map<Short, Service> services = new TreeMap<>();

        private AccessToken(String appId, String appCertificate, int expire, int salt) {
            this.appId = appId;
            this.appCertificate = appCertificate;
            this.expire = expire;
            this.issueTs = (int) (System.currentTimeMillis() / 1000);
            this.salt = salt;
        }

        private void addService(Service service) {
            services.put(service.type, service);
        }

        private String build() throws Exception {
            LittleEndianBuffer body = new LittleEndianBuffer()
                    .put(appId)
                    .put(issueTs)
                    .put(expire)
                    .put(salt)
                    .put((short) services.size());
            byte[] signing = sign();
            services.forEach((key, service) -> service.pack(body));

            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(signing, "HmacSHA256"));
            byte[] signature = mac.doFinal(body.asBytes());

            LittleEndianBuffer content = new LittleEndianBuffer()
                    .put(signature)
                    .putRaw(body.asBytes());
            return TOKEN_VERSION + Base64.getEncoder().encodeToString(compress(content.asBytes()));
        }

        private byte[] sign() throws Exception {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(new LittleEndianBuffer().put(issueTs).asBytes(), "HmacSHA256"));
            byte[] signing = mac.doFinal(appCertificate.getBytes(StandardCharsets.UTF_8));
            mac.init(new SecretKeySpec(new LittleEndianBuffer().put(salt).asBytes(), "HmacSHA256"));
            return mac.doFinal(signing);
        }
    }

    private static class Service {
        private final short type;
        private final TreeMap<Short, Integer> privileges = new TreeMap<>();

        private Service(short type) {
            this.type = type;
        }

        protected void addPrivilege(short privilege, int expire) {
            privileges.put(privilege, expire);
        }

        protected void pack(LittleEndianBuffer buffer) {
            buffer.put(type).putIntMap(privileges);
        }
    }

    private static class ServiceRtc extends Service {
        private final String channel;
        private final String uid;

        private ServiceRtc(String channel, String uid) {
            super(SERVICE_TYPE_RTC);
            this.channel = channel;
            this.uid = uid;
        }

        @Override
        protected void pack(LittleEndianBuffer buffer) {
            super.pack(buffer);
            buffer.put(channel).put(uid);
        }
    }

    private static class LittleEndianBuffer {
        private final ByteArrayOutputStream out = new ByteArrayOutputStream();

        private LittleEndianBuffer put(short value) {
            out.writeBytes(ByteBuffer.allocate(Short.BYTES).order(ByteOrder.LITTLE_ENDIAN).putShort(value).array());
            return this;
        }

        private LittleEndianBuffer put(int value) {
            out.writeBytes(ByteBuffer.allocate(Integer.BYTES).order(ByteOrder.LITTLE_ENDIAN).putInt(value).array());
            return this;
        }

        private LittleEndianBuffer put(String value) {
            return put(value == null ? new byte[0] : value.getBytes(StandardCharsets.UTF_8));
        }

        private LittleEndianBuffer put(byte[] value) {
            put((short) value.length);
            out.writeBytes(value);
            return this;
        }

        private LittleEndianBuffer putRaw(byte[] value) {
            out.writeBytes(value);
            return this;
        }

        private LittleEndianBuffer putIntMap(TreeMap<Short, Integer> value) {
            put((short) value.size());
            for (Map.Entry<Short, Integer> entry : value.entrySet()) {
                put(entry.getKey());
                put(entry.getValue());
            }
            return this;
        }

        private byte[] asBytes() {
            return out.toByteArray();
        }
    }

    private static byte[] compress(byte[] data) {
        Deflater deflater = new Deflater();
        ByteArrayOutputStream output = new ByteArrayOutputStream(data.length);
        try {
            deflater.setInput(data);
            deflater.finish();
            byte[] buffer = new byte[Math.max(8192, data.length)];
            while (!deflater.finished()) {
                int len = deflater.deflate(buffer);
                output.write(buffer, 0, len);
            }
            return output.toByteArray();
        } finally {
            deflater.end();
        }
    }
}
