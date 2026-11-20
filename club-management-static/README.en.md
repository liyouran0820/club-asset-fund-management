# Club Assets and Funds

[简体中文](README.md) · **English**

A club asset and fund management website built with Tabler, PHP, and MySQL/MariaDB.

## Website Access

- **Online**: Sign in to the [Club Asset and Fund Management System](https://www.ustitest.com/clubasset) with your website account.
- **Local**: Follow the steps below, then open the [local sign-in page](http://127.0.0.1:8765/).

## Deploy to the Server

Extract the deployment archive into the directory that serves `/clubasset/`. Check that `index.html`, `router.php`, and `.htaccess` are in that directory. On Apache, `.htaccess` requires `mod_rewrite` and `AllowOverride FileInfo` to route pages through PHP. Keep the existing PHP routing on other servers and preserve the server's database settings when uploading.

## System Administrators and Club Members

1. Import [`database/schema.sql`](../database/schema.sql) for a fresh database. For an existing project database, import only [`20261120_add_system_administrators.sql`](../database/migrations/20261120_add_system_administrators.sql). Either file creates the system administrator with the sign-in name `admin` and email address `admin@email.com`.
2. Save the `password` from the final query result when the account is first created. Rerunning the import preserves existing accounts and passwords. Use an import method that shows query results, such as the phpMyAdmin SQL tab for the migration or the MySQL client.
3. Sign in with `admin` and the generated password. The system administrator can create clubs and assign presidents. Presidents can add registered members by email from their club workspaces. New members can refresh My Clubs to enter the workspace.

SQL password generation supports MySQL 5.7+ and MariaDB 10.10+. On older servers or in the local demo database, create the tables first, then run `php tools/create-system-admin.php` from `club-management-static` to generate and display the password once.

System administrators can view all accounts, clubs, memberships, and business records in the shared database. They can also change membership roles. Memberships referenced by historical records are retained. Presidents can only add regular members to their own clubs.

## Connect to the Database

Open [`club-management-static/test-db.php`](test-db.php) and replace `$database`, `$username`, and `$password` at the top of the file with your local database name, username, and password. If your database account has no password, leave `$password = '';` as is. On Windows or macOS, run `php test-db.php` from `club-management-static` to check the connection.

If the database does not exist yet, set a sample website password of at least eight characters as `CLUB_SEED_PASSWORD`, then run `php tools/setup-database.php` from the same directory. The script creates the selected database, loads [`tools/local-schema.sql`](tools/local-schema.sql), and adds the sample accounts. Use a separate database for the demo. Rerunning setup keeps existing account passwords.

To start the local site, run `php -S 127.0.0.1:8765 -t . router.php` from `club-management-static`. To sign in, use one of these email addresses and the sample website password.

| Account | Email |
| --- | --- |
| Fang Qing | `fang.qing@example.test` |
| Lin Yue | `lin.yue@example.test` |
| Chen An | `chen.an@example.test` |
| Zhou Ning | `zhou.ning@example.test` |
| Xu Hang | `xu.hang@example.test` |

## Current data storage

- Login, registration, clubs, and memberships use MySQL. The club workspace reads shared records and saves new purchase, borrowing, and supply requests in the corresponding business tables.
- The demo workspace continues to use local browser storage. Existing demo records are shown in the demo workspace and do not appear in the system administration records.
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
- `demo/`: club pages for the sample accounts. Access is checked against database memberships.
- `tools/setup-database.php`: database and sample-account initialization without a fixed password.

The unfinished stock-reservation change is not included in this running version.

## Credits

UI components are adapted from Tabler. Its runtime assets and original license remain in `assets/Tabler-LICENSE.txt`. The full upstream development checkout is not required to run this application.
