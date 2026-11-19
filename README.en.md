# Club Asset and Fund Management System

[简体中文](README.md) · **English**

A management website for student clubs that handles purchases, stock receipts, borrowing, consumable requests, repairs, damage reports, and club finances. A single account can belong to multiple clubs. Members choose a club from My Clubs to open the dashboard for their role.

## Features

| Feature | What you can do |
| --- | --- |
| **Accounts and club roles** | Register, sign in, and switch between club memberships. Club members, presidents, inventory managers, and finance officers each have a dashboard and actions for their role. |
| **Inventory lookup** | Browse club inventory, filter by status, and view asset IDs, storage locations, and item details. Members can also find items available to borrow from other clubs. |
| **Borrowing and consumables** | Request to borrow items or receive consumables, and track approval and handover. Inventory managers inspect returned items and record consumables as issued at handover. |
| **Purchasing and stock receipts** | Members submit purchase requests for their club president to approve. Record purchase orders and their line items, then add inventory using the quantities received. |
| **Reimbursements and funds** | Submit a reimbursement against a purchase order and attach an invoice image. Finance officers review requests, record payments, and view the club balance and transactions. |
| **Damage, repair, and sales** | Report damaged or lost items, track repair outcomes, and record sales. Item status updates as each case is processed. |
| **Documents and reminders** | View and download business documents, withdraw pending requests, and see tasks, approval results, and overdue return reminders. The interface supports Chinese and English. |

## Running the site and data storage

- **Online access**. Sign in with your website account. [Club Asset and Fund Management System](https://www.ustitest.com/clubasset)
- **Local testing**. Start local MySQL, follow the setup guide to configure the database and initialize demo accounts, then start PHP from `club-management-static`. [Local setup guide](club-management-static/README.en.md) · [Local sign-in page](http://127.0.0.1:8765/login.html)

The current version uses MySQL for **registration, sign-in, and club memberships**. **Business documents and notifications** are stored in the browser. The full project database schema contains **16 tables**. [Schema SQL](database/schema.sql) · [Database design](docs/database-schema.md)

## Frontend Design

The web interface uses Tabler, an open-source admin dashboard template built on Bootstrap 5 and released under the MIT License. [Tabler source code](https://github.com/tabler/tabler) · [MIT License](https://github.com/tabler/tabler/blob/dev/LICENSE)

## ER Diagram Creation

The project's entity–relationship diagrams are generated from the SQL schema using SQL-to-ER. [SQL-to-ER online tool](https://ystemsrx.github.io/sql-to-ER/sql2er.html)

## Team Collaboration

The team uses GitHub for source code, database scripts, and documentation. Team members work on separate branches and merge changes into `main` through pull requests. [Contribution guide](CONTRIBUTING.md)

## Cloud Integration Environment

An Alibaba Cloud server provides a shared integration environment. Team members connect to the cloud MySQL database through SSH tunnels using individual database accounts. MySQL port `3306` is kept closed to public internet access.
