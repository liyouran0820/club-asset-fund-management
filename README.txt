Club Assets and Funds — 静态网站课程作业

打开方式：解压整个文件夹后，用Edge或Chrome双击index.html。不要只复制单个HTML，assets文件夹必须放在旁边。不需要PHP、MySQL、XAMPP、Node或启动端口。

演示账号（密码统一为11111111）：
fang.qing@example.test 普通成员
lin.yue@example.test 社长
chen.an@example.test 物资负责人
zhou.ning@example.test 财务负责人

可直接打开member-dashboard.html、leader-dashboard.html、inventory-dashboard.html、finance-dashboard.html查看对应身份工作台，不要求真实登录。

32个HTML页面覆盖登录、注册表单、我的社团、四种身份的工作台、物品目录筛选、借领、采购入库、报销、报损处理、经费及社长成员管理等。社团风采使用50个社团资料与原图；主要样式、动效和单据界面复用动态网站当前版本。

这是独立静态展示版，界面中的登录、审批、单据及成员操作用于前端演示，不进行真实身份验证，不连接真实数据库。演示单据等数据仅保存在当前浏览器；不同设备不会同步。注册页面展示表单及提交反馈，不创建服务器账号。管理后台和部分复杂业务仅展示前端交互，不等同于动态系统完整的后端业务规则。

技术实现：页面由当前PHP模板导出为HTML；CSS、图片、JS均在assets中；static-data.js包含演示目录和公开测试身份，static-runtime.js在浏览器提供演示数据响应。其余页面交互复用原前端。页面不需要请求真正的PHP接口。

此作业版没有PHP文件、数据库连接配置、真实数据库密码或数据库备份。它与动态项目目录完全分开，没有修改动态网站的功能。

提交：将整个文件夹打包提交，入口标为index.html。不要只交截图或单个HTML。请按老师实际作业要求确认是否允许JavaScript和浏览器本地存储；如果要求完全无脚本页面，需要另行导出纯展示快照。
