package com.maxv.wrj.db;

import com.maxv.wrj.common.PaginationData;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.ColumnMapRowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class DatabaseService {
    private final NamedParameterJdbcTemplate jdbc;
    private final Map<String, Set<String>> columnsCache = new ConcurrentHashMap<>();

    public DatabaseService(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean tableExists(String table) {
        requireIdentifier(table);
        try {
            Integer count = jdbc.queryForObject(
                    "select count(*) from information_schema.tables where table_schema = database() and table_name = :table",
                    Map.of("table", table),
                    Integer.class);
            return count != null && count > 0;
        } catch (Exception ignored) {
            return false;
        }
    }

    public Set<String> columns(String table) {
        requireIdentifier(table);
        return columnsCache.computeIfAbsent(table, key -> {
            try {
                List<String> rows = jdbc.queryForList(
                        "select column_name from information_schema.columns where table_schema = database() and table_name = :table",
                        Map.of("table", table),
                        String.class);
                Set<String> out = new LinkedHashSet<>();
                rows.forEach(column -> out.add(column.toLowerCase(Locale.ROOT)));
                return out;
            } catch (Exception ignored) {
                return Collections.emptySet();
            }
        });
    }

    public Optional<Map<String, Object>> firstBy(String table, String column, Object value) {
        return first(table, Map.of(column, value));
    }

    public Optional<Map<String, Object>> first(String table, Map<String, ?> filters) {
        List<Map<String, Object>> rows = list(table, filters, 1);
        if (rows.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(rows.get(0));
    }

    public List<Map<String, Object>> list(String table, Map<String, ?> filters, int limit) {
        requireIdentifier(table);
        if (!tableExists(table)) {
            return Collections.emptyList();
        }
        Map<String, Object> usableFilters = filterByAvailableColumns(table, filters);
        StringBuilder sql = new StringBuilder("select * from ").append(table);
        MapSqlParameterSource params = new MapSqlParameterSource();
        appendWhere(sql, params, usableFilters);
        sql.append(" limit :limit");
        params.addValue("limit", Math.max(1, limit));
        return normalizeRows(jdbc.query(sql.toString(), params, new ColumnMapRowMapper()));
    }

    public PaginationData<Map<String, Object>> page(String table, Map<String, ?> filters, long page, long pageSize) {
        requireIdentifier(table);
        if (!tableExists(table)) {
            return new PaginationData<>(Collections.emptyList(), Math.max(1, page), Math.max(1, pageSize), 0);
        }
        long safePage = Math.max(1, page);
        long safePageSize = Math.max(1, Math.min(pageSize, 200));
        Map<String, Object> usableFilters = filterByAvailableColumns(table, filters);

        StringBuilder countSql = new StringBuilder("select count(*) from ").append(table);
        MapSqlParameterSource countParams = new MapSqlParameterSource();
        appendWhere(countSql, countParams, usableFilters);
        Long total = jdbc.queryForObject(countSql.toString(), countParams, Long.class);

        StringBuilder listSql = new StringBuilder("select * from ").append(table);
        MapSqlParameterSource listParams = new MapSqlParameterSource();
        appendWhere(listSql, listParams, usableFilters);
        listSql.append(" limit :limit offset :offset");
        listParams.addValue("limit", safePageSize);
        listParams.addValue("offset", (safePage - 1) * safePageSize);

        List<Map<String, Object>> rows = normalizeRows(jdbc.query(listSql.toString(), listParams, new ColumnMapRowMapper()));
        return new PaginationData<>(rows, safePage, safePageSize, total == null ? 0 : total);
    }

    public int count(String table) {
        requireIdentifier(table);
        if (!tableExists(table)) {
            return 0;
        }
        Integer count = jdbc.queryForObject("select count(*) from " + table, Collections.emptyMap(), Integer.class);
        return count == null ? 0 : count;
    }

    public List<Map<String, Object>> query(String sql, Map<String, ?> params) {
        return normalizeRows(jdbc.query(sql, params == null ? Collections.emptyMap() : params, new ColumnMapRowMapper()));
    }

    public Optional<Map<String, Object>> queryOne(String sql, Map<String, ?> params) {
        try {
            Map<String, Object> row = jdbc.queryForObject(
                    sql,
                    params == null ? Collections.emptyMap() : params,
                    new ColumnMapRowMapper());
            return row == null ? Optional.empty() : Optional.of(normalize(row));
        } catch (EmptyResultDataAccessException ignored) {
            return Optional.empty();
        }
    }

    public int update(String sql, Map<String, ?> params) {
        return jdbc.update(sql, params == null ? Collections.emptyMap() : params);
    }

    public Map<String, Object> filterByAvailableColumns(String table, Map<String, ?> filters) {
        if (filters == null || filters.isEmpty()) {
            return Collections.emptyMap();
        }
        Set<String> columns = columns(table);
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<String, ?> entry : filters.entrySet()) {
            String key = entry.getKey();
            if (key != null && columns.contains(key.toLowerCase(Locale.ROOT)) && entry.getValue() != null) {
                out.put(key, entry.getValue());
            }
        }
        return out;
    }

    public String pickString(Map<String, ?> row, String... keys) {
        Object value = pick(row, keys);
        return value == null ? "" : String.valueOf(value);
    }

    public int pickInt(Map<String, ?> row, int fallback, String... keys) {
        Object value = pick(row, keys);
        if (value instanceof Number number) {
            return number.intValue();
        }
        if (value != null) {
            try {
                return Integer.parseInt(String.valueOf(value));
            } catch (NumberFormatException ignored) {
                return fallback;
            }
        }
        return fallback;
    }

    public Object pick(Map<String, ?> row, String... keys) {
        if (row == null) {
            return null;
        }
        for (String key : keys) {
            if (row.containsKey(key) && row.get(key) != null) {
                return row.get(key);
            }
        }
        return null;
    }

    private void appendWhere(StringBuilder sql, MapSqlParameterSource params, Map<String, ?> filters) {
        if (filters == null || filters.isEmpty()) {
            return;
        }
        List<String> terms = new ArrayList<>();
        for (Map.Entry<String, ?> entry : filters.entrySet()) {
            requireIdentifier(entry.getKey());
            String param = entry.getKey().replaceAll("[^A-Za-z0-9_]", "_");
            terms.add(entry.getKey() + " = :" + param);
            params.addValue(param, entry.getValue());
        }
        if (!terms.isEmpty()) {
            sql.append(" where ").append(String.join(" and ", terms));
        }
    }

    private List<Map<String, Object>> normalizeRows(List<Map<String, Object>> rows) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            out.add(normalize(row));
        }
        return out;
    }

    private Map<String, Object> normalize(Map<String, Object> row) {
        Map<String, Object> out = new LinkedHashMap<>();
        row.forEach((key, value) -> {
            out.put(key, value);
            out.putIfAbsent(toCamelCase(key), value);
        });
        return out;
    }

    private String toCamelCase(String value) {
        StringBuilder out = new StringBuilder();
        boolean upper = false;
        for (char ch : value.toCharArray()) {
            if (ch == '_') {
                upper = true;
                continue;
            }
            out.append(upper ? Character.toUpperCase(ch) : ch);
            upper = false;
        }
        return out.toString();
    }

    private void requireIdentifier(String value) {
        if (value == null || !value.matches("[A-Za-z0-9_]+")) {
            throw new IllegalArgumentException("invalid SQL identifier");
        }
    }
}
