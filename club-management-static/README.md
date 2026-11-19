# Club Assets and Funds

A club asset and fund management website using the original Tabler CSS, HTML, JavaScript, PHP 8.2, and MySQL/MariaDB.

## Run locally

1. Install XAMPP and start MySQL.
2. Open PowerShell in the `club-management-static` directory of this repository.
3. Choose a password for the sample accounts and initialize the database:

```powershell
$env:CLUB_SEED_PASSWORD = "REPLACE_WITH_YOUR_TEST_PASSWORD"
& "C:/xampp/php/php.exe" "tools/setup-database.php"
Remove-Item Env:CLUB_SEED_PASSWORD
```

The setup script creates `club_management` and adds five sample accounts and their club memberships. Passwords are hashed. When creating a new database, the five sample accounts use the password supplied through the environment variable. Existing accounts are not reset by re-running setup.

Use a separate local MySQL instance for this demonstration. These three authentication tables are not yet integrated with the full project schema in `../database/schema.sql`. Do not run this initializer against the shared cloud database or an existing full project database.

| Account | Email |
| --- | --- |
| Fang Qing | fang.qing@example.test |
| Lin Yue | lin.yue@example.test |
| Chen An | chen.an@example.test |
| Zhou Ning | zhou.ning@example.test |
| Xu Hang | xu.hang@example.test |

4. Run `start-website.bat` and keep its window open.
5. Open http://127.0.0.1:8765/login.html.

The default XAMPP database connection uses local user `root` and an empty password. If your local configuration differs, provide `CLUB_DB_USER` and `CLUB_DB_PASSWORD` in the environment of the PHP process.

## Current data storage

- Login, registration, clubs, and club memberships are stored in MySQL.
- Borrowing, purchasing, reimbursement, damage, repairs, sales, fund transactions, and notifications currently use browser localStorage on the same origin.
- Git commits do not include the local database, browser business records, or login sessions.
- New registered users can sign in but have no club memberships until a membership is assigned. A membership-management screen is not currently included.

## Main files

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
