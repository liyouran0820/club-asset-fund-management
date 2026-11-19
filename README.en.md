# Club Asset and Fund Management System

[简体中文](README.md) · **English**

## Frontend Design

The project's web interface uses Tabler, an open-source admin dashboard template built on Bootstrap 5 and released under the MIT License.

[Tabler source code](https://github.com/tabler/tabler) · [MIT License](https://github.com/tabler/tabler/blob/dev/LICENSE)

### Run the frontend

- **Online**: Open the [Club Asset and Fund Management System](https://www.ustitest.com/clubasset) and sign in with your website account.
- **Local testing**: Follow the [frontend README](club-management-static/README.en.md) to configure and check your local database connection. Start the site and open the [local sign-in page](http://127.0.0.1:8765/login.html).

## ER Diagram Creation

The project's entity–relationship diagrams (ER diagrams) are generated from the SQL schema using the open-source tool SQL-to-ER.

[SQL-to-ER online tool](https://ystemsrx.github.io/sql-to-ER/sql2er.html)

## Team Collaboration

We use **GitHub** to manage the source code, database scripts, and project documentation. Team members work on separate branches and merge changes into `main` through **pull requests**.

## Cloud Integration Environment

The team uses an **Alibaba Cloud server** as a shared environment for development and integration testing. The project's MySQL database runs on that server. Team members connect from their own computers through an **SSH tunnel** and use individual MySQL accounts to view and update project data. MySQL port `3306` is kept closed to public internet access.
