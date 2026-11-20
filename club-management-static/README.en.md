# Club Assets and Funds

[简体中文](README.md) · **English**

A club asset and fund management website built with Tabler, PHP, and MySQL/MariaDB.

## Website Access

- **Online**: Sign in to the [Club Asset and Fund Management System](https://www.ustitest.com/clubasset) with your website account.
- **Local**: Follow the steps below, then open the [local sign-in page](http://127.0.0.1:8765/).

## Deploy to the Server

Extract the deployment archive into the directory that serves `/clubasset/`. Check that `index.html`, `router.php`, and `.htaccess` are in that directory. On Apache, `.htaccess` requires `mod_rewrite` and `AllowOverride FileInfo` to route pages through PHP. Keep the existing PHP routing on other servers and preserve the server's database settings when uploading.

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

- Login, registration, clubs, and club memberships are stored in MySQL.
- Borrowing, purchasing, reimbursement, damage, repairs, sales, fund transactions, and notifications currently use browser localStorage on the same origin.
- Git commits do not include the local database, browser business records, or login sessions.
- New registered users can sign in but have no club memberships until a membership is assigned. A membership-management screen is not currently included.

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
