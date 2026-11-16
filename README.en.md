# BNBU_COMP3013_2026_Fall_ManagementSystem_Project

[简体中文](README.md) · **English**

## ER Diagram Creation

The project's ER diagrams are generated from the SQL schema using the open-source tool [SQL-to-ER](https://ystemsrx.github.io/sql-to-ER/sql2er.html).

## Team Collaboration

We use **GitHub** to manage the source code, database scripts, and project documentation. Team members work on separate branches and merge changes into `main` through **pull requests**.

## Cloud Integration Environment

The team uses an **Alibaba Cloud server** as a shared environment for development and integration testing. The project's MySQL database runs on that server. Team members connect from their own computers through an **SSH tunnel** and use individual MySQL accounts to view and update project data. MySQL port `3306` is kept closed to public internet access.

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
