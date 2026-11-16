# BNBU_COMP3013_2026_Fall_DatabaseManagementSystem_Project

**简体中文** · [English](README.en.md)

## ER图绘制

本项目根据 SQL 表结构绘制 ER 图，使用的开源工具为 [SQL-to-ER](https://ystemsrx.github.io/sql-to-ER/sql2er.html)。

## 小组协作

使用 **GitHub** 管理项目代码、数据库脚本和文档。组员在各自的分支上开发，通过 **Pull Request** 将改动合并到 `main`。

## 云端联调环境

本项目使用**阿里云服务器**作为小组共享的开发联调环境，MySQL 项目数据库运行在该服务器上。组员在各自的电脑上通过 **SSH 隧道**连接云端数据库，使用分配给自己的 MySQL 账号查看和修改项目数据。数据库端口 `3306` 保持对公网关闭。

## Planned Project Structure

```text
.
├── README.md
├── .gitignore
├── app/
├── config.example.php
├── database/
│   ├── schema.sql
│   ├── seed.sql
│   └── generate_data.py
└── docs/
    ├── proposal.md
    ├── er-diagram.drawio
    ├── report/
    └── slides/
```
