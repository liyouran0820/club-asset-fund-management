-- Run once, as the database administrator, in the selected project database.
-- Stop website writes and run 20261129-business-integrity-preflight.sql first.
-- This script uses implicit-commit DDL. Configure the client to stop on the first error.

SET NAMES utf8mb4;

DELIMITER $$
DROP PROCEDURE IF EXISTS club_check_integrity_migration$$
CREATE PROCEDURE club_check_integrity_migration()
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'club_purchase_requests'
          AND COLUMN_NAME = 'approval_role_at_action'
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Business integrity migration already started. Check the installation state before resuming.';
    END IF;
    IF EXISTS (SELECT 1 FROM purchase_order_items WHERE quantity = 0)
        OR EXISTS (SELECT 1 FROM purchase_orders p WHERE NOT EXISTS
            (SELECT 1 FROM purchase_order_items i WHERE i.purchase_id = p.purchase_id))
        OR EXISTS (SELECT 1 FROM club_inventory_units WHERE LEFT(asset_id, 6) <> club_id)
        OR EXISTS (SELECT 1 FROM club_inventory_units u JOIN purchase_order_items i USING (purchase_line_id)
            JOIN purchase_orders p USING (purchase_id) JOIN student_club_memberships m ON m.member_id = p.buyer_member_id
            WHERE u.club_id <> m.club_id)
        OR EXISTS (SELECT 1 FROM purchase_order_items i JOIN club_inventory_units u USING (purchase_line_id)
            GROUP BY i.purchase_line_id, i.quantity HAVING COUNT(*) > i.quantity)
        OR EXISTS (SELECT 1 FROM inventory_borrowing_and_issuance_request_items
            WHERE issued_at IS NOT NULL AND (returned_at IS NULL OR COALESCE(return_inspection_status, 'pending') NOT IN ('intact', 'damaged'))
            GROUP BY asset_id HAVING COUNT(*) > 1)
        OR EXISTS (SELECT 1 FROM club_fund_transactions WHERE reimbursement_id IS NOT NULL
            GROUP BY reimbursement_id HAVING COUNT(*) > 1)
        OR EXISTS (SELECT 1 FROM purchase_reimbursement_requests r
            LEFT JOIN club_fund_transactions f USING (reimbursement_id)
            JOIN purchase_orders p ON p.purchase_id = r.purchase_id
            JOIN student_club_memberships m ON m.member_id = p.buyer_member_id
            WHERE (r.status = 'paid' AND (f.fund_transaction_id IS NULL OR f.category <> 'purchase_expense'
                OR f.amount <= 0 OR f.amount <> r.requested_amount OR f.club_id <> m.club_id
                OR r.reviewed_at IS NULL OR f.posted_at < r.reviewed_at))
               OR (r.status <> 'paid' AND f.fund_transaction_id IS NOT NULL))
        OR EXISTS (
            SELECT 1
            FROM purchase_reimbursement_requests r
            LEFT JOIN club_business_documents d ON d.document_id = (
                SELECT b.document_id FROM club_business_documents b
                WHERE b.entity_kind = 'purchase_reimbursement_requests' AND b.entity_id = r.reimbursement_id
                    AND b.document_type = 'reimburse'
                    AND b.document_status = CASE r.status WHEN 'paid' THEN '已付款' ELSE '待付款' END
                    AND JSON_TYPE(JSON_EXTRACT(b.payload, '$.invoiceIds')) = 'ARRAY'
                ORDER BY b.updated_at DESC, b.created_at DESC, b.document_id DESC LIMIT 1
            )
            LEFT JOIN reimbursement_invoices i ON i.reimbursement_id = r.reimbursement_id
                AND (d.document_id IS NULL OR JSON_CONTAINS(JSON_EXTRACT(d.payload, '$.invoiceIds'), CAST(i.invoice_id AS CHAR)))
            WHERE r.status IN ('pending_payment', 'paid')
            GROUP BY r.reimbursement_id, r.requested_amount
            HAVING COUNT(i.invoice_id) = 0 OR SUM(i.amount) <> r.requested_amount
                OR SUM(i.amount <= 0 OR OCTET_LENGTH(i.attachment) = 0) > 0
        )
        OR EXISTS (SELECT 1 FROM club_fund_transactions WHERE category = 'purchase_expense' AND reimbursement_id IS NULL)
        OR EXISTS (SELECT 1 FROM club_purchase_requests r JOIN student_club_memberships m ON m.member_id = r.requester_member_id
            LEFT JOIN student_club_memberships a ON a.member_id = r.approver_member_id
            WHERE r.approval_status <> 'pending'
              AND (a.member_id IS NULL OR a.club_id <> m.club_id OR r.decided_at IS NULL OR r.decided_at < r.requested_at))
    THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Resolve the rows listed in the business integrity preflight before applying this migration.';
    END IF;
