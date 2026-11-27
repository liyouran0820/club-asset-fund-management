# 最新交付目录（2026-11-27）

静态作业版 HTML 和 assets 已统一收纳到 `static-coursework/`；入口为 `static-coursework/index.html`。根目录 README 保留项目介绍及各版本入口。本文维护交付目录与版本区别；目录调整时同步更新根目录中英文 README。

- dynamic-local-test/：最新版完整动态网站、脱敏测试数据库快照和本地运行指南。运行方式见该目录 README。
- server-deployment/：独立服务器部署包，不包含测试数据导入脚本，需在服务器填写 config.local.php 后使用；详见该目录 README。
- 原 club-management-static/、database/、其他 docs 文件作为原项目资料保留，本次未覆盖。

最新版包含新社团图标及 favicon、非工作台日夜渐变背景（导航栏保持原样）、补全英文翻译。业务包含多发票报销、批量入库、借领审批与归还验收、出售自动收入。测试数据不自动同步到正式库。
