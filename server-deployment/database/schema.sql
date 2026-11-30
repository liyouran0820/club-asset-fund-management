-- Base database schema for a fresh server deployment.
-- Then run migrations/20261129-business-integrity.sql before enabling website workflows.
-- Create and select the target database before running this file.
-- Includes 17 core tables and three tables for club applications, documents, and notifications.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS student_user_accounts (
    user_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(254) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    PRIMARY KEY (user_id),
    UNIQUE KEY uq_student_user_accounts_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC;

CREATE TABLE IF NOT EXISTS student_clubs (
    club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    club_name VARCHAR(150) NOT NULL,
    PRIMARY KEY (club_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_system_administrators (
    user_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (user_id),
    CONSTRAINT fk_club_system_administrators_user
        FOREIGN KEY (user_id) REFERENCES student_user_accounts (user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_club_memberships (
    member_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    member_role ENUM('president', 'finance_officer', 'asset_manager', 'member') NOT NULL DEFAULT 'member',
    joined_on DATE NOT NULL,
    PRIMARY KEY (member_id),
    UNIQUE KEY uq_student_club_memberships_user_club (user_id, club_id),
    KEY idx_student_club_memberships_club_role (club_id, member_role),
    CONSTRAINT fk_student_club_memberships_user
        FOREIGN KEY (user_id) REFERENCES student_user_accounts (user_id),
    CONSTRAINT fk_student_club_memberships_club
        FOREIGN KEY (club_id) REFERENCES student_clubs (club_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_item_types (
    item_type_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    item_name VARCHAR(150) NOT NULL,
    category VARCHAR(100) NOT NULL,
    consumption_type ENUM('consumable', 'non_consumable') NOT NULL,
    unit_of_measure VARCHAR(30) NOT NULL,
    specification VARCHAR(255) NULL,
    PRIMARY KEY (item_type_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_purchase_requests (
    purchase_request_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    requester_member_id BIGINT UNSIGNED NOT NULL,
    proposed_items TEXT NOT NULL,
    purpose TEXT NOT NULL,
    estimated_amount DECIMAL(12, 2) UNSIGNED NOT NULL,
    requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    approval_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
    approver_member_id BIGINT UNSIGNED NULL,
    decided_at DATETIME NULL,
    approval_notes TEXT NULL,
    PRIMARY KEY (purchase_request_id),
    KEY idx_club_purchase_requests_requester_time (requester_member_id, requested_at),
    CONSTRAINT fk_club_purchase_requests_requester
        FOREIGN KEY (requester_member_id) REFERENCES student_club_memberships (member_id),
    CONSTRAINT fk_club_purchase_requests_approver
        FOREIGN KEY (approver_member_id) REFERENCES student_club_memberships (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_orders (
    purchase_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    purchased_on DATE NOT NULL,
    buyer_member_id BIGINT UNSIGNED NOT NULL,
    purchase_request_id BIGINT UNSIGNED NULL,
    PRIMARY KEY (purchase_id),
    CONSTRAINT fk_purchase_orders_buyer
        FOREIGN KEY (buyer_member_id) REFERENCES student_club_memberships (member_id),
    CONSTRAINT fk_purchase_orders_request
        FOREIGN KEY (purchase_request_id) REFERENCES club_purchase_requests (purchase_request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_order_items (
    purchase_line_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    purchase_id BIGINT UNSIGNED NOT NULL,
    item_type_id BIGINT UNSIGNED NOT NULL,
    quantity INT UNSIGNED NOT NULL,
    unit_price DECIMAL(12, 2) UNSIGNED NOT NULL,
    PRIMARY KEY (purchase_line_id),
    UNIQUE KEY uq_purchase_order_items_id_type (purchase_line_id, item_type_id),
    CONSTRAINT fk_purchase_order_items_purchase
        FOREIGN KEY (purchase_id) REFERENCES purchase_orders (purchase_id),
    CONSTRAINT fk_purchase_order_items_item_type
        FOREIGN KEY (item_type_id) REFERENCES inventory_item_types (item_type_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_inventory_units (
    -- The first six characters of asset_id identify the owning club.
    asset_id CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    item_type_id BIGINT UNSIGNED NOT NULL,
    purchase_line_id BIGINT UNSIGNED NULL,
    acquired_or_registered_on DATE NOT NULL,
    storage_location VARCHAR(150) NULL,
    status ENUM(
        'available', 'on_loan', 'available_for_issue', 'issued', 'under_repair', 'written_off', 'sold'
    ) NOT NULL,
    PRIMARY KEY (asset_id),
    KEY idx_club_inventory_units_club_status_type (club_id, status, item_type_id),
    CONSTRAINT fk_club_inventory_units_club
        FOREIGN KEY (club_id) REFERENCES student_clubs (club_id),
    CONSTRAINT fk_club_inventory_units_item_type
        FOREIGN KEY (item_type_id) REFERENCES inventory_item_types (item_type_id),
    CONSTRAINT fk_club_inventory_units_purchase_line_type
        FOREIGN KEY (purchase_line_id, item_type_id)
        REFERENCES purchase_order_items (purchase_line_id, item_type_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_reimbursement_requests (
    reimbursement_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    purchase_id BIGINT UNSIGNED NOT NULL,
    requested_amount DECIMAL(12, 2) UNSIGNED NOT NULL,
    submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status ENUM('pending_review', 'returned_for_revision', 'pending_payment', 'paid')
        NOT NULL DEFAULT 'pending_review',
    reviewer_member_id BIGINT UNSIGNED NULL,
    reviewed_at DATETIME NULL,
    review_notes TEXT NULL,
    PRIMARY KEY (reimbursement_id),
    UNIQUE KEY uq_purchase_reimbursement_requests_purchase (purchase_id),
    CONSTRAINT fk_purchase_reimbursement_requests_purchase
        FOREIGN KEY (purchase_id) REFERENCES purchase_orders (purchase_id),
    CONSTRAINT fk_purchase_reimbursement_requests_reviewer
        FOREIGN KEY (reviewer_member_id) REFERENCES student_club_memberships (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reimbursement_invoices (
    invoice_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    reimbursement_id BIGINT UNSIGNED NOT NULL,
    invoice_number VARCHAR(64) NOT NULL,
    invoiced_on DATE NOT NULL,
    amount DECIMAL(12, 2) UNSIGNED NOT NULL,
    attachment MEDIUMBLOB NOT NULL,
    PRIMARY KEY (invoice_id),
    CONSTRAINT fk_reimbursement_invoices_reimbursement
        FOREIGN KEY (reimbursement_id) REFERENCES purchase_reimbursement_requests (reimbursement_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_borrowing_and_issuance_requests (
    loan_request_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    request_type ENUM('loan', 'issue') NOT NULL,
    requester_member_id BIGINT UNSIGNED NOT NULL,
    lending_club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    purpose TEXT NOT NULL,
    requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    planned_return_at DATETIME NULL,
    approval_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
    approver_member_id BIGINT UNSIGNED NULL,
    decided_at DATETIME NULL,
    approval_notes TEXT NULL,
    PRIMARY KEY (loan_request_id),
    KEY idx_inventory_requests_lender_status_time (lending_club_id, approval_status, requested_at),
    CONSTRAINT fk_inventory_requests_requester
        FOREIGN KEY (requester_member_id) REFERENCES student_club_memberships (member_id),
    CONSTRAINT fk_inventory_requests_lender
        FOREIGN KEY (lending_club_id) REFERENCES student_clubs (club_id),
    CONSTRAINT fk_inventory_requests_approver
        FOREIGN KEY (approver_member_id) REFERENCES student_club_memberships (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_borrowing_and_issuance_request_items (
    loan_item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    loan_request_id BIGINT UNSIGNED NOT NULL,
    asset_id CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    issuer_member_id BIGINT UNSIGNED NULL,
    issued_at DATETIME NULL,
    condition_at_issue VARCHAR(255) NULL,
    returned_at DATETIME NULL,
    inspector_member_id BIGINT UNSIGNED NULL,
    return_inspection_status ENUM('pending', 'intact', 'damaged', 'lost') NULL,
    reported_return_condition ENUM('intact','damaged','lost') NULL,
    return_reported_at DATETIME NULL,
    return_notes TEXT NULL,
    return_inspected_at DATETIME NULL,
    return_inspection_notes TEXT NULL,
    PRIMARY KEY (loan_item_id),
    UNIQUE KEY uq_inventory_request_items_request_asset (loan_request_id, asset_id),
    UNIQUE KEY uq_inventory_request_items_id_asset (loan_item_id, asset_id),
    KEY idx_inventory_request_items_asset_issue_time (asset_id, issued_at),
    CONSTRAINT fk_inventory_request_items_request
        FOREIGN KEY (loan_request_id) REFERENCES inventory_borrowing_and_issuance_requests (loan_request_id),
    CONSTRAINT fk_inventory_request_items_asset
        FOREIGN KEY (asset_id) REFERENCES club_inventory_units (asset_id),
    CONSTRAINT fk_inventory_request_items_issuer
        FOREIGN KEY (issuer_member_id) REFERENCES student_club_memberships (member_id),
    CONSTRAINT fk_inventory_request_items_inspector
        FOREIGN KEY (inspector_member_id) REFERENCES student_club_memberships (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_damage_and_loss_reports (
    damage_report_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    asset_id CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    loan_item_id BIGINT UNSIGNED NULL,
    reporter_member_id BIGINT UNSIGNED NOT NULL,
    reason_category ENUM('damage', 'loss') NOT NULL,
    description TEXT NOT NULL,
    reported_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status ENUM('pending', 'under_repair', 'repaired', 'written_off') NOT NULL DEFAULT 'pending',
    confirmer_member_id BIGINT UNSIGNED NULL,
    confirmed_at DATETIME NULL,
    PRIMARY KEY (damage_report_id),
    UNIQUE KEY uq_inventory_damage_and_loss_reports_id_asset (damage_report_id, asset_id),
    CONSTRAINT fk_inventory_damage_and_loss_reports_asset
        FOREIGN KEY (asset_id) REFERENCES club_inventory_units (asset_id),
    CONSTRAINT fk_inventory_damage_and_loss_reports_loan_asset
        FOREIGN KEY (loan_item_id, asset_id) REFERENCES inventory_borrowing_and_issuance_request_items (loan_item_id, asset_id),
    CONSTRAINT fk_inventory_damage_and_loss_reports_reporter
        FOREIGN KEY (reporter_member_id) REFERENCES student_club_memberships (member_id),
    CONSTRAINT fk_inventory_damage_and_loss_reports_confirmer
        FOREIGN KEY (confirmer_member_id) REFERENCES student_club_memberships (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_repair_work_orders (
    maintenance_order_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    asset_id CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    damage_report_id BIGINT UNSIGNED NULL,
    fault_description TEXT NOT NULL,
    reported_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME NULL,
    status ENUM('pending', 'in_progress', 'repaired', 'unrepairable') NOT NULL DEFAULT 'pending',
    repair_result TEXT NULL,
    PRIMARY KEY (maintenance_order_id),
    CONSTRAINT fk_inventory_repair_work_orders_asset
        FOREIGN KEY (asset_id) REFERENCES club_inventory_units (asset_id),
    CONSTRAINT fk_inventory_repair_work_orders_damage_asset
        FOREIGN KEY (damage_report_id, asset_id) REFERENCES inventory_damage_and_loss_reports (damage_report_id, asset_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_unit_sale_records (
    sale_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    asset_id CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    sold_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    buyer_notes VARCHAR(255) NULL,
    PRIMARY KEY (sale_id),
    UNIQUE KEY uq_inventory_unit_sale_records_asset (asset_id),
    CONSTRAINT fk_inventory_unit_sale_records_asset
        FOREIGN KEY (asset_id) REFERENCES club_inventory_units (asset_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_fund_transactions (
    fund_transaction_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    category ENUM(
        'school_funding', 'activity_income', 'sale_income',
        'purchase_expense', 'repair_expense', 'activity_expense'
    ) NOT NULL,
    amount DECIMAL(12, 2) UNSIGNED NOT NULL,
    posted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    recorded_by_user_id BIGINT UNSIGNED NOT NULL,
    summary VARCHAR(255) NOT NULL,
    reimbursement_id BIGINT UNSIGNED NULL,
    maintenance_order_id BIGINT UNSIGNED NULL,
    sale_id BIGINT UNSIGNED NULL,
    PRIMARY KEY (fund_transaction_id),
    KEY idx_club_fund_transactions_club_time (club_id, posted_at),
    CONSTRAINT fk_club_fund_transactions_club
        FOREIGN KEY (club_id) REFERENCES student_clubs (club_id),
    CONSTRAINT fk_club_fund_transactions_recorder
        FOREIGN KEY (recorded_by_user_id) REFERENCES student_user_accounts (user_id),
    CONSTRAINT fk_club_fund_transactions_reimbursement
        FOREIGN KEY (reimbursement_id) REFERENCES purchase_reimbursement_requests (reimbursement_id),
    CONSTRAINT fk_club_fund_transactions_maintenance
        FOREIGN KEY (maintenance_order_id) REFERENCES inventory_repair_work_orders (maintenance_order_id),
    CONSTRAINT fk_club_fund_transactions_sale
        FOREIGN KEY (sale_id) REFERENCES inventory_unit_sale_records (sale_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Club membership applications.
CREATE TABLE IF NOT EXISTS club_join_applications (
 application_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 message TEXT NOT NULL,
 status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
 applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 reviewed_by BIGINT UNSIGNED NULL,
 reviewed_at DATETIME NULL,
 review_note TEXT NULL,
 UNIQUE KEY user_club (user_id,club_id),
 KEY club_status_time (club_id,status,applied_at),
 FOREIGN KEY (user_id) REFERENCES student_user_accounts(user_id),
 FOREIGN KEY (club_id) REFERENCES student_clubs(club_id),
 FOREIGN KEY (reviewed_by) REFERENCES student_user_accounts(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Business documents and notification state.
CREATE TABLE IF NOT EXISTS club_business_documents (
 document_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 owner_club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 actor_user_id BIGINT UNSIGNED NOT NULL,
 document_type VARCHAR(24) NOT NULL,
 document_status VARCHAR(40) NOT NULL,
 entity_kind VARCHAR(64) NOT NULL,
 entity_id BIGINT UNSIGNED NOT NULL,
 payload MEDIUMTEXT NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY business_club_type (club_id,document_type),
 KEY business_owner_status (owner_club_id,document_status),
 KEY business_entity (entity_kind,entity_id),
 CONSTRAINT business_document_club_fk FOREIGN KEY (club_id) REFERENCES student_clubs(club_id),
 CONSTRAINT business_document_owner_fk FOREIGN KEY (owner_club_id) REFERENCES student_clubs(club_id),
 CONSTRAINT business_document_actor_fk FOREIGN KEY (actor_user_id) REFERENCES student_user_accounts(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_notification_states (
 user_id BIGINT UNSIGNED NOT NULL,
 club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 state_json MEDIUMTEXT NOT NULL,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (user_id,club_id),
 CONSTRAINT notification_state_user_fk FOREIGN KEY (user_id) REFERENCES student_user_accounts(user_id),
 CONSTRAINT notification_state_club_fk FOREIGN KEY (club_id) REFERENCES student_clubs(club_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- System administrator bootstrap for the project schema.
-- A new password is returned only when this import creates the account.
SET @club_admin_password = NULL, @club_admin_salt = NULL;
-- Both branches use the database server's cryptographic random generator.
/*!50700 SET @club_admin_password = LOWER(HEX(RANDOM_BYTES(24))), @club_admin_salt = LOWER(HEX(RANDOM_BYTES(16))) */;
/*M!101000 SET @club_admin_password = LOWER(HEX(RANDOM_BYTES(24))), @club_admin_salt = LOWER(HEX(RANDOM_BYTES(16))) */;

START TRANSACTION;
INSERT INTO student_user_accounts (full_name, email, password_hash)
SELECT 'System Administrator', 'admin@email.com',
    CONCAT('club-sql-admin:', @club_admin_salt, ':', SHA2(CONCAT(@club_admin_salt, ':', @club_admin_password), 256))
WHERE @club_admin_password IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM student_user_accounts WHERE email = 'admin@email.com');

SET @club_created_admin_id = IF(ROW_COUNT() = 1, LAST_INSERT_ID(), NULL);
INSERT INTO club_system_administrators (user_id)
SELECT @club_created_admin_id WHERE @club_created_admin_id IS NOT NULL;
COMMIT;

SELECT
    CASE
        WHEN @club_created_admin_id IS NOT NULL THEN 'Administrator created. Save this password now.'
        WHEN @club_admin_password IS NULL THEN 'Use php server-deployment/tools/create-system-admin.php on this database version.'
        ELSE 'Account already exists. No password or permission was changed.'
    END AS setup_status,
    'admin' AS username,
    'admin@email.com' AS email,
    IF(@club_created_admin_id IS NULL, NULL, @club_admin_password) AS password;
