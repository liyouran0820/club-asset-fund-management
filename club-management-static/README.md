# 社团资产与经费管理系统

**简体中文** · [English](README.en.md)

本网站使用 Tabler、PHP 和 MySQL/MariaDB。

## 访问网页

- **在线访问**：打开 [社团资产与经费管理系统](https://www.ustitest.com/clubasset)，使用网站账号登录。
- **本地测试**：按下文配置并启动网站，再打开 [本地登录页](http://127.0.0.1:8765/)。

## 服务器部署

将部署包解压到站点现有 `/clubasset/` 对应的目录，确认 `index.html`、`router.php` 和 `.htaccess` 位于同一级。Apache 使用 `.htaccess` 将页面请求交给 PHP 路由，需要启用 `mod_rewrite` 和该目录的 `AllowOverride FileInfo`。其他服务器需保留现有的 PHP 路由配置。上传时保留服务器现有的数据库配置。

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

- 登录、注册、社团和成员身份存储在 MySQL 中。
- 借用、采购、报销、报损、维修、出售、经费流水和通知存储在同一站点的浏览器 localStorage 中。
- Git 提交不包含本地数据库、浏览器业务记录或登录会话。
- 新注册的用户可以登录，加入社团后才会看到社团工作台。当前版本没有成员分配界面。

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
