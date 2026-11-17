# 社团资产与经费管理系统

**简体中文** · [English](README.en.md)

## 网页前端设计

本项目采用基于 Bootstrap 5 的开源后台模板 Tabler 搭建网页前端。Tabler 采用 MIT 许可证。

[Tabler 源码](https://github.com/tabler/tabler) · [MIT 许可证](https://github.com/tabler/tabler/blob/dev/LICENSE)

## ER图绘制

本项目使用开源工具 SQL-to-ER，根据 SQL 表结构生成实体关系图（ER 图）。

[SQL-to-ER 在线工具](https://ystemsrx.github.io/sql-to-ER/sql2er.html)

## 小组协作

使用 **GitHub** 管理项目代码、数据库脚本和文档。组员在各自的分支上开发，通过 **Pull Request** 将改动合并到 `main`。

## 云端联调环境

本项目使用**阿里云服务器**作为小组共享的开发联调环境，MySQL 项目数据库运行在该服务器上。组员在各自的电脑上通过 **SSH 隧道**连接云端数据库，使用分配给自己的 MySQL 账号查看和修改项目数据。数据库端口 `3306` 保持对公网关闭。