END$$
CALL club_check_integrity_migration()$$
DROP PROCEDURE club_check_integrity_migration$$

-- Install this trigger before changing any table so a trigger-permission error stops the upgrade early.
CREATE TRIGGER club_memberships_bu BEFORE UPDATE ON student_club_memberships FOR EACH ROW
BEGIN
    IF NEW.member_id <> OLD.member_id OR NEW.user_id <> OLD.user_id OR NEW.club_id <> OLD.club_id THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A membership cannot be reassigned to another user or club.';
    END IF;
END$$
DELIMITER ;

ALTER TABLE club_purchase_requests ADD COLUMN approval_role_at_action VARCHAR(20) NULL;

ALTER TABLE purchase_orders
    ADD COLUMN initial_item_type_id BIGINT UNSIGNED NULL,
    ADD COLUMN initial_quantity INT UNSIGNED NULL,
    ADD COLUMN initial_unit_price DECIMAL(12, 2) UNSIGNED NULL,
    ADD COLUMN buyer_role_at_action VARCHAR(20) NULL;

ALTER TABLE purchase_order_items
    ADD COLUMN is_initial_line TINYINT UNSIGNED NOT NULL DEFAULT 0,
    ADD COLUMN received_quantity INT UNSIGNED NOT NULL DEFAULT 0;

UPDATE purchase_order_items i
JOIN (SELECT purchase_id, MIN(purchase_line_id) AS first_line_id FROM purchase_order_items GROUP BY purchase_id) p
    ON p.first_line_id = i.purchase_line_id
SET i.is_initial_line = 1;

UPDATE purchase_order_items i
JOIN (SELECT purchase_line_id, COUNT(*) AS received FROM club_inventory_units
      WHERE purchase_line_id IS NOT NULL GROUP BY purchase_line_id) u USING (purchase_line_id)
SET i.received_quantity = u.received;

ALTER TABLE inventory_borrowing_and_issuance_request_items
    ADD COLUMN occupying_asset_id VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin GENERATED ALWAYS AS
        (CASE WHEN issued_at IS NOT NULL AND (returned_at IS NULL OR COALESCE(return_inspection_status, 'pending') NOT IN ('intact', 'damaged')) THEN RTRIM(asset_id) END) STORED,
    ADD UNIQUE KEY uq_loan_occupying_asset (occupying_asset_id);

ALTER TABLE purchase_reimbursement_requests
    ADD COLUMN invoice_revision INT UNSIGNED NOT NULL DEFAULT 1,
    ADD COLUMN review_role_at_action VARCHAR(20) NULL;

ALTER TABLE reimbursement_invoices
    ADD COLUMN invoice_revision INT UNSIGNED NOT NULL DEFAULT 1,
    ADD KEY idx_invoices_revision (reimbursement_id, invoice_revision);

