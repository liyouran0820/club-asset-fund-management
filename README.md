# 社团资产与经费管理：静态网站作业

这是独立静态分支 `codex/static-coursework-20261126`。下载整个分支后，使用 Edge 或 Chrome 双击 `index.html` 即可打开，不需要 PHP、MySQL、Node 或启动端口。HTML 与 `assets` 必须放在一起。

32 个 HTML 页面覆盖登录、我的社团、四种身份工作台、物品目录、借领、采购入库、报销、报损、经费及社长成员管理；包含 50 个社团的风采展示。

## 演示账号

密码均为 `11111111`：

- `fang.qing@example.test`：普通成员
- `lin.yue@example.test`：社长
- `chen.an@example.test`：物资负责人
- `zhou.ning@example.test`：财务负责人

也可直接打开 `member-dashboard.html`、`leader-dashboard.html`、`inventory-dashboard.html`、`finance-dashboard.html`。

动态版的样式与主要表单交互已同步，包括批量入库、多张发票录入、财务驳回和已出售目录。静态版在当前浏览器模拟业务、保存演示数据，不做真实身份校验，不连接数据库；不能作为真实动态系统部署。换电脑不会同步演示数据。

需要 PHP 和真实数据库的动态版本，请切换至 `codex/dynamic-local-test-20261126` 并阅读其中的本地运行指南。

更多静态提交说明见 `README.txt`。提交课程作业时打包整个分支内容，入口注明 `index.html`。
