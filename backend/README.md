# WRJ UAV Backend

自研后端第一版，目标是承接新前端，并逐步迁移 DJI Cloud API、机场直播、航线任务和一键起飞能力。

## 当前范围

- `/auth/login`、`/auth/info`、`/auth/register`
- `/permission/org`、`/permission/people`、`/permission/matrix`
- `/manage/api/v1/devices/**`
- `/manage/api/v1/live/**`
- `/sys/api/v1/health`

设备直播和控制类接口第一阶段默认 dry-run，不会向机场真实下发指令。

## 本地构建

```bash
mvn -DskipTests package
```

## 本地运行

```bash
WRJ_DB_PASSWORD=你的本地数据库密码 \
java -jar target/wrj-uav-backend-0.1.0.jar
```

默认端口为 `9004`，默认数据库为 `wrj_mvp`。

如果当前机器已经有 `wrj-mysql` 容器，也可以直接使用：

```bash
./scripts/start-local.sh
./scripts/stop-local.sh
```
