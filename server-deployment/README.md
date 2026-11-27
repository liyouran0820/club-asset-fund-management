# 社团网站：服务器部署版

此分支为 `codex/server-deployment-20261127`。它包含最新动态网站与服务器配置模板，不包含本地测试数据库快照、建库导入脚本或本地启动脚本。本地测试版继续保留在 `codex/dynamic-local-test-20261126`，电脑上正在运行的网站不受影响。

**这是可连接服务器数据库的部署包，尚未填写你们的实际数据库账号密码，也未连接或修改服务器数据库。**

## 1. 上传网站

下载完整分支，上传 `website/` 到服务器。Web 服务的网站根目录指向这个 `website` 文件夹，不要指向整个仓库根目录。

使用 PHP 8.1 以上，启用 `pdo_mysql`、`fileinfo`。Apache 需要启用 mod_rewrite、允许 `.htaccess`；本项目已经带了路由文件。Nginx 需要配置请求通过 `router.php` 处理，并由 PHP-FPM 执行，不能仅配置为静态网站。数据库、部署脚本和文档不要放进公开的 Web 根目录。正式环境关闭 PHP display_errors，将错误写入服务器日志。

## 2. 配置服务器 MySQL

在服务器上把 `website/api/config.example.php` 复制为 `website/api/config.local.php`，填写实际库名和网站数据库账号密码。

```php
<?php
return [
    'host' => '127.0.0.1',
    'port' => 3306,
    'database' => 'comp3013_project',
    'username' => '网站专用的MySQL账号',
    'password' => '该账号的实际密码',
];
```

- PHP 和 MySQL 在同一台服务器：通常使用 `127.0.0.1:3306`。这指服务器自身，不是浏览网页的本地电脑。
- PHP 和 MySQL 分开：填写 PHP 服务器能访问的数据库内网地址和实际端口，并配置对应账号访问权限。
- DBeaver 只是管理工具。DBeaver 的 SSH 隧道不会自动共享给 PHP；若它显示 localhost 转发端口，不能直接照搬到服务器配置。
- 也支持 `CLUB_DB_HOST`、`CLUB_DB_PORT`、`CLUB_DB_NAME`、`CLUB_DB_USER`、`CLUB_DB_PASSWORD` 环境变量；它们优先于配置文件。PHP-FPM 的环境需在服务配置中传递并重启，单独在 SSH 终端 export 不代表 Web PHP 已获得这些变量。
- `config.local.php` 和真实密码不得上传 GitHub。本分支不自动创建配置，也不回退到旧的 `test-db.php` 或本机测试库。

## 3. 核对现有表，不要重新导入测试数据

你们已建表并导入数据，因此不要运行本地版的 `setup-local.php` 或导入 `snapshot.sql`。先备份现有库，并核对配套的 20 张表及其字段、外键、状态枚举。

特别确认有 `club_join_applications`、`club_business_documents`、`club_notification_states`。若缺表，先检查 `database/migrations/` 中的建表 SQL，仅补缺失结构；已存在的表不要盲目重建。表数量相同不代表字段完全匹配。

## 4. 从服务器命令行检查连接

在仓库根目录执行：

```sh
php check-server.php
```

此脚本只运行 SELECT，检查当前连接的库名、20 张必要表及社团数据是否存在，不创建表、不导入或修改数据。它只检查必要表是否存在，字段类型和约束仍需与项目结构核对。

显示成功后，再通过你们的服务器网址打开网站，使用服务器已有账号测试登录、库存、申请审批、归还验收和多发票报销。

## 5. 后续更新

网站新操作将保存到配置中的服务器数据库。不同浏览器使用同一网站可共享业务数据。只同步代码不会导入本地测试数据；保留服务器的 `config.local.php`，不要用示例文件覆盖它。

网站已有账号能否登录取决于服务器账号表中的密码哈希。没有修改服务器账号密码，本地测试账号也不会自动出现在服务器库中。


## 2026-11-27 归还字段更新

已有数据库升级前须备份并执行 database/migrations/20261127-return-fields.sql（ALTER 仅执行一次）。新增五个归还字段并回填历史单据，不新建数据库、不覆盖原业务数据。更新后的代码需要这些列；不能只换代码不执行迁移。具体结构见 docs/database-schema.md。
