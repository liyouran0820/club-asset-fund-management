# Club Asset and Fund Management System

[简体中文](README.md) · **English**

## Frontend Design

The project's web interface uses Tabler, an open-source admin dashboard template built on Bootstrap 5 and released under the MIT License.

[Tabler source code](https://github.com/tabler/tabler) · [MIT License](https://github.com/tabler/tabler/blob/dev/LICENSE)

### Run the frontend

The runnable website is in [`club-management-static/`](club-management-static/README.md). Start MySQL in XAMPP, initialize local test accounts using that directory's README, then run `start-website.bat` and open `http://127.0.0.1:8765/login.html`. Set the PHP document root to `club-management-static`.

Login, registration and memberships use local MySQL. Business documents and notifications currently use browser localStorage. The account initializer is for a separate local demonstration database and is not integrated with the full business schema in `database/schema.sql`. Do not run it against the shared cloud database. Existing SQL and ER diagrams are unchanged.

## ER Diagram Creation

The project's entity–relationship diagrams (ER diagrams) are generated from the SQL schema using the open-source tool SQL-to-ER.

[SQL-to-ER online tool](https://ystemsrx.github.io/sql-to-ER/sql2er.html)

## Team Collaboration

We use **GitHub** to manage the source code, database scripts, and project documentation. Team members work on separate branches and merge changes into `main` through **pull requests**.

## Cloud Integration Environment

The team uses an **Alibaba Cloud server** as a shared environment for development and integration testing. The project's MySQL database runs on that server. Team members connect from their own computers through an **SSH tunnel** and use individual MySQL accounts to view and update project data. MySQL port `3306` is kept closed to public internet access.
