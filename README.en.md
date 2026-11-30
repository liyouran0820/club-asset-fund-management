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

## Workflows

### Purchase requests, stock receipts, and reimbursements

Once the purchase order is recorded, the stock receipt and reimbursement can proceed independently.

```mermaid
flowchart TD
    A(["Member submits a purchase request"]) --> B{"Club president reviews"}
    B -->|Rejects| X(["Records the reason and closes the request"])
    B -->|Approves| C["Buyer makes the purchase<br/>and records the purchase order"]
    D(["Club president can purchase directly"]) --> C

    C --> E(["Inventory manager receives stock<br/>by purchase line"])
    C --> F["Buyer submits a reimbursement against the order<br/>with invoice details and images"]
    F --> G{"Finance officer reviews"}
    G -->|Rejects| H["Records the reason and returns the request"]
    H -->|Buyer revises and resubmits| F
    G -->|Approves| I["Finance officer confirms payment"]
    I --> J(["Reimbursement marked as paid<br/>System records the purchase expense"])
```

### Borrowing and consumable requests

```mermaid
flowchart TD
    A(["Choose an item from the inventory"]) --> B{"President or inventory manager<br/>requesting an item from their own club?"}
    B -->|Yes| C["Record handover directly"]
    B -->|No| D["Submit a borrow or consumable request"]
    D --> E{"Owning club president reviews"}
    D -->|Requester withdraws| X(["Close the request and release the item"])
    E -->|Rejects and records the reason| X
    E -->|Approves| F["Inventory manager hands over the item"]

    C --> G{"Borrowing or consumable issue?"}
    F --> G
    G -->|Consumable issue| H(["Mark the consumable as collected"])
    G -->|Borrowing| K["Borrower reports the return<br/>and selects intact, damaged, or lost"]

    K --> L{"Inventory manager inspects the return"}
    L -->|Intact| M(["Record the return and make the item available"])
    L -->|Lost| O(["File a loss report and write off the item"])
    L -->|Damaged| N["Link a damage report"]
    N -->|Send for repair| P{"Repair result"}
    P -->|Repaired| M
    P -->|Still damaged| R(["Confirm the damage and write off the item"])
    N -->|Beyond repair| R
```

## Repository layout

- [`server-deployment/`](server-deployment/README.md) contains the website, server schema, and command-line tools. To deploy, upload the contents of its `website/` directory.
- `database/` and `docs/`: SQL scripts, design, and testing documentation.

This README provides the project overview, directory links, and deployment steps. Update this section and `docs/latest-deliverables.md` when paths change.

## Running the site and data storage

- **Online access**. Sign in with your website account. [Club Asset and Fund Management System](http://www.ustitest.com/clubasset/index.html?lang=zh)
- **Server deployment**. Upload the website and set up MySQL. [Deployment steps](#server-deployment)
- **Local deployment**. Run the website on your computer with XAMPP. [Local setup guide](#local-xampp-setup)

The site stores accounts, club memberships, and shared business records in MySQL. The database has **17 core tables** and **3 additional tables** for membership applications, business documents, and notification state. [Database design (Chinese)](server-deployment/docs/database-schema.md)

## Server deployment

1. **Upload the website.** Upload everything in `server-deployment/website/` to the server's website directory, including the hidden `.htaccess` file. If you deploy under `/clubasset/`, the sign-in page is at `/clubasset/index.html`.
2. **Configure the MySQL connection.** Edit `api/config.php` in the deployed website directory. Enter the database host, port, database name, and MySQL credentials for the website. If PHP and MySQL run on the same server, the usual address is `127.0.0.1:3306`. Enter real credentials only in the server copy.
3. **Import the database schema.** For a new installation, create a MySQL database with a name of your choice, such as `clubasset_db`. Select it in DBeaver and run the [base schema](server-deployment/database/schema.sql), then run the [business integrity migration](server-deployment/database/migrations/20261129-business-integrity.sql). Save the initial administrator password if the schema returns one. For an existing database, follow the [upgrade steps](server-deployment/README.md#3-导入或核对数据库).
4. **Verify the deployment.** Run `php server-deployment/check-server.php` from the repository root on the server. Check that it reports the correct database name and displays `Required tables present: 20`. Then open the site and verify sign-in, inventory lookup, and request workflows.

See the [server deployment guide (Chinese)](server-deployment/README.md) for PHP extensions, web server routing, and upgrades of existing databases.

## Local XAMPP setup

### 1. Start XAMPP

Use XAMPP with PHP 8.1 or later. Start **Apache** and **MySQL** in the XAMPP control panel and check that PHP has `pdo_mysql`, `fileinfo`, and `mbstring` enabled. [XAMPP for Windows](https://www.apachefriends.org/faq_windows.html) · [XAMPP for macOS](https://www.apachefriends.org/faq_osx.html)

### 2. Create and initialize the database

Open [phpMyAdmin](http://localhost/phpmyadmin/) and create a database with a name of your choice, such as `clubasset_db`. Select it and run the [base schema](server-deployment/database/schema.sql). Run the [business integrity migration](server-deployment/database/migrations/20261129-business-integrity.sql) using DBeaver’s native script execution or the MySQL command-line client. Save the initial administrator password if the schema returns one.

### 3. Configure and copy the website

Edit `server-deployment/website/api/config.php` and enter the database name you chose in the previous step, along with the local database host, port, username, and password. When the database and Apache run on the same computer, the usual address is `127.0.0.1:3306`.

Copy **the contents of** `server-deployment/website/` to XAMPP's `htdocs/clubasset/` directory, including the hidden `.htaccess` file. Check that `index.html`, `router.php`, and `.htaccess` are at the same level. Apache must load `mod_rewrite` and allow the site's `.htaccess` rules. [Apache rewrite module documentation](https://httpd.apache.org/docs/2.4/mod/mod_rewrite.html)

### 4. Open the website

Open the [local sign-in page](http://localhost/clubasset/index.html). Sign in as `admin` with the password from database initialization. The administrator can create clubs and assign club presidents.

If the schema import prompts you to use PHP to create the administrator, run `php server-deployment/tools/create-system-admin.php` from the repository root. If `php` is unavailable in your terminal, use the PHP executable in your XAMPP installation.

## Frontend Design

The web interface uses Tabler, an open-source admin dashboard template built on Bootstrap 5 and released under the MIT License. [Tabler source code](https://github.com/tabler/tabler) · [MIT License](https://github.com/tabler/tabler/blob/dev/LICENSE)

## ER Diagram Creation

The project's entity–relationship diagrams are generated from the SQL schema using SQL-to-ER. [SQL-to-ER online tool](https://ystemsrx.github.io/sql-to-ER/sql2er.html)

## Team Collaboration

The team uses GitHub for source code, database scripts, and documentation. Team members work on separate branches and merge changes into `main` through pull requests. [Contribution guide](CONTRIBUTING.md)

## Cloud Integration Environment

An Alibaba Cloud server provides a shared integration environment. Team members connect to the cloud MySQL database through SSH tunnels using individual database accounts. MySQL port `3306` is kept closed to public internet access.
