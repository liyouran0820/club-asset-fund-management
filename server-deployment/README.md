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

首次部署时，在 MySQL 创建项目数据库，库名可自定，例如 `clubasset_db`，并将所选库名填入 `api/config.php`。用 DBeaver 等客户端选中该数据库，执行 [完整建表 SQL](database/schema.sql)。这一份文件会创建服务器版所需的 20 张表，包括新版的归还字段。若最后一条查询显示已创建管理员，保存其中的初始密码。

如果数据库版本不支持 SQL 生成管理员密码，在配置好连接后，从仓库根目录运行 `php server-deployment/tools/create-system-admin.php`，保存首次运行返回的密码。

使用已有项目库时，先备份并按建表 SQL 核对字段、外键和状态枚举。缺表时，可在确认现有结构兼容后执行同一份建表 SQL，通过 `CREATE TABLE IF NOT EXISTS` 补建缺表。如果已有借用明细表仍缺新版归还字段，补齐相关表后执行一次 [归还字段升级脚本](database/migrations/20261127-return-fields.sql)，新增五个字段并回填历史单据。[数据库结构说明](docs/database-schema.md)

演示数据请导入单独的测试库。[测试数据指南](../docs/test-data-guide.md)

## 4. 从服务器命令行检查连接

从仓库根目录运行以下命令。

```sh
php server-deployment/check-server.php
```

检查输出中的库名和社团数量，并确认显示 `Required tables present: 20`。脚本以只读方式检查连接和表名。

显示成功后，再通过你们的服务器网址打开网站，使用服务器已有账号测试登录、库存、申请审批、归还验收和多发票报销。

## 5. 后续更新

网站新操作将保存到配置中的服务器数据库。不同浏览器使用同一网站可共享业务数据。更新网站代码时，保留服务器上已经填好的 `api/config.php`。

网站已有账号能否登录取决于服务器账号表中的密码哈希。没有修改服务器账号密码，本地测试账号也不会自动出现在服务器库中。