-- Historical documents with a list of invoice IDs identify the current submission.
-- Without such a document, retain the existing invoices together for manual verification.
UPDATE reimbursement_invoices i
JOIN purchase_reimbursement_requests r USING (reimbursement_id)
JOIN club_business_documents d ON d.document_id = (
    SELECT b.document_id FROM club_business_documents b
    WHERE b.entity_kind = 'purchase_reimbursement_requests' AND b.entity_id = r.reimbursement_id
      AND b.document_type = 'reimburse' AND JSON_TYPE(JSON_EXTRACT(b.payload, '$.invoiceIds')) = 'ARRAY'
      AND b.document_status = CASE r.status
          WHEN 'pending_review' THEN '待审核' WHEN 'pending_payment' THEN '待付款' WHEN 'paid' THEN '已付款'
          ELSE CASE WHEN r.review_notes = 'Withdrawn by requester' THEN '已撤回' ELSE '已驳回' END END
    ORDER BY b.updated_at DESC, b.created_at DESC, b.document_id DESC LIMIT 1
)
SET i.invoice_revision = 0
WHERE NOT JSON_CONTAINS(JSON_EXTRACT(d.payload, '$.invoiceIds'), CAST(i.invoice_id AS CHAR));

ALTER TABLE club_fund_transactions
    ADD COLUMN recorder_role_at_action VARCHAR(20) NULL,
    ADD UNIQUE KEY uq_fund_reimbursement (reimbursement_id);

DELIMITER $$
CREATE PROCEDURE club_check_purchase_approval(
    IN requester BIGINT UNSIGNED, IN approver BIGINT UNSIGNED,
    IN decision VARCHAR(10), IN requested DATETIME, IN decided DATETIME, IN notes TEXT,
    OUT approval_role VARCHAR(20)
)
BEGIN
    DECLARE request_club CHAR(6);
    DECLARE approver_club CHAR(6);
    SET approval_role = NULL;
    IF decision = 'pending' THEN
        IF approver IS NOT NULL OR decided IS NOT NULL OR notes IS NOT NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Pending procurement cannot have approval details.';
        END IF;
    ELSE
        SELECT club_id INTO request_club FROM student_club_memberships WHERE member_id = requester FOR UPDATE;
        SELECT club_id, member_role INTO approver_club, approval_role
        FROM student_club_memberships WHERE member_id = approver FOR UPDATE;
        IF approver_club IS NULL OR BINARY approver_club <> BINARY request_club
            OR (approval_role <> 'president' AND NOT (
                decision = 'rejected' AND approver = requester AND COALESCE(notes, '') = 'Withdrawn by requester'))
            OR decided IS NULL OR decided < requested
            OR (decision = 'rejected' AND COALESCE(TRIM(notes), '') = '') THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Procurement requires a valid decision by the club president.';
        END IF;
    END IF;
END$$

CREATE TRIGGER club_purchase_requests_bi BEFORE INSERT ON club_purchase_requests FOR EACH ROW
BEGIN
    DECLARE action_role VARCHAR(20);
    CALL club_check_purchase_approval(NEW.requester_member_id, NEW.approver_member_id,
        NEW.approval_status, NEW.requested_at, NEW.decided_at, NEW.approval_notes, action_role);
    SET NEW.approval_role_at_action = action_role;
END$$

CREATE TRIGGER club_purchase_requests_bu BEFORE UPDATE ON club_purchase_requests FOR EACH ROW
BEGIN
    DECLARE action_role VARCHAR(20);
    IF OLD.approval_status = 'pending' THEN
        CALL club_check_purchase_approval(NEW.requester_member_id, NEW.approver_member_id,
            NEW.approval_status, NEW.requested_at, NEW.decided_at, NEW.approval_notes, action_role);
        SET NEW.approval_role_at_action = action_role;
    ELSEIF NOT (NEW.approval_status <=> OLD.approval_status AND NEW.approver_member_id <=> OLD.approver_member_id
        AND NEW.requester_member_id <=> OLD.requester_member_id AND NEW.requested_at <=> OLD.requested_at
        AND NEW.decided_at <=> OLD.decided_at AND NEW.approval_notes <=> OLD.approval_notes
        AND NEW.approval_role_at_action <=> OLD.approval_role_at_action) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A recorded procurement decision cannot be changed.';
    END IF;
END$$

