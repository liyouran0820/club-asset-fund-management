#!/usr/bin/env python3
"""Offline fixture verification. MySQL execution is a separate --check step.

Use SQLite with foreign keys, unique constraints and translated ENUM checks to
exercise the generated INSERT statements and the shared business-rule queries.
This does not claim to test MySQL server compatibility or browser behavior.
"""
import contextlib
from datetime import date, timedelta
from decimal import Decimal
import json
import re
import shutil
import sqlite3
import subprocess
import unittest
from xml.etree import ElementTree

from generate_test_data import ROOT, PASSWORD, PASSWORD_HASH, TABLES, build_data, render_sql

SCHEMA_PATH = ROOT.parent / "server-deployment" / "database" / "schema.sql"


def parts(body):
    """Split MySQL column/constraint definitions outside type/key parentheses."""
    result, start, depth, quote = [], 0, 0, False
    for index, char in enumerate(body):
        if char == "'":
            quote = not quote
        if quote:
            continue
        if char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
        elif char == "," and depth == 0:
            result.append(body[start:index].strip())
            start = index + 1
    return result + [body[start:].strip()]


def sqlite_schema(schema):
    schema = re.sub(r"--[^\n]*", "", schema)
    enums = []
    statements = []
    for table, body in re.findall(r"CREATE TABLE IF NOT EXISTS (\w+)\s*\((.*?)\) ENGINE=[^;]+;", schema, re.S):
        definitions = []
        for definition in parts(body):
            definition = re.sub(r"\s+", " ", definition)
            if definition.startswith("KEY "):
                continue
            definition = re.sub(r"UNIQUE KEY \w+", "UNIQUE", definition)
            definition = re.sub(r" CHARACTER SET \w+ COLLATE \w+", "", definition)
            enum = re.search(r"ENUM\(([^)]+)\)", definition)
            column = definition.split()[0]
            if enum:
                enums.append((table, column, re.findall(r"'([^']+)'", enum[1])))
                definition = definition.replace(enum[0], "TEXT")
                definition += f" CHECK ({column} IN ({enum[1]}))"
            if "UNSIGNED" in definition:
                definition += f" CHECK ({column}>=0)"
            definition = definition.replace(" UNSIGNED", "").replace(" AUTO_INCREMENT", "")
            definitions.append(definition)
        statements.append(f"CREATE TABLE {table} (" + ", ".join(definitions) + ");")
    return "\n".join(statements), enums


def sqlite_fixture(sql, today):
    sql = re.sub(r"^SET [^\n]+;\n", "", sql, flags=re.M)

    def timestamp(match):
        return "'" + (today + timedelta(days=int(match[1]))).isoformat() + " " + match[2] + "'"

    sql = re.sub(r"TIMESTAMP\(DATE_ADD\(@club_test_today, INTERVAL (-?\d+) DAY\), '([^']+)'\)", timestamp, sql)
    sql = re.sub(r"DATE_ADD\(@club_test_today, INTERVAL (-?\d+) DAY\)",
                 lambda m: "'" + (today + timedelta(days=int(m[1]))).isoformat() + "'", sql)
    return sql.replace("START TRANSACTION;", "BEGIN TRANSACTION;")


