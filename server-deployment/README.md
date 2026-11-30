# 社团网站：服务器部署版

本目录包含动态网站、服务器数据库配置文件、完整建表 SQL 和连接检查脚本。

## 1. 上传网站

将 `server-deployment/website/` 的全部内容上传到服务器网站目录，包括隐藏文件 `.htaccess`。若站点通过 `/clubasset/` 访问，上传后的入口为 `/clubasset/index.html`。

使用 PHP 8.1 或以上版本，启用 `pdo_mysql`、`fileinfo` 和 `mbstring`。Apache 需启用 mod_rewrite 并允许 `.htaccess` 生效。Nginx 需将页面和 API 请求交给由 PHP-FPM 执行的 `router.php`。数据库脚本和文档保存在公开网站目录之外。正式环境关闭 PHP display_errors，将错误写入服务器日志。

## 2. 配置服务器 MySQL

在服务器的网站目录中直接编辑 `api/config.php`，填写数据库地址、端口、库名和网站专用的 MySQL 账号密码。

```php
<?php
return [
    'host' => '127.0.0.1',
    'port' => 3306,
    'database' => 'clubasset_db',
    'username' => '网站专用的MySQL账号',
    'password' => '该账号的实际密码',
];
```

- PHP 和 MySQL 在同一台服务器：通常使用 `127.0.0.1:3306`。这指服务器自身，不是浏览网页的本地电脑。
- PHP 和 MySQL 分开：填写 PHP 服务器能访问的数据库内网地址和实际端口，并配置对应账号访问权限。
- DBeaver 只是管理工具。DBeaver 的 SSH 隧道不会自动共享给 PHP；若它显示 localhost 转发端口，不能直接照搬到服务器配置。
- 也支持 `CLUB_DB_HOST`、`CLUB_DB_PORT`、`CLUB_DB_NAME`、`CLUB_DB_USER`、`CLUB_DB_PASSWORD` 环境变量；它们优先于配置文件。PHP-FPM 的环境需在服务配置中传递并重启，单独在 SSH 终端 export 不代表 Web PHP 已获得这些变量。
- 真实凭据只填写在服务器上的 `api/config.php`，仓库中的文件保留占位值。旧部署的 `api/config.local.php` 在新版文件的用户名和密码均为占位值时仍可使用。

## 3. 导入或核对数据库

**已有数据库升级**

1. 暂停网站的业务写入，用有建表、索引、触发器、视图和存储过程权限的数据库账号连接。先备份现有库，备份包含数据、表结构和触发器。用 `SELECT DATABASE(), VERSION();` 核对当前库名和版本。升级脚本已在 MySQL 5.7.44 和 MariaDB 11.4 上验证，采购数量由触发器校验。
2. 如果借用明细表没有 `return_inspection_notes`，先执行一次 [归还字段升级脚本](database/migrations/20261127-return-fields.sql)。
3. 打开并执行 [迁移前检查 SQL](database/migrations/20261129-business-integrity-preflight.sql)。按结果中的 `check_name` 和 `record_id` 核对数据。重复付款要先对照实际转账和凭证，确定正确金额及流水。检查结果清空后再迁移。
4. 执行一次 [业务完整性迁移](database/migrations/20261129-business-integrity.sql)。在 phpMyAdmin 选中项目库，从 **导入** 上传整个 SQL 文件。在 DBeaver 用 **Execute SQL Script natively** 执行整个文件，也可用 MySQL/MariaDB 命令行客户端。保留脚本中的 `DELIMITER`，遇到首个错误时停止。迁移含自动提交的 DDL，若中途出错，保留报错并检查已完成的语句，确认恢复方案后再继续。[phpMyAdmin 导入说明](https://docs.phpmyadmin.net/en/latest/import_export.html#import) · [DBeaver 原生脚本执行](https://dbeaver.com/docs/dbeaver/SQL-Execution/)
5. 执行 `SELECT revision FROM club_business_integrity_version;`，应返回 `1`。运行 [全库完整性检查 SQL](../database/business-integrity-checks.sql)。`error` 需要核对，`needs_verification` 代表旧记录缺少当时的角色凭证。然后上传新版 `website/`、保留实际数据库配置，检查付款、入库及发放流程后恢复业务写入。

已有库升级只执行对应迁移。日常采购、入库和付款从网站单据操作，付款在对应报销单点击「确认实际付款并记账」。

若 MySQL 5.7 在创建触发器时报 `#1419`，请让具有 `SUPER` 和项目库所需权限的数据库管理员执行。当前迁移先创建首个触发器，再修改业务表。若已执行旧版迁移，在重新导入前先核对既有列、索引和触发器，对已完成的表结构从中断处继续。[MySQL 5.7 二进制日志与触发器权限](https://docs.oracle.com/cd/E17952_01/mysql-5.7-en/stored-programs-logging.html)

**新数据库**

创建并选中新库，先执行 [建表 SQL](database/schema.sql)，再执行 [业务完整性迁移](database/migrations/20261129-business-integrity.sql)。建表会创建 20 张表。若最后返回初始管理员密码，请保存。若数据库提示使用 PHP 创建管理员，配置连接后从仓库根目录运行 `php server-deployment/tools/create-system-admin.php`。

演示数据请使用单独的测试库，在建表后、业务完整性迁移前导入。[测试数据指南](../docs/test-data-guide.md)

## 4. 从服务器命令行检查连接

从仓库根目录运行以下命令。

```sh
php server-deployment/check-server.php
```

检查输出中的库名和社团数量，并确认显示 `Required tables present: 20` 和 `Business integrity migration: 1`。脚本以只读方式检查连接、表和迁移。

显示成功后，再通过你们的服务器网址打开网站，使用服务器已有账号测试登录、库存、申请审批、归还验收和多发票报销。

## 5. 后续更新

网站新操作将保存到配置中的服务器数据库。不同浏览器使用同一网站可共享业务数据。更新网站代码时，保留服务器上已经填好的 `api/config.php`。

网站已有账号能否登录取决于服务器账号表中的密码哈希。没有修改服务器账号密码，本地测试账号也不会自动出现在服务器库中。
