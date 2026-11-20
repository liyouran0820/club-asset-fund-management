# 社团资产与经费管理系统

**简体中文** · [English](README.en.md)

本网站使用 Tabler、PHP 和 MySQL/MariaDB。

## 访问网页

- **在线访问**：打开 [社团资产与经费管理系统](https://www.ustitest.com/clubasset)，使用网站账号登录。
- **本地测试**：按下文配置并启动网站，再打开 [本地登录页](http://127.0.0.1:8765/)。

## 服务器部署

将部署包解压到站点现有 `/clubasset/` 对应的目录，确认 `index.html`、`router.php` 和 `.htaccess` 位于同一级。Apache 使用 `.htaccess` 将页面请求交给 PHP 路由，需要启用 `mod_rewrite` 和该目录的 `AllowOverride FileInfo`。其他服务器需保留现有的 PHP 路由配置。上传时保留服务器现有的数据库配置。

## 系统管理员与社团成员

1. 新库导入 [`database/schema.sql`](../database/schema.sql)。现有项目数据库只需导入 [`20261120_add_system_administrators.sql`](../database/migrations/20261120_add_system_administrators.sql)。两份 SQL 都会创建登录名为 `admin`、邮箱为 `admin@email.com` 的系统管理员。
2. 保存首次成功创建时最后一条查询返回的 `password`。重复导入不会改动已有账号或密码。请使用能显示查询结果的导入方式，例如在 phpMyAdmin 的「SQL」页执行迁移，或用 MySQL 客户端导入。
3. 使用 `admin` 和生成的密码登录。系统管理员可以创建社团并指定社长。社长在本社团工作台按注册邮箱添加新人。新人刷新「我的社团」即可进入工作台。

SQL 随机密码功能适用于 MySQL 5.7+ 和 MariaDB 10.10+。旧版数据库或本地演示库可以在完成建表后从 `club-management-static` 运行 `php tools/create-system-admin.php`，首次创建时会生成并显示随机密码。

系统管理员可以查看全部账号、社团、成员和已入库的业务记录，也可以调整成员角色。已关联历史业务的成员记录保留。社长只能给本社团添加普通成员。

## 连接数据库

打开 [`club-management-static/test-db.php`](test-db.php)，将文件顶部的 `$database`、`$username` 和 `$password` 替换为你的本地数据库名、用户名和密码。如果数据库账号没有设置密码，保留 `$password = '';`。Windows 和 macOS 都可以在 `club-management-static` 目录运行 `php test-db.php` 检查连接。

如果数据库还没有创建，先将 `CLUB_SEED_PASSWORD` 设为至少 8 个字符的网站测试密码，再在同一目录运行 `php tools/setup-database.php`。脚本会创建指定数据库，执行 [`tools/local-schema.sql`](tools/local-schema.sql) 建表，并添加测试账号。请为演示使用独立数据库。重复执行会保留已有账号的密码。

在 `club-management-static` 目录运行 `php -S 127.0.0.1:8765 -t . router.php` 启动本地网站。用下表任一邮箱和网站测试密码登录。

| 账号 | 邮箱 |
| --- | --- |
| 方晴 | `fang.qing@example.test` |
| 林悦 | `lin.yue@example.test` |
| 陈安 | `chen.an@example.test` |
| 周宁 | `zhou.ning@example.test` |
| 许航 | `xu.hang@example.test` |

## 数据存储

- 登录、注册、社团和成员身份存储在 MySQL 中。社团工作台读取共享数据库，并将新的采购、借用和领用申请写入对应业务表。
- 「演示工作台」仍使用浏览器本地记录。旧的演示单据不会自动迁移到共享数据库，也不会出现在系统管理的业务记录中。
- Git 提交不包含本地数据库、浏览器业务记录或登录会话。

## 主要文件

- `test-db.php`：本地数据库配置和终端连接测试。
- `tools/local-schema.sql`：本地演示的建表语句。
- `tools/setup-database.php`：建库并初始化测试账号。
- `assets/club-forms.js`：业务表单、单据显示、权限、工作台和通知。
- `assets/project-ui.js`：导航菜单、语言、主题和共享界面。
- `assets/club-i18n.js`：界面翻译。
- `assets/club-docx.js`：Word 单据下载。
- `assets/club-auth.js`：账号表单和社团卡片。
- `api/auth.php`：登录、注册、当前用户和退出接口。
- `api/bootstrap.php`：数据库连接、会话与成员查询。
- `router.php`：PHP 开发服务器路由与页面访问检查。
- `demo/`：测试账号的社团页面，按数据库中的成员身份检查访问权限。

当前版本未包含尚未完成的库存预留功能。

## 致谢

网页组件改编自 Tabler，原始许可证见 [`assets/Tabler-LICENSE.txt`](assets/Tabler-LICENSE.txt)。