class TestFixtures(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = sqlite3.connect(":memory:")
        cls.db.execute("PRAGMA foreign_keys=ON")
        cls.db.create_function("REGEXP", 2, lambda pattern, value: bool(re.search(pattern, value)))
        schema, cls.enums = sqlite_schema(SCHEMA_PATH.read_text(encoding="utf-8"))
        cls.db.executescript(schema)
        cls.db.execute("INSERT INTO student_user_accounts VALUES(1,'Existing Admin','admin@email.com','unchanged-admin-hash')")
        cls.db.execute("INSERT INTO club_system_administrators VALUES(1)")
        cls.db.commit()
        cls.db.executescript(sqlite_fixture((ROOT / "test-data.sql").read_text(), date(2026, 11, 21)))
        checks = re.sub(r"^--[^\n]*", "", (ROOT / "test-data-checks.sql").read_text(), flags=re.M)
        cls.statements = [q.strip() for q in checks.split(";") if q.strip()]

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    @contextlib.contextmanager
    def mutation(self):
        self.db.execute("SAVEPOINT test_mutation")
        try:
            yield
        finally:
            self.db.execute("ROLLBACK TO test_mutation")
            self.db.execute("RELEASE test_mutation")

    def checks(self):
        return dict(self.db.execute(self.statements[0]).fetchall())

    def test_generated_sql_is_current(self):
        self.assertEqual((ROOT / "test-data.sql").read_text(), render_sql(build_data()))

    def test_all_17_tables_and_foreign_keys(self):
        self.assertEqual(set(build_data()), set(TABLES))
        self.assertEqual(len(TABLES), 17)
        self.assertEqual(sum(map(len, build_data().values())), 229)
        for table, rows in build_data().items():
            bootstrap = 1 if table in ("student_user_accounts", "club_system_administrators") else 0
            self.assertEqual(self.db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0], len(rows) + bootstrap)
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])
        self.assertEqual(self.db.execute("SELECT password_hash FROM student_user_accounts WHERE user_id=1").fetchone()[0], "unchanged-admin-hash")
        self.assertEqual(self.db.execute("SELECT user_id FROM club_system_administrators").fetchall(), [(1,)])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM student_user_accounts WHERE user_id=910001").fetchone()[0], 0)

    def test_every_enum_state_has_data(self):
        for table, column, values in self.enums:
            if table not in TABLES:
                continue
            if table == "inventory_borrowing_and_issuance_request_items" and column == "reported_return_condition":
                # The fixture contains historical returns without a separate member declaration.
                continue
            actual = {row[0] for row in self.db.execute(f"SELECT DISTINCT {column} FROM {table} WHERE {column} IS NOT NULL")}
            self.assertEqual(actual, set(values), f"{table}.{column}")

    def test_all_business_rule_queries(self):
        results = self.checks()
        self.assertGreaterEqual(len(results), 20)
        self.assertEqual({name: count for name, count in results.items() if count}, {})

    def test_balances_stock_and_partial_receipts(self):
        balances = {row[0]: Decimal(str(row[2])) for row in self.db.execute(self.statements[1])}
        self.assertEqual(balances, {"AB0012": Decimal("15010"), "AB0013": Decimal("7610"), "AB0014": Decimal("0")})
        stock = {(row[0], row[1]): row[2] for row in self.db.execute(self.statements[2])}
        self.assertEqual(stock, {("AB0012", "打印纸"): 7, ("AB0012", "电池"): 5, ("AB0013", "打印纸"): 3, ("AB0013", "胶带"): 3})
        self.assertEqual(self.db.execute(self.statements[3]).fetchall(), [(955012, 2, 1), (955013, 3, 0)])

    def test_attachments_are_real_images_with_matching_amounts(self):
        for number, amount, attachment in self.db.execute("SELECT invoice_number,amount,attachment FROM reimbursement_invoices"):
            root = ElementTree.fromstring(attachment)
            self.assertEqual(root.tag, "{http://www.w3.org/2000/svg}svg")
            text = " ".join(root.itertext())
            self.assertIn(number, text)
            self.assertIn(f"{amount:.2f}", text)
            self.assertIn("NOT A TAX DOCUMENT", text)

    @unittest.skipUnless(shutil.which("php"), "PHP is required to verify website password compatibility")
    def test_passwords_work_with_php_login_verifier(self):
        script = ('$i=json_decode(stream_get_contents(STDIN),true);'
                  'exit(password_verify($i[0],$i[1]) && !password_verify("wrong-password",$i[1]) ? 0 : 1);')
        subprocess.run(["php", "-r", script], input=json.dumps([PASSWORD, PASSWORD_HASH]), text=True, check=True)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM student_user_accounts WHERE password_hash=?", (PASSWORD_HASH,)).fetchone()[0], 8)

    def test_cross_club_loans_keep_asset_ownership(self):
        rows = self.db.execute("""SELECT m.club_id,r.lending_club_id,u.club_id
            FROM inventory_borrowing_and_issuance_requests r
            JOIN student_club_memberships m ON m.member_id=r.requester_member_id
            JOIN inventory_borrowing_and_issuance_request_items i ON i.loan_request_id=r.loan_request_id
            JOIN club_inventory_units u ON u.asset_id=i.asset_id
            WHERE m.club_id<>r.lending_club_id AND i.issued_at IS NOT NULL""").fetchall()
        self.assertEqual(set(rows), {("AB0012", "AB0013", "AB0013"), ("AB0013", "AB0012", "AB0012")})

    def test_relative_dates_survive_later_imports(self):
        sql = (ROOT / "test-data.sql").read_text()
        for today in (date(2026, 11, 21), date(2027, 2, 1)):
            conn = sqlite3.connect(":memory:")
            conn.execute("PRAGMA foreign_keys=ON")
            conn.create_function("REGEXP", 2, lambda p, v: bool(re.search(p, v)))
            schema, _ = sqlite_schema(SCHEMA_PATH.read_text(encoding="utf-8"))
            conn.executescript(schema)
            conn.execute("INSERT INTO student_user_accounts VALUES(1,'Existing Admin','admin@email.com','unchanged-admin-hash')")
            conn.execute("INSERT INTO club_system_administrators VALUES(1)")
            conn.commit()
            conn.executescript(sqlite_fixture(sql, today))
            self.assertTrue(all(count == 0 for _, count in conn.execute(self.statements[0])))
            overdue = conn.execute("""SELECT r.loan_request_id FROM inventory_borrowing_and_issuance_requests r
                JOIN inventory_borrowing_and_issuance_request_items i ON i.loan_request_id=r.loan_request_id
                WHERE r.request_type='loan' AND i.issued_at IS NOT NULL AND i.returned_at IS NULL
                AND i.return_inspection_status IS NULL AND r.planned_return_at<?""", (today.isoformat(),)).fetchall()
            self.assertEqual(overdue, [(970005,)])
            conn.close()

    def test_database_constraints_reject_bad_references_and_duplicates(self):
        mutations = [
            "UPDATE club_inventory_units SET item_type_id=930010 WHERE asset_id='AB0012AA0001'",
            "UPDATE inventory_damage_and_loss_reports SET asset_id='AB0012AA0001' WHERE damage_report_id=980001",
            "UPDATE inventory_repair_work_orders SET asset_id='AB0012AA0001' WHERE maintenance_order_id=990001",
            "UPDATE purchase_reimbursement_requests SET purchase_id=950001 WHERE reimbursement_id=960002",
            "UPDATE student_club_memberships SET user_id=910002,club_id='AB0012' WHERE member_id=920010",
            "UPDATE inventory_borrowing_and_issuance_request_items SET asset_id='NO0000AA0001' WHERE loan_item_id=975001",
            "UPDATE club_inventory_units SET status='invalid' WHERE asset_id='AB0012AA0001'",
        ]
        for statement in mutations:
            with self.subTest(statement=statement), self.mutation():
                with self.assertRaises(sqlite3.IntegrityError):
                    self.db.execute(statement)

    def test_business_checks_catch_bad_roles_times_amounts_and_states(self):
        mutations = [
            ("UPDATE club_purchase_requests SET approver_member_id=920007 WHERE purchase_request_id=940001", "purchase_approval_role_and_timing"),
            ("UPDATE purchase_order_items SET quantity=1 WHERE purchase_line_id=955001", "receipt_never_exceeds_quantity"),
            ("UPDATE reimbursement_invoices SET amount=1 WHERE invoice_id=965001", "reimbursement_amount_and_invoices"),
            ("UPDATE reimbursement_invoices SET attachment=X'' WHERE invoice_id=965001", "invoice_attachment_and_date"),
            ("UPDATE inventory_borrowing_and_issuance_request_items SET issuer_member_id=920007 WHERE loan_item_id=975005", "handover_and_inspection_role_and_time"),
            ("UPDATE inventory_borrowing_and_issuance_request_items SET issued_at='1900-01-01' WHERE loan_item_id=975005", "handover_and_inspection_role_and_time"),
            ("UPDATE club_inventory_units SET club_id='AB0013' WHERE asset_id='AB0012AA0041'", "asset_code_and_consumption_status"),
            ("UPDATE club_fund_transactions SET club_id='AB0013' WHERE fund_transaction_id=999003", "fund_link_category_club_and_time"),
            ("UPDATE club_inventory_units SET status='available_for_issue' WHERE asset_id='AB0012AA0017'", "issued_consumables_match_inventory"),
        ]
        for statement, check in mutations:
            with self.subTest(check=check), self.mutation():
                self.db.execute(statement)
                self.assertGreater(self.checks()[check], 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
