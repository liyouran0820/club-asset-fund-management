# Club Assets and Funds

[简体中文](README.md) · **English**

A club asset and fund management website built with Tabler, PHP, and MySQL/MariaDB.

## Club discovery and membership applications

My Clubs now includes image-backed membership cards and a continuous accordion showcase. Members can apply to join; presidents and system administrators review applications in Members. Presidents can also add a registered member by email or user ID. Pending applications appear in president tasks and reminders. Workspace styles and motion effects include the reviewed partner changes.

Before deploying, run [`database/migrations/20261124-club-discovery.sql`](../database/migrations/20261124-club-discovery.sql) against the configured project database. This adds one application table; do not reimport the full schema or test fixtures into an existing installation. Publicity content is stored in JSON and SVG, not another table.

The optional [`database/seed-showcase-clubs.sql`](../database/seed-showcase-clubs.sql) adds missing sample club IDs without replacing existing names. Assign real presidents through administration. Preserve server database configuration; local test databases, launchers and passwords are excluded. See [feature and deployment notes](../docs/club-discovery-guide.txt).

## Website Access

- **Online**: Sign in to the [Club Asset and Fund Management System](https://www.ustitest.com/clubasset) with your website account.
- **Local**: Follow the steps below, then open the [local sign-in page](http://127.0.0.1:8765/).

## Deploy to the Server

Extract the deployment archive into the directory that serves `/clubasset/`. Check that `index.html`, `router.php`, and `.htaccess` are in that directory. On Apache, `.htaccess` requires `mod_rewrite` and `AllowOverride FileInfo` to route pages through PHP. Keep the existing PHP routing on other servers.

Enable PHP for the Nginx site. The member workspace loads directly through `club.php`, so it needs no additional rewrite rule.

When upgrading from a version with a `demo/` directory, remove the old `clubasset/demo/` directory after extracting the new files.

Keep the server's `api/config.local.php` or its previously configured `test-db.php`. If the server has neither configuration file, copy [`api/config.example.php`](api/config.example.php) to `api/config.local.php` and fill in the database name, username, and password. You can also set `CLUB_DB_HOST`, `CLUB_DB_PORT`, `CLUB_DB_NAME`, `CLUB_DB_USER`, and `CLUB_DB_PASSWORD` in the PHP process environment. Environment variables override file settings.

## System Administrators and Club Members

1. Select the newly created project database and import [`server-deployment/database/schema.sql`](../server-deployment/database/schema.sql). The schema creates the system administrator with the sign-in name `admin` and email address `admin@email.com`.
2. Save the `password` from the final query result. Use a method that displays query results, such as the phpMyAdmin SQL tab or the MySQL client. Rerunning the import preserves existing accounts and passwords.
3. Sign in with `admin` and the generated password. The system administrator can create clubs and assign presidents. Presidents can add registered members by email from their club workspaces. New members can refresh My Clubs to enter the workspace.

SQL password generation supports MySQL 5.7+ and MariaDB 10.10+. If an older server reports that PHP is needed, run `php tools/create-system-admin.php` from `club-management-static` to create the account and generate its password.

System administrators can view all accounts, clubs, memberships, and business records in the shared database. They can also change membership roles. Memberships referenced by historical records are retained. Presidents can only add regular members to their own clubs.

## Connect to the Database

Open [`club-management-static/test-db.php`](test-db.php) and replace `$database`, `$username`, and `$password` at the top of the file with your local database name, username, and password. If your database account has no password, leave `$password = '';` as is. On Windows or macOS, run `php test-db.php` from `club-management-static` to check the connection.

If the demo database does not exist yet, set a sample website password of at least eight characters as `CLUB_SEED_PASSWORD`, then run `php tools/setup-database.php` from the same directory. Use a separate database for the demo. The script loads [`tools/local-schema.sql`](tools/local-schema.sql) and creates the sample accounts and system administrator. Save the generated administrator password shown on the first run. Rerunning setup keeps existing account passwords.

To start the local site, run `php -S 127.0.0.1:8765 -t . router.php` from `club-management-static`. To sign in, use one of these email addresses and the sample website password.

| Account | Email |
| --- | --- |
| Fang Qing | `fang.qing@example.test` |
| Lin Yue | `lin.yue@example.test` |
| Chen An | `chen.an@example.test` |
| Zhou Ning | `zhou.ning@example.test` |
| Xu Hang | `xu.hang@example.test` |

## Current data storage

- Login, registration, clubs, and memberships use MySQL. Database Operations reads shared records and saves new purchase, borrowing, and supply requests in the corresponding business tables.
- With the full project schema, the item catalogue and available-stock counts use MySQL inventory. The cross-club catalogue shows non-consumable items from other clubs the current account has joined.
- Members open the shared dashboard from My Clubs. It shows the features for their role in the selected club and saves its documents in the current browser.
- Git commits do not include the local database, browser business records, or login sessions.

## Main files

- `test-db.php`: local database settings and a command-line connection test.
- `tools/local-schema.sql`: table definitions for the local demo.
- `assets/club-forms.js`: business forms, document display, permissions, dashboard, and notifications.
- `assets/project-ui.js`: navigation dropdowns, language/theme controls, and shared UI.
- `assets/club-i18n.js`: interface translation.
- `assets/club-docx.js`: Word document downloads.
- `assets/club-auth.js`: authentication forms and membership cards.
- `api/auth.php`: login, registration, current user, and logout API.
- `api/bootstrap.php`: database connection, session, and membership helpers.
- `router.php`: PHP development router and page access checks.
- `api/member-workspace.php`: shared template for member workspaces.
- `admin.html`: separate workspace for system administrators.
- `tools/setup-database.php`: database and sample-account initialization without a fixed password.

The unfinished stock-reservation change is not included in this running version.

## Credits

UI components are adapted from Tabler. Its runtime assets and original license remain in `assets/Tabler-LICENSE.txt`. The full upstream development checkout is not required to run this application.
