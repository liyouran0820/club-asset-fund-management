# 社团资产与经费管理系统

**简体中文** · [English](README.en.md)

面向高校社团的管理网站，集中处理资产采购、入库、借用、耗材领用、维修报损和经费收支。一个账号可以加入多个社团，在「我的社团」里选择身份，进入对应的工作台。

## 系统功能

| 功能 | 可以完成的操作 |
| --- | --- |
| **账号与社团角色** | 注册、登录和切换社团身份。普通成员、社长、物资负责人和财务负责人各有对应的工作台和操作入口。 |
| **资产查询** | 浏览本社团库存，按物品状态筛选，查看资产编号、存放位置和详情。成员也可以查找其他社团可借用的物品。 |
| **借用与耗材领用** | 提交借用或领用申请，跟进审批和发放结果。借用物品归还后由物资负责人验收，耗材发放后记录为已领用。 |
| **采购与入库** | 成员提交采购申请，社长审批。实际采购后登记采购单和明细，再按实收数量办理入库。 |
| **报销与经费** | 关联采购单提交报销并上传发票图片。财务负责人审核和登记付款，查看社团余额及收支流水。 |
| **报损、维修与出售** | 登记损坏或丢失，跟进维修结果，记录物品出售。物品状态随处理进度更新。 |
| **单据与提醒** | 在线查看和下载业务单据，撤回待审批申请，查看待办、审批结果和逾期归还提醒。界面支持中英文切换。 |

## 业务流程

### 采购申请、入库与报销

采购单登记后，入库和报销各自办理。

```mermaid
flowchart TD
    A(["成员提交采购申请"]) --> B{"社长审批"}
    B -->|驳回| X(["填写驳回理由，申请结束"])
    B -->|通过| C["采购经办人实际采购并登记采购单"]
    D(["社长可直接采购"]) --> C

    C --> E(["物资负责人按采购明细办理入库"])
    C --> F["采购经办人关联采购单提交报销<br/>填写发票信息并上传图片"]
    F --> G{"财务负责人审核"}
    G -->|驳回| H["填写驳回理由，退回经办人"]
    H -->|修改后重新提交| F
    G -->|通过| I["财务负责人确认付款"]
    I --> J(["报销标记为已付款<br/>系统生成采购支出流水"])
```

### 借用与领用

```mermaid
flowchart TD
    A(["从物品目录选择一件物品"]) --> B{"社长或物资负责人<br/>借领本社物品？"}
    B -->|是| C["直接登记发放"]
    B -->|否| D["提交借领申请"]
    D --> E{"物资所属社团社长审批"}
    D -->|申请人撤回| X(["申请结束，释放物品"])
    E -->|驳回并填写理由| X
    E -->|通过| F["物资负责人发放"]

    C --> G{"借用还是领用？"}
    F --> G
    G -->|领用消耗品| H(["记录为已领用，流程结束"])
    G -->|借用非消耗品| K["借用人申报归还<br/>选择完好、损坏或丢失"]

    K --> L{"物资负责人验收"}
    L -->|完好| M(["登记归还，物品恢复可用"])
    L -->|丢失| O(["登记丢失报损，进入报废档案"])
    L -->|损坏| N["关联报损单"]
    N -->|转维修| P{"维修结果"}
    P -->|修复完好| M
    P -->|修复不完好| R(["确认报损，物品进入报废档案"])
    N -->|确认不可修| R
```

## 仓库目录

- [`server-deployment/`](server-deployment/README.md) 存放网站、服务器建表 SQL 和命令行工具。部署时上传其中的 `website/` 内容。
- `database/`、`docs/`：数据库脚本、设计与测试文档。

根目录 README 提供项目概览、目录入口和部署步骤。目录变更时同步更新此处及 `docs/latest-deliverables.md`。

## 运行与数据