CREATE TRIGGER club_purchase_orders_bi BEFORE INSERT ON purchase_orders FOR EACH ROW
BEGIN
    DECLARE buyer_role VARCHAR(20);
    DECLARE requester BIGINT UNSIGNED;
    DECLARE decision_at DATETIME;
    IF NEW.initial_item_type_id IS NULL OR COALESCE(NEW.initial_quantity, 0) = 0
        OR NEW.initial_unit_price IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A purchase order requires at least one valid line.';
    END IF;
    SELECT member_role INTO buyer_role FROM student_club_memberships WHERE member_id = NEW.buyer_member_id FOR UPDATE;
    IF NEW.purchase_request_id IS NULL THEN
        IF COALESCE(buyer_role, '') <> 'president' THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only the club president can register a direct purchase.';
        END IF;
    ELSE
        SELECT requester_member_id, decided_at INTO requester, decision_at
        FROM club_purchase_requests WHERE purchase_request_id = NEW.purchase_request_id AND approval_status = 'approved' FOR UPDATE;
        IF requester IS NULL OR requester <> NEW.buyer_member_id OR decision_at IS NULL OR NEW.purchased_on < DATE(decision_at) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Purchase order must match the approved request and purchase date.';
        END IF;
    END IF;
    SET NEW.buyer_role_at_action = buyer_role;
END$$

CREATE TRIGGER club_purchase_orders_ai AFTER INSERT ON purchase_orders FOR EACH ROW
    INSERT INTO purchase_order_items(purchase_id, item_type_id, quantity, unit_price, is_initial_line)
    VALUES(NEW.purchase_id, NEW.initial_item_type_id, NEW.initial_quantity, NEW.initial_unit_price, 1)$$

CREATE TRIGGER club_purchase_orders_bu BEFORE UPDATE ON purchase_orders FOR EACH ROW
BEGIN
    IF NOT (NEW.purchase_id <=> OLD.purchase_id AND NEW.buyer_member_id <=> OLD.buyer_member_id
        AND NEW.purchased_on <=> OLD.purchased_on AND NEW.purchase_request_id <=> OLD.purchase_request_id
        AND NEW.initial_item_type_id <=> OLD.initial_item_type_id AND NEW.initial_quantity <=> OLD.initial_quantity
        AND NEW.initial_unit_price <=> OLD.initial_unit_price AND NEW.buyer_role_at_action <=> OLD.buyer_role_at_action) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A registered purchase order header cannot be changed.';
    END IF;
END$$

CREATE TRIGGER club_purchase_lines_bi BEFORE INSERT ON purchase_order_items FOR EACH ROW
BEGIN
    IF COALESCE(NEW.quantity, 0) <= 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Purchase quantity must be greater than zero.';
    END IF;
    SET NEW.received_quantity = 0;
END$$

CREATE TRIGGER club_purchase_lines_bu BEFORE UPDATE ON purchase_order_items FOR EACH ROW
BEGIN
    DECLARE actual_units INT;
    IF COALESCE(NEW.quantity, 0) <= 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Purchase quantity must be greater than zero.';
    END IF;
    IF NEW.received_quantity > NEW.quantity THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Purchase quantity cannot be lower than received quantity.';
    END IF;
    IF NEW.purchase_id <> OLD.purchase_id OR NEW.is_initial_line <> OLD.is_initial_line THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A purchase line cannot be moved to another order or change its initial-line flag.';
    END IF;
    IF NEW.received_quantity <> OLD.received_quantity THEN
        SELECT COUNT(*) INTO actual_units FROM club_inventory_units
        WHERE purchase_line_id = OLD.purchase_line_id LOCK IN SHARE MODE;
        IF NEW.received_quantity <> actual_units THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The received quantity is maintained by inventory registration.';
        END IF;
    END IF;
END$$

CREATE TRIGGER club_purchase_lines_bd BEFORE DELETE ON purchase_order_items FOR EACH ROW
BEGIN
    IF OLD.is_initial_line = 1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The initial purchase line must be retained.';
    END IF;
END$$

