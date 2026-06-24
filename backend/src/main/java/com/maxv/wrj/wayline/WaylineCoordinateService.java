package com.maxv.wrj.wayline;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class WaylineCoordinateService {
    private static final double PI = Math.PI;
    private static final double A = 6378245.0;
    private static final double EE = 0.00669342162296594323;

    public List<Map<String, Object>> normalizePoints(Map<String, Object> body) {
        Map<String, Object> safeBody = body == null ? Collections.emptyMap() : body;
        String sourceCoordinateSystem = firstText(
                text(safeBody, "coordinate_system", "coordinateSystem", "source_coordinate_system", "sourceCoordinateSystem"),
                "WGS84");
        double defaultHeight = doubleValue(firstObject(safeBody, "height", "altitude", "alt", "global_altitude", "globalAltitude"), 120.0);
        double defaultSpeed = doubleValue(firstObject(safeBody, "speed", "global_speed", "globalSpeed"), 8.0);
        Map<String, Object> global = mapValue(firstObject(safeBody, "global", "settings", "mission"));
        defaultHeight = doubleValue(firstObject(global, "height", "altitude", "alt"), defaultHeight);
        defaultSpeed = doubleValue(firstObject(global, "speed", "waypoint_speed", "waypointSpeed"), defaultSpeed);

        List<?> rawPoints = rawPoints(safeBody);
        List<Map<String, Object>> points = new ArrayList<>();
        int index = 0;
        for (Object raw : rawPoints) {
            Map<String, Object> point = normalizePoint(raw, index, defaultHeight, defaultSpeed, sourceCoordinateSystem);
            if (!point.isEmpty()) {
                points.add(point);
                index++;
            }
        }
        return points;
    }

    public Map<String, Object> displayGcj(double longitude, double latitude) {
        double[] gcj = wgs84ToGcj02(longitude, latitude);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("longitude", round(gcj[0], 8));
        out.put("latitude", round(gcj[1], 8));
        out.put("lng", out.get("longitude"));
        out.put("lat", out.get("latitude"));
        out.put("coordinate_system", "GCJ02");
        out.put("coordinateSystem", "GCJ02");
        return out;
    }

    public double[] gcj02ToWgs84(double longitude, double latitude) {
        if (outsideChina(longitude, latitude)) {
            return new double[]{longitude, latitude};
        }
        double[] gcj = wgs84ToGcj02(longitude, latitude);
        double lng = longitude * 2 - gcj[0];
        double lat = latitude * 2 - gcj[1];
        return new double[]{lng, lat};
    }

    public double[] wgs84ToGcj02(double longitude, double latitude) {
        if (outsideChina(longitude, latitude)) {
            return new double[]{longitude, latitude};
        }
        double dLat = transformLat(longitude - 105.0, latitude - 35.0);
        double dLng = transformLng(longitude - 105.0, latitude - 35.0);
        double radLat = latitude / 180.0 * PI;
        double magic = Math.sin(radLat);
        magic = 1 - EE * magic * magic;
        double sqrtMagic = Math.sqrt(magic);
        dLat = (dLat * 180.0) / ((A * (1 - EE)) / (magic * sqrtMagic) * PI);
        dLng = (dLng * 180.0) / (A / sqrtMagic * Math.cos(radLat) * PI);
        return new double[]{longitude + dLng, latitude + dLat};
    }

    private Map<String, Object> normalizePoint(Object raw,
                                               int index,
                                               double defaultHeight,
                                               double defaultSpeed,
                                               String requestCoordinateSystem) {
        Map<String, Object> rawMap = mapValue(raw);
        double longitude;
        double latitude;
        if (!rawMap.isEmpty()) {
            longitude = doubleValue(firstObject(rawMap, "longitude", "lng", "lon", "x"), Double.NaN);
            latitude = doubleValue(firstObject(rawMap, "latitude", "lat", "y"), Double.NaN);
        } else if (raw instanceof List<?> list && list.size() >= 2) {
            longitude = doubleValue(list.get(0), Double.NaN);
            latitude = doubleValue(list.get(1), Double.NaN);
            if (list.size() >= 3) {
                rawMap.put("height", list.get(2));
            }
        } else {
            return Collections.emptyMap();
        }
        if (Double.isNaN(longitude) || Double.isNaN(latitude)) {
            throw new IllegalArgumentException("wayline point longitude/latitude is required");
        }
        if (longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
            throw new IllegalArgumentException("wayline point longitude/latitude is out of range");
        }

        String pointCoordinateSystem = firstText(
                text(rawMap, "coordinate_system", "coordinateSystem", "source_coordinate_system", "sourceCoordinateSystem"),
                requestCoordinateSystem,
                "WGS84");
        double sourceLongitude = longitude;
        double sourceLatitude = latitude;
        if (isGcj(pointCoordinateSystem)) {
            double[] wgs = gcj02ToWgs84(longitude, latitude);
            longitude = wgs[0];
            latitude = wgs[1];
        }

        double height = doubleValue(firstObject(rawMap, "height", "altitude", "alt", "executeHeight"), defaultHeight);
        double speed = doubleValue(firstObject(rawMap, "speed", "waypointSpeed"), defaultSpeed);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("index", intValue(firstObject(rawMap, "index", "waypoint_index", "waypointIndex"), index));
        out.put("longitude", round(longitude, 8));
        out.put("latitude", round(latitude, 8));
        out.put("lng", out.get("longitude"));
        out.put("lat", out.get("latitude"));
        out.put("height", round(height, 2));
        out.put("altitude", out.get("height"));
        out.put("speed", round(speed, 2));
        out.put("heading", round(doubleValue(firstObject(rawMap, "heading", "yaw"), 0.0), 2));
        out.put("gimbal_pitch", round(doubleValue(firstObject(rawMap, "gimbal_pitch", "gimbalPitch"), -45.0), 2));
        out.put("gimbalPitch", out.get("gimbal_pitch"));
        out.put("coordinate_system", "WGS84");
        out.put("coordinateSystem", "WGS84");
        out.put("source_coordinate_system", normalizeCoordinateSystem(pointCoordinateSystem));
        out.put("sourceCoordinateSystem", out.get("source_coordinate_system"));
        out.put("source_longitude", round(sourceLongitude, 8));
        out.put("source_latitude", round(sourceLatitude, 8));
        out.put("display", displayGcj(longitude, latitude));
        Object actions = firstObject(rawMap, "actions", "action", "actionGroups");
        out.put("actions", actions instanceof List<?> ? actions : Collections.emptyList());
        return out;
    }

    private List<?> rawPoints(Map<String, Object> body) {
        Object direct = firstObject(body, "points", "waypoints", "waypoint_list", "waypointList", "coordinates");
        if (direct instanceof List<?> list) {
            return list;
        }
        Map<String, Object> waylineJson = mapValue(firstObject(body, "wayline_json", "waylineJson", "payload"));
        Object nested = firstObject(waylineJson, "points", "waypoints", "waypoint_list", "waypointList", "coordinates");
        if (nested instanceof List<?> list) {
            return list;
        }
        Map<String, Object> geometry = mapValue(firstObject(body, "geometry", "shape"));
        Object coordinates = firstObject(geometry, "coordinates");
        if (coordinates instanceof List<?> list) {
            String type = text(geometry, "type");
            if ("Polygon".equalsIgnoreCase(type) && !list.isEmpty() && list.get(0) instanceof List<?> ring) {
                return ring;
            }
            return list;
        }
        return Collections.emptyList();
    }

    private String normalizeCoordinateSystem(String value) {
        if (isGcj(value)) {
            return "GCJ02";
        }
        String upper = firstText(value, "WGS84").toUpperCase(Locale.ROOT);
        if (upper.contains("BD")) {
            return "BD09";
        }
        return "WGS84";
    }

    private boolean isGcj(String value) {
        String upper = firstText(value, "").toUpperCase(Locale.ROOT);
        return upper.contains("GCJ") || upper.contains("AMAP") || upper.contains("GAODE");
    }

    private boolean outsideChina(double longitude, double latitude) {
        return longitude < 72.004 || longitude > 137.8347 || latitude < 0.8293 || latitude > 55.8271;
    }

    private double transformLat(double x, double y) {
        double ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y
                + 0.2 * Math.sqrt(Math.abs(x));
        ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0;
        ret += (20.0 * Math.sin(y * PI) + 40.0 * Math.sin(y / 3.0 * PI)) * 2.0 / 3.0;
        ret += (160.0 * Math.sin(y / 12.0 * PI) + 320 * Math.sin(y * PI / 30.0)) * 2.0 / 3.0;
        return ret;
    }

    private double transformLng(double x, double y) {
        double ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y
                + 0.1 * Math.sqrt(Math.abs(x));
        ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0;
        ret += (20.0 * Math.sin(x * PI) + 40.0 * Math.sin(x / 3.0 * PI)) * 2.0 / 3.0;
        ret += (150.0 * Math.sin(x / 12.0 * PI) + 300.0 * Math.sin(x / 30.0 * PI)) * 2.0 / 3.0;
        return ret;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> mapValue(Object value) {
        if (value instanceof Map<?, ?> map) {
            Map<String, Object> out = new LinkedHashMap<>();
            map.forEach((key, item) -> out.put(String.valueOf(key), item));
            return out;
        }
        return new LinkedHashMap<>();
    }

    private Object firstObject(Map<String, Object> body, String... keys) {
        if (body == null) {
            return null;
        }
        for (String key : keys) {
            if (body.containsKey(key) && body.get(key) != null) {
                return body.get(key);
            }
        }
        return null;
    }

    private String text(Map<String, Object> body, String... keys) {
        Object value = firstObject(body, keys);
        return value == null ? "" : String.valueOf(value);
    }

    private String firstText(String... values) {
        for (String value : values) {
            if (value != null && !value.trim().isEmpty()) {
                return value.trim();
            }
        }
        return "";
    }

    private int intValue(Object value, int fallback) {
        if (value instanceof Number number) {
            return number.intValue();
        }
        try {
            return Integer.parseInt(String.valueOf(value));
        } catch (Exception ignored) {
            return fallback;
        }
    }

    private double doubleValue(Object value, double fallback) {
        if (value instanceof Number number) {
            return number.doubleValue();
        }
        try {
            return Double.parseDouble(String.valueOf(value));
        } catch (Exception ignored) {
            return fallback;
        }
    }

    private double round(double value, int scale) {
        return BigDecimal.valueOf(value).setScale(scale, RoundingMode.HALF_UP).doubleValue();
    }
}