- **在线访问**。使用网站账号登录。[社团资产与经费管理系统](http://www.ustitest.com/clubasset/index.html?lang=zh)
- **服务器部署**。上传网站并初始化 MySQL。[部署步骤](#服务器部署)
- **本地部署**。使用 XAMPP 在本机运行网站。[本地部署教程](#本地-xampp-部署)

网站用 MySQL 存储账号、社团成员身份和共享业务记录。数据库包含 **17 张核心业务表**，以及入社申请、业务单据和通知状态所需的 **3 张表**。[数据库设计](server-deployment/docs/database-schema.md)

## 服务器部署

1. **上传网站。** 将 `server-deployment/website/` 的全部内容上传到服务器的网站目录，包括隐藏文件 `.htaccess`。如果部署在 `/clubasset/`，登录入口是 `/clubasset/index.html`。
2. **配置 MySQL 连接。** 在服务器的网站目录中直接编辑 `api/config.php`，填写数据库地址、端口、库名和网站专用的 MySQL 账号密码。PHP 和 MySQL 在同一台服务器时，通常使用 `127.0.0.1:3306`。真实账号和密码只填写在服务器上的文件中。
3. **导入数据库。** 首次部署时，在 MySQL 创建新库，库名可自定，例如 `clubasset_db`。用 DBeaver 选中该库，依次执行 [建表 SQL](server-deployment/database/schema.sql) 和 [业务完整性迁移](server-deployment/database/migrations/20261129-business-integrity.sql)。建表后若返回初始管理员密码，请保存。已有库按 [迁移步骤](server-deployment/README.md#3-导入或核对数据库) 升级。
4. **验证部署。** 在服务器上的仓库根目录运行 `php server-deployment/check-server.php`。确认输出的库名正确，并显示 `Required tables present: 20`。然后打开网站验证登录、库存查询和申请流程。

PHP 扩展、Web 服务器路由配置和已有数据库的升级步骤见 [服务器部署说明](server-deployment/README.md)。

## 本地 XAMPP 部署

### 1. 启动 XAMPP

使用包含 PHP 8.1 或以上版本的 XAMPP，在控制面板启动 **Apache** 和 **MySQL**。确认 PHP 启用了 `pdo_mysql`、`fileinfo` 和 `mbstring`。[XAMPP Windows 说明](https://www.apachefriends.org/faq_windows.html) · [XAMPP macOS 说明](https://www.apachefriends.org/faq_osx.html)

### 2. 创建并导入数据库

打开 [phpMyAdmin](http://localhost/phpmyadmin/)，创建一个数据库，库名可自定，例如 `clubasset_db`。选中该库，执行 [建表 SQL](server-deployment/database/schema.sql)，再用 DBeaver 的原生脚本执行或 MySQL 命令行执行 [业务完整性迁移](server-deployment/database/migrations/20261129-business-integrity.sql)。建表后若返回初始管理员密码，请保存。

### 3. 配置并复制网站

直接编辑 `server-deployment/website/api/config.php`，填写上一步创建的库名，以及本机数据库的地址、端口、用户名和密码。数据库与 Apache 同在本机时，通常使用 `127.0.0.1:3306`。

将 `server-deployment/website/` **里面的全部文件**复制到 XAMPP 的 `htdocs/clubasset/`，包括隐藏文件 `.htaccess`。复制后，`index.html`、`router.php` 和 `.htaccess` 应位于同一级。Apache 需启用 `mod_rewrite`，并允许该目录的 `.htaccess` 生效。[Apache 路由模块说明](https://httpd.apache.org/docs/2.4/mod/mod_rewrite.html)

### 4. 打开网站

访问 [本地登录页](http://localhost/clubasset/index.html)，使用 `admin` 和初始化时获得的密码登录。管理员可以创建社团并分配社长。

如果建表结果提示用 PHP 创建管理员，请在仓库根目录运行 `php server-deployment/tools/create-system-admin.php`。如果终端找不到 `php`，用 XAMPP 安装目录里的 PHP 执行该命令。

## 网页前端设计

本项目采用基于 Bootstrap 5 的开源后台模板 Tabler 搭建网页前端。Tabler 采用 MIT 许可证。[Tabler 源码](https://github.com/tabler/tabler) · [MIT 许可证](https://github.com/tabler/tabler/blob/dev/LICENSE)
- 动效借鉴了Web Motion Showcase 纯原生的网页动效灵感库(https://github.com/holynova/web-motion-showcase)

## ER图绘制

本项目使用开源工具 SQL-to-ER，根据 SQL 表结构生成实体关系图（ER 图）。[SQL-to-ER 在线工具](https://ystemsrx.github.io/sql-to-ER/sql2er.html)

## 小组协作

使用 GitHub 管理项目代码、数据库脚本和文档。组员在各自的分支上开发，通过 Pull Request 将改动合并到 `main`。[小组协作规范](CONTRIBUTING.md)

## 云端联调环境

使用阿里云服务器作为小组共享的联调环境。组员通过 SSH 隧道连接云端 MySQL，并使用各自的数据库账号。数据库端口 `3306` 保持对公网关闭。
