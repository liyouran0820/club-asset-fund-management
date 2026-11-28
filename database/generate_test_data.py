#!/usr/bin/env python3
"""Generate the reviewable MySQL fixture; no database connection is made."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from html import escape
from pathlib import Path


ROOT = Path(__file__).resolve().parent
PASSWORD = "ClubTest2026!"
# PHP password_hash(..., PASSWORD_BCRYPT); shared, public fixture credentials only.
PASSWORD_HASH = "$2y$12$Lx8nLO4AK1WklbjNVJG5r..9jgBhTQfK8Q7CuatnBhvxhN9ZcyWXu"
TABLES = (
    "student_user_accounts", "student_clubs", "club_system_administrators",
    "student_club_memberships", "inventory_item_types", "club_purchase_requests",
    "purchase_orders", "purchase_order_items", "club_inventory_units",
    "purchase_reimbursement_requests", "reimbursement_invoices",
    "inventory_borrowing_and_issuance_requests",
    "inventory_borrowing_and_issuance_request_items", "inventory_damage_and_loss_reports",
    "inventory_repair_work_orders", "inventory_unit_sale_records", "club_fund_transactions",
)


@dataclass(frozen=True)
class RelativeDate:
    days: int
    time: str | None = None

    def resolve(self, today: date) -> str:
        value = (today + timedelta(days=self.days)).isoformat()
        return value if self.time is None else value + " " + self.time

    def sql(self) -> str:
        value = f"DATE_ADD(@club_test_today, INTERVAL {self.days} DAY)"
        return value if self.time is None else f"TIMESTAMP({value}, '{self.time}')"


def day(offset: int) -> RelativeDate:
    return RelativeDate(offset)


def at(offset: int, time: str = "09:00:00") -> RelativeDate:
    return RelativeDate(offset, time)


def money(value: str | int) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"))


def build_data() -> dict[str, list[dict]]:
    data: dict[str, list[dict]] = {table: [] for table in TABLES}

    def add(table: str, **row) -> None:
        data[table].append(row)

    accounts = [
        ("方晴", "fang.qing@example.test"),
        ("林悦", "lin.yue@example.test"),
        ("陈安", "chen.an@example.test"),
        ("周宁", "zhou.ning@example.test"),
        ("许航", "xu.hang@example.test"),
        ("罗可", "luo.ke@example.test"),
        ("何新", "he.xin@example.test"),
        ("孙禾", "sun.he@example.test"),
    ]
    # Keep existing member/account references stable after removing the extra administrator.
    for index, (name, email) in enumerate(accounts, 2):
        add("student_user_accounts", user_id=910000 + index, full_name=name,
            email=email, password_hash=PASSWORD_HASH)
    # club_system_administrators is covered by schema.sql's existing administrator.
    for club_id, name in [("AB0012", "摄影社"), ("AB0013", "桌游社"), ("AB0014", "创新社（空库存测试）")]:
        add("student_clubs", club_id=club_id, club_name=name)
    memberships = [
        (2, "AB0012", "member"), (2, "AB0013", "member"),
        (3, "AB0012", "president"), (3, "AB0013", "member"),
        (4, "AB0012", "asset_manager"), (4, "AB0013", "asset_manager"),
        (5, "AB0012", "finance_officer"), (6, "AB0013", "president"),
        (7, "AB0013", "finance_officer"), (9, "AB0012", "member"),
        (3, "AB0014", "president"), (5, "AB0013", "member"),
    ]
    for index, (user, club, role) in enumerate(memberships, 1):
        add("student_club_memberships", member_id=920000 + index,
            user_id=910000 + user, club_id=club, member_role=role, joined_on=day(-120))
    types = [
        ("数码相机", "摄影器材", "non_consumable", "台", "APS-C，含镜头"),
        ("三脚架", "摄影器材", "non_consumable", "件", "铝合金，1.6 米"),
        ("无线麦克风", "音响设备", "non_consumable", "套", "一拖二"),
        ("投影仪", "展示设备", "non_consumable", "台", "1080P"),
        ("补光灯", "摄影器材", "non_consumable", "盏", "LED 60W"),
        ("策略桌游", "活动用品", "non_consumable", "盒", "4 至 6 人"),
        ("折叠桌", "活动用品", "non_consumable", "张", "120 × 60 cm"),
        ("打印纸", "办公用品", "consumable", "包", "A4，500 张/包"),
        ("电池", "电子耗材", "consumable", "盒", "AA，4 节/盒"),
        ("胶带", "办公用品", "consumable", "卷", "透明，48 mm"),
    ]
    for index, (name, category, kind, unit, spec) in enumerate(types, 1):
        add("inventory_item_types", item_type_id=930000 + index, item_name=name,
            category=category, consumption_type=kind, unit_of_measure=unit, specification=spec)

    # Approved requests 1..8 are followed by pending/rejected/ready-to-buy cases.
    requests = [
        (1, "数码相机 6 台", "6000", -90), (5, "三脚架 8 件", "800", -85),
        (7, "打印纸 10 包、电池 6 盒", "310", -80),
        (1, "补光灯 4 盏", "1200", -75), (2, "策略桌游 6 盒", "900", -90),
        (6, "打印纸 4 包、胶带 4 卷", "120", -70),
        (1, "投影仪 2 台（部分入库）", "4000", -10),
        (1, "电池 3 盒（尚未入库）", "30", -7),
        (1, "相机收纳包 2 个", "180", -1),
        (2, "豪华桌游套装", "5000", -5),
        (1, "活动展架 2 件（已批准，待采购）", "300", -4),
        (7, "摄影背景布 1 套", "200", -1),
        (6, "桌游计分笔 10 支", "50", -1),
    ]
    for index, (member, items, amount, offset) in enumerate(requests, 1):
        status = "pending" if index in (9, 12, 13) else "rejected" if index == 10 else "approved"
        president = 8 if member in (2, 6) else 3
        add("club_purchase_requests", purchase_request_id=940000 + index,
            requester_member_id=920000 + member, proposed_items=items,
            purpose="[测试] 社团活动物资采购", estimated_amount=money(amount), requested_at=at(offset),
            approval_status=status, approver_member_id=None if status == "pending" else 920000 + president,
            decided_at=None if status == "pending" else at(offset, "12:00:00"),
            approval_notes=None if status == "pending" else "预算超出本次活动限额" if status == "rejected" else "同意采购")

    # (buyer member, request, date, lines(type, quantity, price, received quantity))
    orders = [
        (1, 1, -88, [(1, 6, "1000", 6)]),
        (5, 2, -83, [(2, 8, "100", 8)]),
        (7, 3, -78, [(8, 10, "25", 10), (9, 6, "10", 6)]),
        (3, None, -77, [(3, 5, "200", 5)]),
        (1, 4, -73, [(5, 4, "300", 4)]),
        (2, 5, -88, [(6, 6, "150", 6)]),
        (8, None, -76, [(7, 3, "200", 3), (7, 1, "0", 1)]),
        (6, 6, -68, [(8, 4, "25", 4), (10, 4, "5", 4)]),
        (1, 7, -8, [(4, 2, "2000", 1)]),
        (1, 8, -5, [(9, 3, "10", 0)]),
    ]
    assets: dict[tuple[str, int], dict] = {}
    counters = {"AB0012": 0, "AB0013": 0}
    totals: dict[int, Decimal] = {}
    line_id = 955000
    for index, (buyer, request, offset, lines) in enumerate(orders, 1):
        club = memberships[buyer - 1][1]
        add("purchase_orders", purchase_id=950000 + index, purchased_on=day(offset),
            buyer_member_id=920000 + buyer, purchase_request_id=None if request is None else 940000 + request)
        totals[index] = money(0)
        for item_type, quantity, price, received in lines:
            line_id += 1
            add("purchase_order_items", purchase_line_id=line_id, purchase_id=950000 + index,
                item_type_id=930000 + item_type, quantity=quantity, unit_price=money(price))
            totals[index] += quantity * money(price)
            for _ in range(received):
                counters[club] += 1
                serial = counters[club]
                row = dict(asset_id=f"{club}AA{serial:04}", club_id=club, item_type_id=930000 + item_type,
                           purchase_line_id=line_id, acquired_or_registered_on=day(offset + 1),
                           storage_location="学生活动中心 201 摄影社物资柜" if club == "AB0012" else "学生活动中心 203 桌游社物资柜",
                           status="available_for_issue" if types[item_type - 1][2] == "consumable" else "available")
                add("club_inventory_units", **row)
                assets[club, serial] = data["club_inventory_units"][-1]
    for club, item_type in [("AB0012", 1), ("AB0013", 6)]:
        counters[club] += 1
        serial = counters[club]
        add("club_inventory_units", asset_id=f"{club}AA{serial:04}", club_id=club,
            item_type_id=930000 + item_type, purchase_line_id=None,
            acquired_or_registered_on=day(-100), storage_location=None, status="available")
        assets[club, serial] = data["club_inventory_units"][-1]

    reimbursements = [(1, "paid"), (2, "pending_review"), (3, "returned_for_revision"),
                      (4, "pending_payment"), (6, "paid"), (8, "pending_review")]
    for index, (purchase, status) in enumerate(reimbursements, 1):
        club = memberships[orders[purchase - 1][0] - 1][1]
        purchased = orders[purchase - 1][2]
        reviewed = status != "pending_review"
        add("purchase_reimbursement_requests", reimbursement_id=960000 + index,
            purchase_id=950000 + purchase, requested_amount=totals[purchase], submitted_at=at(purchased + 2),
            status=status, reviewer_member_id=(920007 if club == "AB0012" else 920009) if reviewed else None,
            reviewed_at=at(purchased + 3) if reviewed else None,
            review_notes=("请补充发票抬头及活动用途说明" if status == "returned_for_revision" else "核对通过") if reviewed else None)
        amounts = [money("3000"), money("3000")] if purchase == 1 else [totals[purchase]]
        for part, amount in enumerate(amounts, 1):
            invoice_id = 965001 + len(data["reimbursement_invoices"])
            number = f"TEST-INV-{purchase:03}-{part}"
            # A real, self-contained image attachment, explicitly marked as a mock invoice.
            svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="760" height="280" viewBox="0 0 760 280">'
                   '<rect width="760" height="280" fill="white" stroke="#555"/>'
                   '<g font-family="sans-serif" fill="#222">'
                   '<text x="30" y="45" font-size="24">TEST INVOICE - NOT A TAX DOCUMENT</text>'
                   f'<text x="30" y="95" font-size="20">Number: {escape(number)}</text>'
                   f'<text x="30" y="135" font-size="20">Purchase order: {950000 + purchase}</text>'
                   f'<text x="30" y="175" font-size="20">Amount: CNY {amount:.2f}</text>'
                   f'<text x="30" y="215" font-size="18">Club: {club} / attachment {part}</text>'
                   '</g></svg>')
            add("reimbursement_invoices", invoice_id=invoice_id, reimbursement_id=960000 + index,
                invoice_number=number, invoiced_on=day(purchased), amount=amount, attachment=svg.encode())

    loan_item_ids: dict[tuple[int, int], int] = {}

    def loan(index, kind, member, club, serials, status="approved", offset=-20,
             issued=None, planned=7, returned=None, inspection=None, purpose="活动物资借用",
             partial=None):
        approver = 3 if club == "AB0012" else 8
        manager = 5 if club == "AB0012" else 6
        add("inventory_borrowing_and_issuance_requests", loan_request_id=970000 + index,
            request_type=kind, requester_member_id=920000 + member, lending_club_id=club,
            purpose=f"[测试 {index:02}] {purpose}", requested_at=at(offset),
            planned_return_at=at(planned, "18:00:00") if kind == "loan" else None,
            approval_status=status, approver_member_id=None if status == "pending" else 920000 + approver,
            decided_at=None if status == "pending" else at(offset, "12:00:00"),
            approval_notes=None if status == "pending" else "活动用途不符，暂不批准" if status == "rejected" else "同意，按期办理")
        for position, serial in enumerate(serials):
            handed = issued is not None and (partial is None or position < partial)
            asset = assets[club, serial]
            item_id = 975001 + len(data["inventory_borrowing_and_issuance_request_items"])
            loan_item_ids[index, serial] = item_id
            add("inventory_borrowing_and_issuance_request_items", loan_item_id=item_id,
                loan_request_id=970000 + index, asset_id=asset["asset_id"],
                issuer_member_id=920000 + manager if handed else None,
                issued_at=at(issued, "14:00:00") if handed else None,
                condition_at_issue="外观完好，配件齐全" if handed and kind == "loan" else None,
                returned_at=at(returned, "16:00:00") if returned is not None else None,
                inspector_member_id=920000 + manager if inspection in ("intact", "damaged", "lost") else None,
                return_inspection_status=inspection)
            if handed:
                asset["status"] = ("issued" if kind == "issue" else
                                   "available" if inspection == "intact" else "on_loan")

    loan(1, "loan", 1, "AB0012", [1, 7], "pending", offset=-1, purpose="待审批，多件物品")
    loan(2, "loan", 1, "AB0012", [2], offset=-2, purpose="已批准，待发放")
    loan(3, "loan", 1, "AB0012", [8], "rejected", offset=-3, purpose="借用被驳回")
    loan(4, "loan", 1, "AB0012", [3], issued=-10, purpose="借用中，尚未到期")
    loan(5, "loan", 1, "AB0012", [4], issued=-10, planned=-2, purpose="逾期未归还")
    loan(6, "loan", 1, "AB0012", [5, 9], offset=-50, issued=-49, planned=-40, returned=-42,
         inspection="intact", purpose="多件借用，全部完好归还")
    loan(7, "loan", 1, "AB0012", [10], issued=-10, returned=-1, inspection="pending", purpose="已送回，等待物资负责人验收")
    loan(8, "loan", 1, "AB0012", [11], issued=-10, returned=-5, inspection="damaged", purpose="归还损坏，正在维修")
    loan(9, "loan", 1, "AB0012", [6], issued=-10, inspection="lost", purpose="借用中丢失，已确认报损")
    loan(10, "loan", 2, "AB0012", [31], issued=-10, purpose="桌游社向摄影社跨社团借用")
    loan(11, "loan", 1, "AB0013", [7], issued=-10, purpose="摄影社向桌游社跨社团借用")
    loan(12, "issue", 1, "AB0012", [15], "pending", offset=-1, purpose="耗材领用待审批")
    loan(13, "issue", 7, "AB0012", [16], offset=-2, purpose="耗材领用已批准，待发放")
    loan(14, "issue", 1, "AB0012", [17, 18, 25], issued=-10, purpose="多品目耗材，全部发放结案")
    loan(15, "issue", 1, "AB0012", [19, 20], issued=-10, partial=1, purpose="耗材部分发放，剩余一包待发放")
    loan(16, "issue", 2, "AB0013", [15], "rejected", offset=-3, purpose="领用被驳回")
    loan(17, "issue", 2, "AB0013", [11, 16], issued=-10, purpose="桌游社耗材领用结案")
    loan(18, "loan", 1, "AB0012", [32], offset=-50, issued=-49, planned=-40, returned=-42,
         inspection="damaged", purpose="损坏归还后成功修复")
    loan(19, "loan", 1, "AB0012", [33], offset=-50, issued=-49, planned=-40, returned=-42,
         inspection="damaged", purpose="损坏归还后维修失败并报损")
    loan(20, "loan", 2, "AB0013", [1], offset=-50, issued=-49, planned=-40, returned=-42,
         inspection="intact", purpose="桌游完好归还")
    loan(21, "loan", 1, "AB0013", [8], "pending", offset=-1, purpose="跨社团借用待出借社团社长审批")
    loan(22, "issue", 2, "AB0013", [12], "pending", offset=-1, purpose="桌游社耗材领用待审批")
    loan(23, "loan", 1, "AB0012", [41], offset=-2, purpose="捐赠资产借用，尚未发放")
    loan(24, "loan", 1, "AB0012", [12], issued=-10, returned=-2, inspection="damaged", purpose="损坏已登记，待处理报损")

    # report(asset, loan, reporter, reason, status, reported day, confirmation day)
    reports = [
        ("AB0012", 11, 8, 1, "damage", "under_repair", -5, None),
        ("AB0012", 6, 9, 1, "loss", "written_off", -5, -4),
        ("AB0012", 32, 18, 1, "damage", "repaired", -42, None),
        ("AB0012", 33, 19, 1, "damage", "written_off", -42, -34),
        ("AB0012", 12, 24, 1, "damage", "pending", -2, None),
        ("AB0012", 37, None, 5, "damage", "written_off", -30, -29),
        ("AB0012", 13, None, 5, "damage", "repaired", -30, None),
        ("AB0013", 2, None, 6, "damage", "under_repair", -5, None),
        ("AB0013", 3, None, 2, "loss", "written_off", -25, -24),
    ]
    for index, (club, serial, request, member, reason, status, reported, confirmed) in enumerate(reports, 1):
        add("inventory_damage_and_loss_reports", damage_report_id=980000 + index,
            asset_id=assets[club, serial]["asset_id"],
            loan_item_id=None if request is None else loan_item_ids[request, serial],
            reporter_member_id=920000 + member, reason_category=reason,
            description="[测试] 活动结束清点时发现丢失" if reason == "loss" else "[测试] 外壳或连接部件损坏，需检查维修",
            reported_at=at(reported, "17:00:00"), status=status,
            confirmer_member_id=None if confirmed is None else 920005 if club == "AB0012" else 920006,
            confirmed_at=None if confirmed is None else at(confirmed))
        if status != "pending":
            assets[club, serial]["status"] = {"under_repair": "under_repair", "repaired": "available", "written_off": "written_off"}[status]

    repairs = [
        ("AB0012", 11, 1, "in_progress", -4, None, None),
        ("AB0012", 32, 3, "repaired", -41, -35, "更换接头，测试正常"),
        ("AB0012", 33, 4, "unrepairable", -41, -35, "主板损坏，无法修复；检测费 50 元"),
        ("AB0012", 13, 7, "repaired", -29, -27, "紧固部件，社内维修，费用为零"),
        ("AB0013", 2, 8, "pending", -4, None, None),
        ("AB0012", 36, None, "pending", -3, None, None),
        ("AB0013", 9, None, "repaired", -30, -28, "更换桌脚，维修费用 30 元"),
        ("AB0012", 38, None, "in_progress", -3, None, None),
    ]
    for index, (club, serial, report, status, reported, completed, result) in enumerate(repairs, 1):
        add("inventory_repair_work_orders", maintenance_order_id=990000 + index,
            asset_id=assets[club, serial]["asset_id"], damage_report_id=None if report is None else 980000 + report,
            fault_description="[测试] 连接不稳或部件损坏", reported_at=at(reported),
            completed_at=None if completed is None else at(completed, "15:00:00"), status=status, repair_result=result)
        if status in ("pending", "in_progress"):
            assets[club, serial]["status"] = "under_repair"

    for index, (club, serial, offset, note) in enumerate([
        ("AB0012", 14, -15, "校内二手转让，已收款 40 元"),
        ("AB0013", 4, -15, "校内二手转让，已收款 60 元"),
        ("AB0012", 34, -2, "已交接，约定 100 元，尚未实际收款"),
    ], 1):
        add("inventory_unit_sale_records", sale_id=995000 + index,
            asset_id=assets[club, serial]["asset_id"], sold_at=at(offset), buyer_notes=note)
        assets[club, serial]["status"] = "sold"

    funds = [
        ("AB0012", "school_funding", "20000", -110, "学校学期拨款", None, None, None),
        ("AB0012", "activity_income", "1500", -60, "摄影展活动收入", None, None, None),
        ("AB0012", "purchase_expense", "6000", -84, "相机采购报销付款", 1, None, None),
        ("AB0012", "repair_expense", "80", -34, "麦克风维修付款", None, 2, None),
        ("AB0012", "repair_expense", "50", -34, "维修失败的检测费", None, 3, None),
        ("AB0012", "activity_expense", "400", -20, "摄影展场地布置支出", None, None, None),
        ("AB0012", "sale_income", "40", -14, "旧三脚架出售实收", None, None, 1),
        ("AB0013", "school_funding", "8000", -110, "学校学期拨款", None, None, None),
        ("AB0013", "activity_income", "600", -60, "桌游交流活动收入", None, None, None),
        ("AB0013", "purchase_expense", "900", -84, "桌游采购报销付款", 5, None, None),
        ("AB0013", "repair_expense", "30", -27, "折叠桌维修付款", None, 7, None),
        ("AB0013", "activity_expense", "120", -20, "交流活动场地支出", None, None, None),
        ("AB0013", "sale_income", "60", -14, "旧桌游出售实收", None, None, 2),
    ]
    for index, (club, category, amount, offset, summary, reimbursement, repair, sale) in enumerate(funds, 1):
        add("club_fund_transactions", fund_transaction_id=999000 + index,
            club_id=club, category=category, amount=money(amount), posted_at=at(offset),
            recorded_by_user_id=910005 if club == "AB0012" else 910007, summary="[测试] " + summary,
            reimbursement_id=None if reimbursement is None else 960000 + reimbursement,
            maintenance_order_id=None if repair is None else 990000 + repair,
            sale_id=None if sale is None else 995000 + sale)
    return data


def sql_value(value) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, RelativeDate):
        return value.sql()
    if isinstance(value, bytes):
        return "X'" + value.hex() + "'"
    if isinstance(value, (int, Decimal)):
        return str(value)
    # Values deliberately contain no backslashes; works with NO_BACKSLASH_ESCAPES, too.
    if "\\" in value:
        raise ValueError("Backslashes are not supported in fixture strings")
    return "'" + value.replace("'", "''") + "'"


def render_sql(data: dict[str, list[dict]]) -> str:
    chunks = [
        "-- Generated by database/generate_test_data.py; covers the 17 core tables in the server schema.\n"
        "-- Use a fresh TEST database. Existing admin@email.com and its password are untouched.\n"
        "-- Test login: fang.qing@example.test / ClubTest2026! (all fixture accounts share this password).\n"
        "-- Administrator tests use the existing admin account and its original password.\n"
        "-- Import once; duplicate IDs/emails/clubs fail rather than overwrite existing records.\n"
        "-- The PHP importer additionally rolls back the entire fixture on any failure.\n"
        "SET NAMES utf8mb4;\nSET SESSION time_zone = '+08:00';\n"
        "SET @club_test_today = CURRENT_DATE();\nSTART TRANSACTION;"
    ]
    for table, rows in data.items():
        if not rows:
            chunks.append(f"-- {table}: reuse the existing admin created by schema.sql; no new account or grant.")
            continue
        columns = tuple(rows[0])
        assert all(tuple(row) == columns for row in rows)
        values = ",\n".join("(" + ", ".join(sql_value(row[column]) for column in columns) + ")" for row in rows)
        chunks.append(f"-- {table}: {len(rows)} rows\nINSERT INTO `{table}` (" +
                      ", ".join(f"`{column}`" for column in columns) + ") VALUES\n" + values + ";")
    chunks.append("COMMIT;")
    return "\n\n".join(chunks) + "\n"


if __name__ == "__main__":
    dataset = build_data()
    output = ROOT / "test-data.sql"
    output.write_text(render_sql(dataset), encoding="utf-8")
    print(f"Generated {output}: {len(dataset)} tables, {sum(map(len, dataset.values()))} rows")
    for table, rows in dataset.items():
        print(f"  {table}: {len(rows)}")
