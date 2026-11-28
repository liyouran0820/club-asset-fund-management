# 社团资产与经费管理系统

**简体中文** · [English](README.en.md)

本网站使用 Tabler、PHP 和 MySQL/MariaDB。

## 社团风采与入社申请更新

“我的社团”包含宣传背景卡片、连续手风琴风采展示和社团详情。成员可以申请加入，社长和系统管理员在“成员管理”审核；社长也可按邮箱或用户编号添加普通成员。社长待办与提醒同步待审申请。工作台包含合并后的新版样式和动效。

部署此版本前，在网站实际连接的项目库执行一次 [`database/migrations/20261124-club-discovery.sql`](../database/migrations/20261124-club-discovery.sql)，只新增入社申请表，原17张表不重建。已有安装不要重新导入整个 `schema.sql` 或测试数据。宣传内容保存为 JSON 和 SVG，不新增风采表。

若需要展示样例社团，可运行 [`database/seed-showcase-clubs.sql`](../database/seed-showcase-clubs.sql)，只补充不存在的社团编号；正式社长由管理员分配。服务器配置及数据库密码须保留原值。本地测试库与启动器不在仓库内。

详见[功能、表模式、查询与部署说明](../docs/club-discovery-guide.txt)。

## 访问网页

- **在线访问**：打开 [社团资产与经费管理系统](https://www.ustitest.com/clubasset)，使用网站账号登录。
- **本地测试**：按下文配置并启动网站，再打开 [本地登录页](http://127.0.0.1:8765/)。

## 服务器部署

将部署包解压到站点现有 `/clubasset/` 对应的目录，确认 `index.html`、`router.php` 和 `.htaccess` 位于同一级。Apache 使用 `.htaccess` 将页面请求交给 PHP 路由，需要启用 `mod_rewrite` 和该目录的 `AllowOverride FileInfo`。其他服务器需保留现有的 PHP 路由配置。

在 Nginx 上启用站点的 PHP 支持。成员工作台通过实际的 `club.php` 文件加载，无需为成员页面添加重写规则。

从含有 `demo/` 的版本升级时，解压覆盖后删除服务器上的旧 `clubasset/demo/` 目录。

保留服务器上的 `api/config.local.php` 或原先已配置的 `test-db.php`。如果服务器没有数据库配置，将 [`api/config.example.php`](api/config.example.php) 复制成 `api/config.local.php`，填入实际的数据库名、用户名和密码。也可通过 PHP 进程的 `CLUB_DB_HOST`、`CLUB_DB_PORT`、`CLUB_DB_NAME`、`CLUB_DB_USER` 和 `CLUB_DB_PASSWORD` 设置。环境变量优先于文件。

## 系统管理员与社团成员

1. 选中新建的项目数据库，导入 [`server-deployment/database/schema.sql`](../server-deployment/database/schema.sql)。建表时会同时创建系统管理员，登录名为 `admin`，邮箱为 `admin@email.com`。
2. 保存最后一条查询返回的 `password`。请使用能显示查询结果的执行方式，例如 phpMyAdmin 的「SQL」页或 MySQL 客户端。重复导入会保留已有账号和密码。
3. 使用 `admin` 和生成的密码登录。系统管理员可以创建社团并指定社长。社长在本社团工作台按注册邮箱添加新人。新人刷新「我的社团」即可进入工作台。

SQL 随机密码功能适用于 MySQL 5.7+ 和 MariaDB 10.10+。如果较早版本的数据库在导入结果中提示使用 PHP，请在 `club-management-static` 运行 `php tools/create-system-admin.php` 生成管理员账号和密码。

系统管理员可以查看全部账号、社团、成员和已入库的业务记录，也可以调整成员角色。已关联历史业务的成员记录保留。社长只能给本社团添加普通成员。

## 连接数据库

打开 [`club-management-static/test-db.php`](test-db.php)，将文件顶部的 `$database`、`$username` 和 `$password` 替换为你的本地数据库名、用户名和密码。如果数据库账号没有设置密码，保留 `$password = '';`。Windows 和 macOS 都可以在 `club-management-static` 目录运行 `php test-db.php` 检查连接。

**测试 17 张核心业务表**：创建新的测试库，导入 [`server-deployment/database/schema.sql`](../server-deployment/database/schema.sql)，将网站数据库配置指向该库，然后在本目录执行：

```sh
php tools/seed-test-data.php
php tools/seed-test-data.php --check
```

这会新增 229 条数据，覆盖全部 17 张表；系统管理员表复用原有 `admin`，不新增管理员。下表中的 5 个账号也包含在数据包中，所有新增账号密码为 `ClubTest2026!`。其余账号、社团角色、业务编号和 README 功能测试入口见 [完整测试说明](../docs/test-data-guide.md)。导入脚本会拒绝非空业务库，已有 `admin@email.com` 的密码不变。完整新表进入共享工作台，不使用旧演示的 `app_slug` 页面映射。

**仅测试旧浏览器演示**：如果演示数据库还没有创建，先将 `CLUB_SEED_PASSWORD` 设为至少 8 个字符的网站测试密码，再在同一目录运行 `php tools/setup-database.php`。该旧脚本执行 [`tools/local-schema.sql`](tools/local-schema.sql)，只建立账号相关的 4 张表，不适用于完整业务库。首次运行时请保存终端显示的管理员随机密码。重复执行会保留已有账号的密码。

在 `club-management-static` 目录运行 `php -S 127.0.0.1:8765 -t . router.php` 启动本地网站。完整数据包用下表任一邮箱和 `ClubTest2026!` 登录；旧演示库使用你设置的 `CLUB_SEED_PASSWORD`。

| 账号 | 邮箱 |
| --- | --- |
| 方晴 | `fang.qing@example.test` |
| 林悦 | `lin.yue@example.test` |
| 陈安 | `chen.an@example.test` |
| 周宁 | `zhou.ning@example.test` |
| 许航 | `xu.hang@example.test` |

## 数据存储

- 登录、注册、社团和成员身份存储在 MySQL 中。「数据库业务」读取共享数据，并将新的采购、借用和领用申请写入对应业务表。
- 使用完整业务库时，物品目录和工作台的可借、可领数量读取 MySQL 库存。跨社团目录显示当前账号也加入的其他社团的非消耗品。
- 成员从「我的社团」进入共用工作台，页面按每个社团的成员角色显示功能。工作台里的单据保存在当前浏览器。
- Git 提交不包含本地数据库、浏览器业务记录或登录会话。

## 主要文件

- `test-db.php`：本地数据库配置和终端连接测试。
- `tools/local-schema.sql`：本地演示的建表语句。
- `tools/setup-database.php`：建库并初始化测试账号。
- `tools/seed-test-data.php`：向完整新库导入全部 17 张表的测试数据，或以 `--check` 核对一致性。
- `assets/club-forms.js`：业务表单、单据显示、权限、工作台和通知。
- `assets/project-ui.js`：导航菜单、语言、主题和共享界面。
- `assets/club-i18n.js`：界面翻译。
- `assets/club-docx.js`：Word 单据下载。
- `assets/club-auth.js`：账号表单和社团卡片。
- `api/auth.php`：登录、注册、当前用户和退出接口。
- `api/bootstrap.php`：数据库连接、会话与成员查询。
- `router.php`：PHP 开发服务器路由与页面访问检查。
- `api/member-workspace.php`：成员工作台的共用页面模板。
- `admin.html`：系统管理员的独立工作台。

当前版本未包含尚未完成的库存预留功能。

## 致谢

网页组件改编自 Tabler，原始许可证见 [`assets/Tabler-LICENSE.txt`](assets/Tabler-LICENSE.txt)。