CREATE PROCEDURE club_receive_one(
    IN line_id BIGINT UNSIGNED, IN owner_club CHAR(6)
)
BEGIN
    DECLARE purchasing_club CHAR(6);
    UPDATE purchase_order_items SET received_quantity = received_quantity + 1
    WHERE purchase_line_id = line_id AND received_quantity < quantity;
    IF ROW_COUNT() <> 1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Received quantity exceeds the purchase line, or the purchase line does not exist.';
    END IF;
    SELECT m.club_id INTO purchasing_club
    FROM purchase_order_items i JOIN purchase_orders p USING (purchase_id)
    JOIN student_club_memberships m ON m.member_id = p.buyer_member_id
    WHERE i.purchase_line_id = line_id LOCK IN SHARE MODE;
    IF BINARY owner_club <> BINARY purchasing_club THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Received asset must match the purchasing club.';
    END IF;
END$$

CREATE TRIGGER club_inventory_units_bi BEFORE INSERT ON club_inventory_units FOR EACH ROW
BEGIN
    IF LEFT(NEW.asset_id, 6) <> NEW.club_id THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Asset ID prefix must match its owning club.';
    END IF;
END$$

CREATE TRIGGER club_inventory_units_ai AFTER INSERT ON club_inventory_units FOR EACH ROW
BEGIN
    IF NEW.purchase_line_id IS NOT NULL THEN
        CALL club_receive_one(NEW.purchase_line_id, NEW.club_id);
    END IF;
END$$

