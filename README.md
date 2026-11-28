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

## 仓库目录

- [`server-deployment/`](server-deployment/README.md) 存放网站、服务器建表 SQL 和命令行工具。部署时上传其中的 `website/` 内容。
- `database/`、`docs/`：数据库脚本、设计与测试文档。

根目录 README 提供项目概览、目录入口和服务器部署步骤。目录变更时同步更新此处及 `docs/latest-deliverables.md`。

## 运行与数据

- **在线访问**。使用网站账号登录。[社团资产与经费管理系统](http://www.ustitest.com/clubasset/index.html?lang=zh)
- **服务器部署**。上传网站并初始化 MySQL。[部署步骤](#服务器部署)
- **本地测试**。使用服务器版网站连接独立测试库。[测试数据与启动步骤](docs/test-data-guide.md#导入与启动)

网站用 MySQL 存储账号、社团成员身份和共享业务记录。数据库包含 **17 张核心业务表**，以及入社申请、业务单据和通知状态所需的 **3 张表**。[数据库设计](server-deployment/docs/database-schema.md)

## 服务器部署

1. **上传网站。** 将 `server-deployment/website/` 的全部内容上传到服务器的网站目录，包括隐藏文件 `.htaccess`。如果部署在 `/clubasset/`，登录入口是 `/clubasset/index.html`。
2. **配置 MySQL 连接。** 在服务器的网站目录中直接编辑 `api/config.php`，填写数据库地址、端口、库名和网站专用的 MySQL 账号密码。PHP 和 MySQL 在同一台服务器时，通常使用 `127.0.0.1:3306`。真实账号和密码只填写在服务器上的文件中。
3. **导入数据库。** 首次部署时，在 MySQL 创建新库，例如 `comp3013_project`。用 DBeaver 选中该库，执行一份 [建表 SQL](server-deployment/database/schema.sql)，即可创建全部 **20 张表**。如果最后一条查询返回了管理员初始密码，记得保存。使用已有项目库时，先备份并核对表结构，结构齐全时可直接检查连接。
4. **验证部署。** 在服务器上的仓库根目录运行 `php server-deployment/check-server.php`。确认输出的库名正确，并显示 `Required tables present: 20`。然后打开网站验证登录、库存查询和申请流程。

PHP 扩展、Web 服务器路由配置和已有数据库的升级步骤见 [服务器部署说明](server-deployment/README.md)。

## 服务器版测试数据

本地测试使用同一份服务器网站代码，连接独立的 MySQL 测试库。

1. 在 DBeaver 中选中新建的测试库，执行 [建表 SQL](server-deployment/database/schema.sql)，创建全部 **20 张表**。
2. 需要样例记录时，在同一个测试库导入 [测试数据 SQL](database/test-data.sql)。这份脚本覆盖 **17 张核心业务表**，提供 **229 条记录**，包括 8 个账号、3 个社团、60 件实物和采购、借领、报销等业务场景。
3. 在本地的 `server-deployment/website/api/config.php` 中填写测试库连接信息，启动网站并验证业务流程。[测试账号、启动命令和校验步骤](docs/test-data-guide.md)

新增测试账号的密码统一为 `ClubTest2026!`。管理员测试使用测试库中已有的 `admin` 账号和密码。

## 网页前端设计

本项目采用基于 Bootstrap 5 的开源后台模板 Tabler 搭建网页前端。Tabler 采用 MIT 许可证。[Tabler 源码](https://github.com/tabler/tabler) · [MIT 许可证](https://github.com/tabler/tabler/blob/dev/LICENSE)
- 动效借鉴了Web Motion Showcase 纯原生的网页动效灵感库(https://github.com/holynova/web-motion-showcase)

## ER图绘制

本项目使用开源工具 SQL-to-ER，根据 SQL 表结构生成实体关系图（ER 图）。[SQL-to-ER 在线工具](https://ystemsrx.github.io/sql-to-ER/sql2er.html)

## 小组协作

使用 GitHub 管理项目代码、数据库脚本和文档。组员在各自的分支上开发，通过 Pull Request 将改动合并到 `main`。[小组协作规范](CONTRIBUTING.md)

## 云端联调环境

使用阿里云服务器作为小组共享的联调环境。组员通过 SSH 隧道连接云端 MySQL，并使用各自的数据库账号。数据库端口 `3306` 保持对公网关闭。
