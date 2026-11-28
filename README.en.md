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

## Repository layout

- [`static-coursework/`](static-coursework/): standalone static pages and assets; open `static-coursework/index.html`. No database connection.
- [`server-deployment/`](server-deployment/README.md): dynamic server edition; upload the contents of its `website/` directory.
- [`dynamic-local-test/`](dynamic-local-test/README.md): dynamic website, local test database, and setup guide.
- [`club-management-static/`](club-management-static/README.en.md): original website and setup instructions.
- `database/` and `docs/`: SQL scripts, design, and testing documentation.

This README provides the project overview, directory links, and server deployment steps. Update this section and `docs/latest-deliverables.md` when paths change.

## Running the site and data storage

- **Online access**. Sign in with your website account. [Club Asset and Fund Management System](http://www.ustitest.com/clubasset/index.html?lang=zh)
- **Server deployment**. Upload the website and set up MySQL. [Deployment steps](#server-deployment)
- **Local testing**. Start local MySQL, follow the setup guide to configure the database and initialize demo accounts, then start PHP from `club-management-static`. [Local setup guide](club-management-static/README.en.md) · [Local sign-in page](http://127.0.0.1:8765/)

The local testing version uses MySQL for **registration, sign-in, club memberships, and shared workspace records**. The shared workspace supports record queries and purchase, borrowing, and consumable request submissions. Full approval, handover, repair, formatted document, and notification interactions still run in that version's browser demo workspace. The server database has **17 core tables** and **3 additional tables** for membership applications, documents, and notification state. [Database design](docs/database-schema.md)

## Server deployment

1. **Upload the website.** Upload everything in `server-deployment/website/` to the server's website directory, including the hidden `.htaccess` file. If you deploy under `/clubasset/`, the sign-in page is at `/clubasset/index.html`.
2. **Configure the MySQL connection.** Edit `api/config.php` in the deployed website directory. Enter the database host, port, database name, and MySQL credentials for the website. If PHP and MySQL run on the same server, the usual address is `127.0.0.1:3306`. Enter real credentials only in the server copy.
3. **Import the database schema.** For a new installation, create a MySQL database such as `comp3013_project`. Select it in DBeaver and run the [schema SQL file](server-deployment/database/schema.sql) to create all **20 tables**. Save the initial administrator password if the final query returns one. For an existing database, back it up and check its schema first. If the required structure is in place, proceed to the connection check.
4. **Verify the deployment.** Run `php server-deployment/check-server.php` from the repository root on the server. Check that it reports the correct database name and displays `Required tables present: 20`. Then open the site and verify sign-in, inventory lookup, and request workflows.

See the [server deployment guide (Chinese)](server-deployment/README.md) for PHP extensions, web server routing, and upgrades of existing databases.

## Full database test data

[Test SQL](database/test-data.sql) covers the **17 core tables**, adding **229 rows**, including 8 accounts, 3 clubs, 60 inventory units, and purchasing, receipts, reimbursements, invoice images, loans, consumables, repairs, write-offs, sales, and fund transactions. Import `server-deployment/database/schema.sql` into a fresh test database first, then follow the [accounts, import instructions, and feature checklist (Chinese)](docs/test-data-guide.md). All new fixture accounts use `ClubTest2026!`. Administrator tests reuse the existing `admin` account and its original password; no administrator is added.

The guide maps each feature above to its current database or browser-demo test entry point and identifies operations that still need backend integration. Importing fixtures does not implement missing interfaces.

## Frontend Design

The web interface uses Tabler, an open-source admin dashboard template built on Bootstrap 5 and released under the MIT License. [Tabler source code](https://github.com/tabler/tabler) · [MIT License](https://github.com/tabler/tabler/blob/dev/LICENSE)

## ER Diagram Creation

The project's entity–relationship diagrams are generated from the SQL schema using SQL-to-ER. [SQL-to-ER online tool](https://ystemsrx.github.io/sql-to-ER/sql2er.html)

## Team Collaboration

The team uses GitHub for source code, database scripts, and documentation. Team members work on separate branches and merge changes into `main` through pull requests. [Contribution guide](CONTRIBUTING.md)

## Cloud Integration Environment

An Alibaba Cloud server provides a shared integration environment. Team members connect to the cloud MySQL database through SSH tunnels using individual database accounts. MySQL port `3306` is kept closed to public internet access.