CREATE TRIGGER club_inventory_units_bu BEFORE UPDATE ON club_inventory_units FOR EACH ROW
BEGIN
    IF LEFT(NEW.asset_id, 6) <> NEW.club_id THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Asset ID prefix must match its owning club.';
    END IF;
    IF OLD.purchase_line_id IS NOT NULL AND NOT (NEW.purchase_line_id <=> OLD.purchase_line_id
        AND NEW.club_id <=> OLD.club_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Registered purchase provenance cannot be changed.';
    END IF;
END$$

CREATE TRIGGER club_inventory_units_au AFTER UPDATE ON club_inventory_units FOR EACH ROW
BEGIN
    IF OLD.purchase_line_id IS NULL AND NEW.purchase_line_id IS NOT NULL THEN
        CALL club_receive_one(NEW.purchase_line_id, NEW.club_id);
    END IF;
END$$

CREATE TRIGGER club_inventory_units_ad AFTER DELETE ON club_inventory_units FOR EACH ROW
BEGIN
    IF OLD.purchase_line_id IS NOT NULL THEN
        UPDATE purchase_order_items SET received_quantity = received_quantity - 1 WHERE purchase_line_id = OLD.purchase_line_id;
    END IF;
END$$

CREATE PROCEDURE club_check_handover(IN request_id BIGINT UNSIGNED, IN unit_id CHAR(12))
BEGIN
    DECLARE approval VARCHAR(10);
    DECLARE lender CHAR(6);
    DECLARE owner_club CHAR(6);
    DECLARE request_kind VARCHAR(10);
    DECLARE stock_kind VARCHAR(15);
    DECLARE stock_status VARCHAR(25);
    SELECT approval_status, lending_club_id, request_type INTO approval, lender, request_kind
    FROM inventory_borrowing_and_issuance_requests WHERE loan_request_id = request_id FOR UPDATE;
    SELECT a.club_id, a.status, t.consumption_type INTO owner_club, stock_status, stock_kind
    FROM club_inventory_units a JOIN inventory_item_types t USING (item_type_id)
    WHERE a.asset_id = unit_id FOR UPDATE;
    IF COALESCE(approval, '') <> 'approved' OR owner_club IS NULL OR BINARY lender <> BINARY owner_club
        OR (request_kind = 'loan' AND (stock_kind <> 'non_consumable' OR stock_status <> 'available'))
        OR (request_kind = 'issue' AND (stock_kind <> 'consumable' OR stock_status <> 'available_for_issue')) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Handover requires an approved request and an available asset of the correct club and type.';
    END IF;
END$$

CREATE TRIGGER club_loan_items_bi BEFORE INSERT ON inventory_borrowing_and_issuance_request_items FOR EACH ROW
BEGIN
    IF NEW.returned_at IS NOT NULL OR NEW.return_inspection_status IS NOT NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Record any return after registering the loan handover.';
    END IF;
    IF NEW.issued_at IS NOT NULL THEN
        CALL club_check_handover(NEW.loan_request_id, NEW.asset_id);
    END IF;
END$$

CREATE TRIGGER club_loan_items_bu BEFORE UPDATE ON inventory_borrowing_and_issuance_request_items FOR EACH ROW
BEGIN
    DECLARE request_kind VARCHAR(10);
    IF NEW.returned_at IS NOT NULL AND NOT (NEW.returned_at <=> OLD.returned_at
        AND NEW.return_inspection_status <=> OLD.return_inspection_status) THEN
        SELECT request_type INTO request_kind FROM inventory_borrowing_and_issuance_requests WHERE loan_request_id = NEW.loan_request_id;
        IF request_kind <> 'loan' OR NEW.issued_at IS NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only an issued loan can be returned.';
        END IF;
    END IF;
    IF OLD.issued_at IS NULL AND NEW.issued_at IS NOT NULL THEN
        CALL club_check_handover(NEW.loan_request_id, NEW.asset_id);
    ELSEIF OLD.issued_at IS NOT NULL AND NOT (NEW.issued_at <=> OLD.issued_at
        AND NEW.loan_request_id <=> OLD.loan_request_id AND NEW.asset_id <=> OLD.asset_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A recorded handover cannot be removed or reassigned.';
    END IF;
END$$

CREATE TRIGGER club_loan_items_bd BEFORE DELETE ON inventory_borrowing_and_issuance_request_items FOR EACH ROW
BEGIN
    IF OLD.issued_at IS NOT NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A recorded handover must be retained.';
    END IF;
END$$

CREATE PROCEDURE club_check_invoice_total(
    IN reimbursement BIGINT UNSIGNED, IN revision_no INT UNSIGNED, IN expected DECIMAL(12, 2)
)
BEGIN
    DECLARE invoice_count INT;
    DECLARE invalid_count INT;
    DECLARE invoice_total DECIMAL(24, 2);
    SELECT COUNT(*), COALESCE(SUM(amount), 0),
           COALESCE(SUM(amount <= 0 OR OCTET_LENGTH(attachment) = 0), 0)
    INTO invoice_count, invoice_total, invalid_count
    FROM reimbursement_invoices WHERE reimbursement_id = reimbursement AND invoice_revision = revision_no LOCK IN SHARE MODE;
    IF invoice_count = 0 OR invalid_count <> 0 OR invoice_total <> expected THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Current invoices and attachments must match the approved reimbursement amount.';
    END IF;
END$$

CREATE PROCEDURE club_require_editable_invoices(IN reimbursement BIGINT UNSIGNED, OUT revision_no INT UNSIGNED)
BEGIN
    DECLARE reimbursement_status VARCHAR(22);
    SELECT status, invoice_revision INTO reimbursement_status, revision_no
    FROM purchase_reimbursement_requests WHERE reimbursement_id = reimbursement FOR UPDATE;
    IF COALESCE(reimbursement_status, '') <> 'pending_review' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invoices can only be changed before reimbursement review.';
    END IF;
END$$

CREATE TRIGGER club_invoices_bi BEFORE INSERT ON reimbursement_invoices FOR EACH ROW
BEGIN
    DECLARE revision_no INT UNSIGNED;
    CALL club_require_editable_invoices(NEW.reimbursement_id, revision_no);
    SET NEW.invoice_revision = revision_no;
END$$

CREATE TRIGGER club_invoices_bu BEFORE UPDATE ON reimbursement_invoices FOR EACH ROW
BEGIN
    DECLARE revision_no INT UNSIGNED;
    CALL club_require_editable_invoices(OLD.reimbursement_id, revision_no);
    IF NEW.reimbursement_id <> OLD.reimbursement_id OR NEW.invoice_revision <> OLD.invoice_revision
        OR OLD.invoice_revision <> revision_no THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'An invoice cannot be reassigned or changed after resubmission.';
    END IF;
END$$

CREATE TRIGGER club_invoices_bd BEFORE DELETE ON reimbursement_invoices FOR EACH ROW
BEGIN
    DECLARE revision_no INT UNSIGNED;
    CALL club_require_editable_invoices(OLD.reimbursement_id, revision_no);
    IF OLD.invoice_revision <> revision_no THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invoices from earlier submissions must be retained.';
    END IF;
END$$

CREATE TRIGGER club_reimbursements_bi BEFORE INSERT ON purchase_reimbursement_requests FOR EACH ROW
BEGIN
    IF NEW.status <> 'pending_review' OR NEW.requested_amount <= 0
        OR NEW.reviewer_member_id IS NOT NULL OR NEW.reviewed_at IS NOT NULL OR NEW.review_notes IS NOT NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A new reimbursement must start pending review with a positive amount.';
    END IF;
    SET NEW.invoice_revision = 1, NEW.review_role_at_action = NULL;
END$$

CREATE TRIGGER club_reimbursements_bu BEFORE UPDATE ON purchase_reimbursement_requests FOR EACH ROW
BEGIN
    DECLARE buyer BIGINT UNSIGNED;
    DECLARE buyer_club CHAR(6);
    DECLARE reviewer_club CHAR(6);
    DECLARE reviewer_role VARCHAR(20);
    DECLARE purchase_total DECIMAL(24, 2);
    IF NEW.purchase_id <> OLD.purchase_id OR NEW.requested_amount <= 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A reimbursement must retain its purchase and a positive amount.';
    END IF;
    SET NEW.invoice_revision = OLD.invoice_revision, NEW.review_role_at_action = OLD.review_role_at_action;
    IF OLD.status = 'returned_for_revision' AND NEW.status = 'pending_review' THEN
        SET NEW.invoice_revision = OLD.invoice_revision + 1, NEW.review_role_at_action = NULL,
            NEW.reviewer_member_id = NULL, NEW.reviewed_at = NULL, NEW.review_notes = NULL;
    ELSEIF OLD.status = 'pending_review' AND NEW.status IN ('pending_payment', 'returned_for_revision') THEN
        SELECT p.buyer_member_id, m.club_id INTO buyer, buyer_club
        FROM purchase_orders p JOIN student_club_memberships m ON m.member_id = p.buyer_member_id
        WHERE p.purchase_id = OLD.purchase_id LOCK IN SHARE MODE;
        SELECT club_id, member_role INTO reviewer_club, reviewer_role
        FROM student_club_memberships WHERE member_id = NEW.reviewer_member_id FOR UPDATE;
        IF reviewer_club IS NULL OR BINARY reviewer_club <> BINARY buyer_club
            OR (reviewer_role <> 'finance_officer' AND NOT (
                NEW.status = 'returned_for_revision' AND NEW.reviewer_member_id = buyer
                AND COALESCE(NEW.review_notes, '') = 'Withdrawn by requester'))
            OR NEW.reviewed_at IS NULL OR NEW.reviewed_at < OLD.submitted_at
            OR NEW.requested_amount <> OLD.requested_amount OR NEW.submitted_at <> OLD.submitted_at THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Reimbursement review requires an authorized member of the purchasing club.';
        END IF;
        SET NEW.review_role_at_action = reviewer_role;
        IF NEW.status = 'pending_payment' THEN
            CALL club_check_invoice_total(OLD.reimbursement_id, OLD.invoice_revision, OLD.requested_amount);
            SELECT COALESCE(SUM(quantity * unit_price), 0) INTO purchase_total
            FROM purchase_order_items WHERE purchase_id = OLD.purchase_id LOCK IN SHARE MODE;
            IF NEW.requested_amount > purchase_total THEN
                SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Reimbursement amount exceeds its purchase order.';
            END IF;
        END IF;
    ELSEIF OLD.status = 'pending_payment' AND NEW.status = 'paid'
        AND NEW.requested_amount = OLD.requested_amount AND NEW.submitted_at = OLD.submitted_at
        AND NEW.reviewer_member_id <=> OLD.reviewer_member_id AND NEW.reviewed_at <=> OLD.reviewed_at
        AND NEW.review_notes <=> OLD.review_notes
        AND EXISTS (SELECT 1 FROM club_fund_transactions f WHERE f.reimbursement_id = OLD.reimbursement_id) THEN
        SET NEW.review_role_at_action = OLD.review_role_at_action;
    ELSEIF OLD.status = 'pending_review' AND NEW.status = 'pending_review'
        AND NEW.reviewer_member_id IS NULL AND NEW.reviewed_at IS NULL AND NEW.review_notes IS NULL THEN
        SET NEW.review_role_at_action = NULL;
    ELSE
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid reimbursement transition. Record payment through the linked fund transaction.';
    END IF;
END$$

CREATE TRIGGER club_fund_transactions_bi BEFORE INSERT ON club_fund_transactions FOR EACH ROW
BEGIN
    DECLARE payment_status VARCHAR(22);
    DECLARE approved_amount DECIMAL(12, 2);
    DECLARE review_time DATETIME;
    DECLARE revision_no INT UNSIGNED;
    DECLARE purchasing_club CHAR(6);
    DECLARE recorder_role VARCHAR(20);
    SELECT member_role INTO recorder_role FROM student_club_memberships
    WHERE user_id = NEW.recorded_by_user_id AND club_id = NEW.club_id FOR UPDATE;
    IF (NEW.category = 'purchase_expense' AND NEW.reimbursement_id IS NULL)
        OR (NEW.category <> 'purchase_expense' AND NEW.reimbursement_id IS NOT NULL) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Purchase expenses must link to exactly one reimbursement.';
    END IF;
    IF NEW.reimbursement_id IS NOT NULL THEN
        SELECT r.status, r.requested_amount, r.reviewed_at, r.invoice_revision, m.club_id
        INTO payment_status, approved_amount, review_time, revision_no, purchasing_club
        FROM purchase_reimbursement_requests r JOIN purchase_orders p USING (purchase_id)
        JOIN student_club_memberships m ON m.member_id = p.buyer_member_id
        WHERE r.reimbursement_id = NEW.reimbursement_id FOR UPDATE;
        IF COALESCE(payment_status, '') <> 'pending_payment' OR COALESCE(recorder_role, '') <> 'finance_officer'
            OR NEW.amount <= 0 OR NEW.amount <> approved_amount OR BINARY NEW.club_id <> BINARY purchasing_club
            OR review_time IS NULL OR NEW.posted_at < review_time THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Payment must match a pending reimbursement, its amount and its club finance officer.';
        END IF;
        CALL club_check_invoice_total(NEW.reimbursement_id, revision_no, approved_amount);
    END IF;
    SET NEW.recorder_role_at_action = recorder_role;
END$$

CREATE TRIGGER club_fund_transactions_ai AFTER INSERT ON club_fund_transactions FOR EACH ROW
BEGIN
    IF NEW.reimbursement_id IS NOT NULL THEN
        UPDATE purchase_reimbursement_requests SET status = 'paid' WHERE reimbursement_id = NEW.reimbursement_id;
    END IF;
END$$

CREATE TRIGGER club_fund_transactions_bu BEFORE UPDATE ON club_fund_transactions FOR EACH ROW
BEGIN
    IF OLD.reimbursement_id IS NOT NULL OR NEW.reimbursement_id IS NOT NULL
        OR OLD.category = 'purchase_expense' OR NEW.category = 'purchase_expense'
        OR NOT (NEW.recorder_role_at_action <=> OLD.recorder_role_at_action) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A reimbursement payment or its role at posting cannot be edited.';
    END IF;
END$$

CREATE TRIGGER club_fund_transactions_bd BEFORE DELETE ON club_fund_transactions FOR EACH ROW
BEGIN
    IF OLD.reimbursement_id IS NOT NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A reimbursement payment must be retained.';
    END IF;
END$$

-- Create the deployment marker last. Updated PHP requires this view.
CREATE VIEW club_business_integrity_version AS SELECT 1 AS revision$$
DELIMITER ;
