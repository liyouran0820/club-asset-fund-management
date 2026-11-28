# 最新交付目录（2026-11-27）

根目录 README 提供项目介绍及各版本入口。目录调整时同步更新根目录中英文 README。

- `server-deployment/website/` 存放网站页面、PHP 接口和前端资源。新库使用 `server-deployment/database/schema.sql` 初始化，连接信息填写在网站的 `api/config.php`。[服务器部署说明](../server-deployment/README.md)
- 本地测试运行相同的网站代码，连接单独的 MySQL 测试库。数据和校验 SQL 保存在 `database/`，导入脚本位于 `server-deployment/tools/`。[测试数据与启动步骤](test-data-guide.md#导入与启动)

最新版包含新社团图标及 favicon、非工作台日夜渐变背景（导航栏保持原样）、补全英文翻译。业务包含多发票报销、批量入库、借领审批与归还验收、出售自动收入。测试数据不自动同步到正式库。
