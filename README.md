# VLDB_12

无人机数智巡检平台 MVP 源码镜像。

## 目录

- `frontend/`：React + Vite 前端。
- `backend/`：Spring Boot 后端。

## 安全说明

仓库不包含生产密钥。运行所需的数据库、Redis、MQTT、声网、OSS 等敏感配置请通过环境变量或本地 secret 文件注入。

后端配置入口：

- `backend/src/main/resources/application.yml`

前端配置入口：

- `frontend/.env.example`

## 本次上传基线

- 前端本地基线：`4a7c782 初始化前端源码基线`
- 后端本地基线：`138fae0 实现航线起飞前真实检测`

