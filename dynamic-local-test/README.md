# 社团资产与经费管理：动态版与本地测试数据库

这是 2026-11-26 的动态网站完整交付分支。入口是 `website/index.html`，需要通过 PHP 服务访问。包含前端、PHP 接口、路由、图片资源、20 张表的结构与测试数据快照，以及初始化和启动脚本。不需要 npm 或前端编译。

**从零配置请看 [同伴本地运行指南](同伴本地运行指南.md)。**

## Windows 快速运行

1. 安装 XAMPP（建议 PHP 8.2、MariaDB 10.4），启动 MySQL。
2. 复制 `website/api/config.example.php` 为同目录下的 `config.local.php`，按自己电脑填写 MySQL 端口、用户名和密码；数据库名保留 `club_partner_test_20261126`。
3. 在本目录打开 PowerShell，执行：

```powershell
& "C:\xampp\php\php.exe" ".\setup-local.php"
powershell -NoProfile -ExecutionPolicy Bypass -File ".\start-local.ps1"
```

4. 打开 <http://127.0.0.1:8770/>，保持启动窗口运行。

初始化脚本只允许创建指定的本地测试库，发现同名数据库会停止，不会覆盖。同伴已有同名库时，先备份，再自行选择继续使用旧库或导入新的独立库。

## 目录

| 路径 | 用途 |
| --- | --- |
| `website/` | 完整网站：HTML、CSS、JS、PHP 与图片 |
| `database/snapshot.sql` | 当前测试库的脱敏快照，包含建表与数据 |
| `database/migrations/` | 已包含在快照中的历史迁移，不需重复运行 |
| `setup-local.php` | 创建本地数据库并导入快照 |
| `start-local.ps1` | 启动本地 PHP 网站 |
| `website/api/config.example.php` | 可公开的本地连接配置示例 |

## 测试账号

所有以下账号密码为 **11111111**。

| 账号 | 测试身份 |
| --- | --- |
| `fang.qing@example.test` | 偶数编号社团普通成员 |
| `sun.he@example.test` | 奇数编号社团普通成员 |
| `lin.yue@example.test` | 偶数编号社团社长 |
| `xu.hang@example.test` | 奇数编号社团社长 |
| `chen.an@example.test` | 全部 50 个社团物资负责人 |
| `zhou.ning@example.test` | 偶数编号社团财务负责人 |
| `luo.ke@example.test` | 奇数编号社团财务负责人 |
| `he.xin@example.test` | 未入社，测试入社申请 |
| `admin` | 系统管理员登录名 |

前 6 个社团已有设备和耗材，可用于借领测试。导出副本中额外账号已替换为 `@example.test` 测试身份，原发票图片已替换为演示占位图，发票号码替换为 `DEMO-编号`。这是测试数据包，不是完整私人备份；不包含真实服务器的数据库配置。原本地测试库与服务器库均未修改。

## 当前业务

- 本社社长、物资负责人借领本社物资免审批；跨社团借领走所属社团审批和发放。
- 多采购单批量入库，每个采购单分别生成入库单。
- 归还申报好／坏／丢，物资负责人验收；确认损坏后另选维修或不可修。
- 报销支持逐张填写发票号码、日期、金额和图片，合计校验后存入发票表；财务可驳回并填写理由。
- 社长出售物品填写售价，自动生成关联出售单的收入流水。
- 新业务与通知已读状态存入 MySQL；主题、语言等偏好留在浏览器。

各自导入后的数据库相互独立，Git 更新代码不会自动同步业务数据。需要一人申请、另一人实时审批时，两人必须使用同一个测试网站与数据库，详见运行指南。


## 2026-11-27 归还字段更新

已有数据库升级前须备份并执行 database/migrations/20261127-return-fields.sql（ALTER 仅执行一次）。新增五个归还字段并回填历史单据，不新建数据库、不覆盖原业务数据。更新后的代码需要这些列；不能只换代码不执行迁移。具体结构见 docs/database-schema.md。
