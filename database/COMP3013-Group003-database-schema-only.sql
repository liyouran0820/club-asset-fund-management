-- Database schema for COMP3013 Group 003.
-- Derived from the schema in database snapshot commit 8714ab8.
-- Run once in a selected empty database using an account with schema creation privileges.

SET NAMES utf8mb4 COLLATE utf8mb4_general_ci;

CREATE TABLE `student_clubs` (
  `club_id` char(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `club_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`club_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `student_user_accounts` (
  `user_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `full_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(254) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_student_user_accounts_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC;

CREATE TABLE `inventory_item_types` (
  `item_type_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `item_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `consumption_type` enum('consumable','non_consumable') COLLATE utf8mb4_unicode_ci NOT NULL,
  `unit_of_measure` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `specification` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`item_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `club_business_documents` (
  `document_id` varchar(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `club_id` char(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `owner_club_id` char(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `actor_user_id` bigint(20) unsigned NOT NULL,
  `document_type` varchar(24) COLLATE utf8mb4_unicode_ci NOT NULL,
  `document_status` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entity_kind` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entity_id` bigint(20) unsigned NOT NULL,
  `payload` mediumtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `revision` int(10) unsigned NOT NULL DEFAULT '1',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`document_id`),
  KEY `business_club_type` (`club_id`,`document_type`),
  KEY `business_owner_status` (`owner_club_id`,`document_status`),
  KEY `business_entity` (`entity_kind`,`entity_id`),
  KEY `business_document_actor_fk` (`actor_user_id`),
  CONSTRAINT `business_document_actor_fk` FOREIGN KEY (`actor_user_id`) REFERENCES `student_user_accounts` (`user_id`),
  CONSTRAINT `business_document_club_fk` FOREIGN KEY (`club_id`) REFERENCES `student_clubs` (`club_id`),
  CONSTRAINT `business_document_owner_fk` FOREIGN KEY (`owner_club_id`) REFERENCES `student_clubs` (`club_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `club_join_applications` (
  `application_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `club_id` char(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('pending','approved','rejected') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `applied_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `reviewed_by` bigint(20) unsigned DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `review_note` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`application_id`),
  UNIQUE KEY `user_club` (`user_id`,`club_id`),
  KEY `club_status_time` (`club_id`,`status`,`applied_at`),
  KEY `reviewed_by` (`reviewed_by`),
  CONSTRAINT `club_join_applications_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `student_user_accounts` (`user_id`),
  CONSTRAINT `club_join_applications_ibfk_2` FOREIGN KEY (`club_id`) REFERENCES `student_clubs` (`club_id`),
  CONSTRAINT `club_join_applications_ibfk_3` FOREIGN KEY (`reviewed_by`) REFERENCES `student_user_accounts` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `club_notification_states` (
  `user_id` bigint(20) unsigned NOT NULL,
  `club_id` char(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `state_json` mediumtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`,`club_id`),
  KEY `notification_state_club_fk` (`club_id`),
  CONSTRAINT `notification_state_club_fk` FOREIGN KEY (`club_id`) REFERENCES `student_clubs` (`club_id`),
  CONSTRAINT `notification_state_user_fk` FOREIGN KEY (`user_id`) REFERENCES `student_user_accounts` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `club_system_administrators` (
  `user_id` bigint(20) unsigned NOT NULL,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_club_system_administrators_user` FOREIGN KEY (`user_id`) REFERENCES `student_user_accounts` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `student_club_memberships` (
  `member_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `club_id` char(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `member_role` enum('president','finance_officer','asset_manager','member') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'member',
  `joined_on` date NOT NULL,
  PRIMARY KEY (`member_id`),
  UNIQUE KEY `uq_student_club_memberships_user_club` (`user_id`,`club_id`),
  KEY `idx_student_club_memberships_club_role` (`club_id`,`member_role`),
  CONSTRAINT `fk_student_club_memberships_club` FOREIGN KEY (`club_id`) REFERENCES `student_clubs` (`club_id`),
  CONSTRAINT `fk_student_club_memberships_user` FOREIGN KEY (`user_id`) REFERENCES `student_user_accounts` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `club_purchase_requests` (
  `purchase_request_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `requester_member_id` bigint(20) unsigned NOT NULL,
  `proposed_items` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `purpose` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `estimated_amount` decimal(12,2) unsigned NOT NULL,
  `requested_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `approval_status` enum('pending','approved','rejected') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `approver_member_id` bigint(20) unsigned DEFAULT NULL,
  `decided_at` datetime DEFAULT NULL,
  `approval_notes` text COLLATE utf8mb4_unicode_ci,
  `approval_role_at_action` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`purchase_request_id`),
  KEY `idx_club_purchase_requests_requester_time` (`requester_member_id`,`requested_at`),
  KEY `fk_club_purchase_requests_approver` (`approver_member_id`),
  CONSTRAINT `fk_club_purchase_requests_approver` FOREIGN KEY (`approver_member_id`) REFERENCES `student_club_memberships` (`member_id`),
  CONSTRAINT `fk_club_purchase_requests_requester` FOREIGN KEY (`requester_member_id`) REFERENCES `student_club_memberships` (`member_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_borrowing_and_issuance_requests` (
  `loan_request_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `request_type` enum('loan','issue') COLLATE utf8mb4_unicode_ci NOT NULL,
  `requester_member_id` bigint(20) unsigned NOT NULL,
  `lending_club_id` char(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `purpose` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `requested_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `planned_return_at` datetime DEFAULT NULL,
  `approval_status` enum('pending','approved','rejected') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `approver_member_id` bigint(20) unsigned DEFAULT NULL,
  `decided_at` datetime DEFAULT NULL,
  `approval_notes` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`loan_request_id`),
  KEY `idx_inventory_requests_lender_status_time` (`lending_club_id`,`approval_status`,`requested_at`),
  KEY `fk_inventory_requests_requester` (`requester_member_id`),
  KEY `fk_inventory_requests_approver` (`approver_member_id`),
  CONSTRAINT `fk_inventory_requests_approver` FOREIGN KEY (`approver_member_id`) REFERENCES `student_club_memberships` (`member_id`),
  CONSTRAINT `fk_inventory_requests_lender` FOREIGN KEY (`lending_club_id`) REFERENCES `student_clubs` (`club_id`),
  CONSTRAINT `fk_inventory_requests_requester` FOREIGN KEY (`requester_member_id`) REFERENCES `student_club_memberships` (`member_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchase_orders` (
  `purchase_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `purchased_on` date NOT NULL,
  `buyer_member_id` bigint(20) unsigned NOT NULL,
  `purchase_request_id` bigint(20) unsigned DEFAULT NULL,
  `initial_item_type_id` bigint(20) unsigned DEFAULT NULL,
  `initial_quantity` int(10) unsigned DEFAULT NULL,
  `initial_unit_price` decimal(12,2) unsigned DEFAULT NULL,
  `buyer_role_at_action` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`purchase_id`),
  KEY `fk_purchase_orders_buyer` (`buyer_member_id`),
  KEY `fk_purchase_orders_request` (`purchase_request_id`),
  CONSTRAINT `fk_purchase_orders_buyer` FOREIGN KEY (`buyer_member_id`) REFERENCES `student_club_memberships` (`member_id`),
  CONSTRAINT `fk_purchase_orders_request` FOREIGN KEY (`purchase_request_id`) REFERENCES `club_purchase_requests` (`purchase_request_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchase_order_items` (
  `purchase_line_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `purchase_id` bigint(20) unsigned NOT NULL,
  `item_type_id` bigint(20) unsigned NOT NULL,
  `quantity` int(10) unsigned NOT NULL,
  `unit_price` decimal(12,2) unsigned NOT NULL,
  `is_initial_line` tinyint(3) unsigned NOT NULL DEFAULT '0',
  `received_quantity` int(10) unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (`purchase_line_id`),
  UNIQUE KEY `uq_purchase_order_items_id_type` (`purchase_line_id`,`item_type_id`),
  KEY `fk_purchase_order_items_purchase` (`purchase_id`),
  KEY `fk_purchase_order_items_item_type` (`item_type_id`),
  CONSTRAINT `fk_purchase_order_items_item_type` FOREIGN KEY (`item_type_id`) REFERENCES `inventory_item_types` (`item_type_id`),
  CONSTRAINT `fk_purchase_order_items_purchase` FOREIGN KEY (`purchase_id`) REFERENCES `purchase_orders` (`purchase_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchase_reimbursement_requests` (
  `reimbursement_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `purchase_id` bigint(20) unsigned NOT NULL,
  `requested_amount` decimal(12,2) unsigned NOT NULL,
  `submitted_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `status` enum('pending_review','returned_for_revision','pending_payment','paid') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending_review',
  `reviewer_member_id` bigint(20) unsigned DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `review_notes` text COLLATE utf8mb4_unicode_ci,
  `invoice_revision` int(10) unsigned NOT NULL DEFAULT '1',
  `review_role_at_action` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`reimbursement_id`),
  UNIQUE KEY `uq_purchase_reimbursement_requests_purchase` (`purchase_id`),
  KEY `fk_purchase_reimbursement_requests_reviewer` (`reviewer_member_id`),
  CONSTRAINT `fk_purchase_reimbursement_requests_purchase` FOREIGN KEY (`purchase_id`) REFERENCES `purchase_orders` (`purchase_id`),
  CONSTRAINT `fk_purchase_reimbursement_requests_reviewer` FOREIGN KEY (`reviewer_member_id`) REFERENCES `student_club_memberships` (`member_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `club_inventory_units` (
  `asset_id` char(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `club_id` char(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `item_type_id` bigint(20) unsigned NOT NULL,
  `purchase_line_id` bigint(20) unsigned DEFAULT NULL,
  `acquired_or_registered_on` date NOT NULL,
  `storage_location` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('available','on_loan','available_for_issue','issued','under_repair','written_off','sold') COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`asset_id`),
  KEY `idx_club_inventory_units_club_status_type` (`club_id`,`status`,`item_type_id`),
  KEY `fk_club_inventory_units_item_type` (`item_type_id`),
  KEY `fk_club_inventory_units_purchase_line_type` (`purchase_line_id`,`item_type_id`),
  CONSTRAINT `fk_club_inventory_units_club` FOREIGN KEY (`club_id`) REFERENCES `student_clubs` (`club_id`),
  CONSTRAINT `fk_club_inventory_units_item_type` FOREIGN KEY (`item_type_id`) REFERENCES `inventory_item_types` (`item_type_id`),
  CONSTRAINT `fk_club_inventory_units_purchase_line_type` FOREIGN KEY (`purchase_line_id`, `item_type_id`) REFERENCES `purchase_order_items` (`purchase_line_id`, `item_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `reimbursement_invoices` (
  `invoice_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `reimbursement_id` bigint(20) unsigned NOT NULL,
  `invoice_number` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `invoiced_on` date NOT NULL,
  `amount` decimal(12,2) unsigned NOT NULL,
  `attachment` mediumblob NOT NULL,
  `invoice_revision` int(10) unsigned NOT NULL DEFAULT '1',
  PRIMARY KEY (`invoice_id`),
  KEY `idx_invoices_revision` (`reimbursement_id`,`invoice_revision`),
  CONSTRAINT `fk_reimbursement_invoices_reimbursement` FOREIGN KEY (`reimbursement_id`) REFERENCES `purchase_reimbursement_requests` (`reimbursement_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_borrowing_and_issuance_request_items` (
  `loan_item_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `loan_request_id` bigint(20) unsigned NOT NULL,
  `asset_id` char(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `issuer_member_id` bigint(20) unsigned DEFAULT NULL,
  `issued_at` datetime DEFAULT NULL,
  `condition_at_issue` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `returned_at` datetime DEFAULT NULL,
  `inspector_member_id` bigint(20) unsigned DEFAULT NULL,
  `return_inspection_status` enum('pending','intact','damaged','lost') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reported_return_condition` enum('intact','damaged','lost') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `return_reported_at` datetime DEFAULT NULL,
  `return_notes` text COLLATE utf8mb4_unicode_ci,
  `return_inspected_at` datetime DEFAULT NULL,
  `return_inspection_notes` text COLLATE utf8mb4_unicode_ci,
  `occupying_asset_id` varchar(12) CHARACTER SET ascii COLLATE ascii_bin GENERATED ALWAYS AS ((case when ((`issued_at` is not null) and (isnull(`returned_at`) or (coalesce(`return_inspection_status`,'pending') not in ('intact','damaged')))) then rtrim(`asset_id`) end)) STORED,
  PRIMARY KEY (`loan_item_id`),
  UNIQUE KEY `uq_inventory_request_items_request_asset` (`loan_request_id`,`asset_id`),
  UNIQUE KEY `uq_inventory_request_items_id_asset` (`loan_item_id`,`asset_id`),
  UNIQUE KEY `uq_loan_occupying_asset` (`occupying_asset_id`),
  KEY `idx_inventory_request_items_asset_issue_time` (`asset_id`,`issued_at`),
  KEY `fk_inventory_request_items_issuer` (`issuer_member_id`),
  KEY `fk_inventory_request_items_inspector` (`inspector_member_id`),
  CONSTRAINT `fk_inventory_request_items_asset` FOREIGN KEY (`asset_id`) REFERENCES `club_inventory_units` (`asset_id`),
  CONSTRAINT `fk_inventory_request_items_inspector` FOREIGN KEY (`inspector_member_id`) REFERENCES `student_club_memberships` (`member_id`),
  CONSTRAINT `fk_inventory_request_items_issuer` FOREIGN KEY (`issuer_member_id`) REFERENCES `student_club_memberships` (`member_id`),
  CONSTRAINT `fk_inventory_request_items_request` FOREIGN KEY (`loan_request_id`) REFERENCES `inventory_borrowing_and_issuance_requests` (`loan_request_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_unit_sale_records` (
  `sale_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `asset_id` char(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `sold_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `buyer_notes` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`sale_id`),
  UNIQUE KEY `uq_inventory_unit_sale_records_asset` (`asset_id`),
  CONSTRAINT `fk_inventory_unit_sale_records_asset` FOREIGN KEY (`asset_id`) REFERENCES `club_inventory_units` (`asset_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_damage_and_loss_reports` (
  `damage_report_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `asset_id` char(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `loan_item_id` bigint(20) unsigned DEFAULT NULL,
  `reporter_member_id` bigint(20) unsigned NOT NULL,
  `reason_category` enum('damage','loss') COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `reported_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `status` enum('pending','under_repair','repaired','written_off') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `confirmer_member_id` bigint(20) unsigned DEFAULT NULL,
  `confirmed_at` datetime DEFAULT NULL,
  PRIMARY KEY (`damage_report_id`),
  UNIQUE KEY `uq_inventory_damage_and_loss_reports_id_asset` (`damage_report_id`,`asset_id`),
  KEY `fk_inventory_damage_and_loss_reports_asset` (`asset_id`),
  KEY `fk_inventory_damage_and_loss_reports_loan_asset` (`loan_item_id`,`asset_id`),
  KEY `fk_inventory_damage_and_loss_reports_reporter` (`reporter_member_id`),
  KEY `fk_inventory_damage_and_loss_reports_confirmer` (`confirmer_member_id`),
  CONSTRAINT `fk_inventory_damage_and_loss_reports_asset` FOREIGN KEY (`asset_id`) REFERENCES `club_inventory_units` (`asset_id`),
  CONSTRAINT `fk_inventory_damage_and_loss_reports_confirmer` FOREIGN KEY (`confirmer_member_id`) REFERENCES `student_club_memberships` (`member_id`),
  CONSTRAINT `fk_inventory_damage_and_loss_reports_loan_asset` FOREIGN KEY (`loan_item_id`, `asset_id`) REFERENCES `inventory_borrowing_and_issuance_request_items` (`loan_item_id`, `asset_id`),
  CONSTRAINT `fk_inventory_damage_and_loss_reports_reporter` FOREIGN KEY (`reporter_member_id`) REFERENCES `student_club_memberships` (`member_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_repair_work_orders` (
  `maintenance_order_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `asset_id` char(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `damage_report_id` bigint(20) unsigned DEFAULT NULL,
  `fault_description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `reported_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `completed_at` datetime DEFAULT NULL,
  `status` enum('pending','in_progress','repaired','unrepairable') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `repair_result` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`maintenance_order_id`),
  KEY `fk_inventory_repair_work_orders_asset` (`asset_id`),
  KEY `fk_inventory_repair_work_orders_damage_asset` (`damage_report_id`,`asset_id`),
  CONSTRAINT `fk_inventory_repair_work_orders_asset` FOREIGN KEY (`asset_id`) REFERENCES `club_inventory_units` (`asset_id`),
  CONSTRAINT `fk_inventory_repair_work_orders_damage_asset` FOREIGN KEY (`damage_report_id`, `asset_id`) REFERENCES `inventory_damage_and_loss_reports` (`damage_report_id`, `asset_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `club_fund_transactions` (
  `fund_transaction_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `club_id` char(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `category` enum('school_funding','activity_income','sale_income','purchase_expense','repair_expense','activity_expense') COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(12,2) unsigned NOT NULL,
  `posted_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `recorded_by_user_id` bigint(20) unsigned NOT NULL,
  `summary` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reimbursement_id` bigint(20) unsigned DEFAULT NULL,
  `maintenance_order_id` bigint(20) unsigned DEFAULT NULL,
  `sale_id` bigint(20) unsigned DEFAULT NULL,
  `recorder_role_at_action` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`fund_transaction_id`),
  UNIQUE KEY `uq_fund_reimbursement` (`reimbursement_id`),
  KEY `idx_club_fund_transactions_club_time` (`club_id`,`posted_at`),
  KEY `fk_club_fund_transactions_recorder` (`recorded_by_user_id`),
  KEY `fk_club_fund_transactions_maintenance` (`maintenance_order_id`),
  KEY `fk_club_fund_transactions_sale` (`sale_id`),
  CONSTRAINT `fk_club_fund_transactions_club` FOREIGN KEY (`club_id`) REFERENCES `student_clubs` (`club_id`),
  CONSTRAINT `fk_club_fund_transactions_maintenance` FOREIGN KEY (`maintenance_order_id`) REFERENCES `inventory_repair_work_orders` (`maintenance_order_id`),
  CONSTRAINT `fk_club_fund_transactions_recorder` FOREIGN KEY (`recorded_by_user_id`) REFERENCES `student_user_accounts` (`user_id`),
  CONSTRAINT `fk_club_fund_transactions_reimbursement` FOREIGN KEY (`reimbursement_id`) REFERENCES `purchase_reimbursement_requests` (`reimbursement_id`),
  CONSTRAINT `fk_club_fund_transactions_sale` FOREIGN KEY (`sale_id`) REFERENCES `inventory_unit_sale_records` (`sale_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @clubasset_previous_sql_mode = @@SESSION.sql_mode;
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION';

DELIMITER ;;

CREATE DEFINER=CURRENT_USER PROCEDURE `club_check_handover`(IN request_id BIGINT UNSIGNED, IN unit_id CHAR(12))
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
END ;;

CREATE DEFINER=CURRENT_USER PROCEDURE `club_check_invoice_total`(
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
END ;;

CREATE DEFINER=CURRENT_USER PROCEDURE `club_check_purchase_approval`(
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
END ;;

CREATE DEFINER=CURRENT_USER PROCEDURE `club_receive_one`(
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
END ;;

CREATE DEFINER=CURRENT_USER PROCEDURE `club_require_editable_invoices`(IN reimbursement BIGINT UNSIGNED, OUT revision_no INT UNSIGNED)
BEGIN
    DECLARE reimbursement_status VARCHAR(22);
    SELECT status, invoice_revision INTO reimbursement_status, revision_no
    FROM purchase_reimbursement_requests WHERE reimbursement_id = reimbursement FOR UPDATE;
    IF COALESCE(reimbursement_status, '') <> 'pending_review' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invoices can only be changed before reimbursement review.';
    END IF;
END ;;

CREATE DEFINER=CURRENT_USER TRIGGER club_fund_transactions_bi BEFORE INSERT ON club_fund_transactions FOR EACH ROW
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
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_fund_transactions_ai AFTER INSERT ON club_fund_transactions FOR EACH ROW
BEGIN
    IF NEW.reimbursement_id IS NOT NULL THEN
        UPDATE purchase_reimbursement_requests SET status = 'paid' WHERE reimbursement_id = NEW.reimbursement_id;
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_fund_transactions_bu BEFORE UPDATE ON club_fund_transactions FOR EACH ROW
BEGIN
    IF OLD.reimbursement_id IS NOT NULL OR NEW.reimbursement_id IS NOT NULL
        OR OLD.category = 'purchase_expense' OR NEW.category = 'purchase_expense'
        OR NOT (NEW.recorder_role_at_action <=> OLD.recorder_role_at_action) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A reimbursement payment or its role at posting cannot be edited.';
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_fund_transactions_bd BEFORE DELETE ON club_fund_transactions FOR EACH ROW
BEGIN
    IF OLD.reimbursement_id IS NOT NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A reimbursement payment must be retained.';
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_inventory_units_bi BEFORE INSERT ON club_inventory_units FOR EACH ROW
BEGIN
    IF LEFT(NEW.asset_id, 6) <> NEW.club_id THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Asset ID prefix must match its owning club.';
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_inventory_units_ai AFTER INSERT ON club_inventory_units FOR EACH ROW
BEGIN
    IF NEW.purchase_line_id IS NOT NULL THEN
        CALL club_receive_one(NEW.purchase_line_id, NEW.club_id);
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_inventory_units_bu BEFORE UPDATE ON club_inventory_units FOR EACH ROW
BEGIN
    IF LEFT(NEW.asset_id, 6) <> NEW.club_id THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Asset ID prefix must match its owning club.';
    END IF;
    IF OLD.purchase_line_id IS NOT NULL AND NOT (NEW.purchase_line_id <=> OLD.purchase_line_id
        AND NEW.club_id <=> OLD.club_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Registered purchase provenance cannot be changed.';
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_inventory_units_au AFTER UPDATE ON club_inventory_units FOR EACH ROW
BEGIN
    IF OLD.purchase_line_id IS NULL AND NEW.purchase_line_id IS NOT NULL THEN
        CALL club_receive_one(NEW.purchase_line_id, NEW.club_id);
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_inventory_units_ad AFTER DELETE ON club_inventory_units FOR EACH ROW
BEGIN
    IF OLD.purchase_line_id IS NOT NULL THEN
        UPDATE purchase_order_items SET received_quantity = received_quantity - 1 WHERE purchase_line_id = OLD.purchase_line_id;
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_purchase_requests_bi BEFORE INSERT ON club_purchase_requests FOR EACH ROW
BEGIN
    DECLARE action_role VARCHAR(20);
    CALL club_check_purchase_approval(NEW.requester_member_id, NEW.approver_member_id,
        NEW.approval_status, NEW.requested_at, NEW.decided_at, NEW.approval_notes, action_role);
    SET NEW.approval_role_at_action = action_role;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_purchase_requests_bu BEFORE UPDATE ON club_purchase_requests FOR EACH ROW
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
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_loan_items_bi BEFORE INSERT ON inventory_borrowing_and_issuance_request_items FOR EACH ROW
BEGIN
    IF NEW.returned_at IS NOT NULL OR NEW.return_inspection_status IS NOT NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Record any return after registering the loan handover.';
    END IF;
    IF NEW.issued_at IS NOT NULL THEN
        CALL club_check_handover(NEW.loan_request_id, NEW.asset_id);
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_loan_items_bu BEFORE UPDATE ON inventory_borrowing_and_issuance_request_items FOR EACH ROW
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
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_loan_items_bd BEFORE DELETE ON inventory_borrowing_and_issuance_request_items FOR EACH ROW
BEGIN
    IF OLD.issued_at IS NOT NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A recorded handover must be retained.';
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_purchase_lines_bi BEFORE INSERT ON purchase_order_items FOR EACH ROW
BEGIN
    IF COALESCE(NEW.quantity, 0) <= 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Purchase quantity must be greater than zero.';
    END IF;
    SET NEW.received_quantity = 0;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_purchase_lines_bu BEFORE UPDATE ON purchase_order_items FOR EACH ROW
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
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_purchase_lines_bd BEFORE DELETE ON purchase_order_items FOR EACH ROW
BEGIN
    IF OLD.is_initial_line = 1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The initial purchase line must be retained.';
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_purchase_orders_bi BEFORE INSERT ON purchase_orders FOR EACH ROW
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
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_purchase_orders_ai AFTER INSERT ON purchase_orders FOR EACH ROW
    INSERT INTO purchase_order_items(purchase_id, item_type_id, quantity, unit_price, is_initial_line)
    VALUES(NEW.purchase_id, NEW.initial_item_type_id, NEW.initial_quantity, NEW.initial_unit_price, 1);;

CREATE DEFINER=CURRENT_USER TRIGGER club_purchase_orders_bu BEFORE UPDATE ON purchase_orders FOR EACH ROW
BEGIN
    IF NOT (NEW.purchase_id <=> OLD.purchase_id AND NEW.buyer_member_id <=> OLD.buyer_member_id
        AND NEW.purchased_on <=> OLD.purchased_on AND NEW.purchase_request_id <=> OLD.purchase_request_id
        AND NEW.initial_item_type_id <=> OLD.initial_item_type_id AND NEW.initial_quantity <=> OLD.initial_quantity
        AND NEW.initial_unit_price <=> OLD.initial_unit_price AND NEW.buyer_role_at_action <=> OLD.buyer_role_at_action) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A registered purchase order header cannot be changed.';
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_reimbursements_bi BEFORE INSERT ON purchase_reimbursement_requests FOR EACH ROW
BEGIN
    IF NEW.status <> 'pending_review' OR NEW.requested_amount <= 0
        OR NEW.reviewer_member_id IS NOT NULL OR NEW.reviewed_at IS NOT NULL OR NEW.review_notes IS NOT NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A new reimbursement must start pending review with a positive amount.';
    END IF;
    SET NEW.invoice_revision = 1, NEW.review_role_at_action = NULL;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_reimbursements_bu BEFORE UPDATE ON purchase_reimbursement_requests FOR EACH ROW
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
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_invoices_bi BEFORE INSERT ON reimbursement_invoices FOR EACH ROW
BEGIN
    DECLARE revision_no INT UNSIGNED;
    CALL club_require_editable_invoices(NEW.reimbursement_id, revision_no);
    SET NEW.invoice_revision = revision_no;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_invoices_bu BEFORE UPDATE ON reimbursement_invoices FOR EACH ROW
BEGIN
    DECLARE revision_no INT UNSIGNED;
    CALL club_require_editable_invoices(OLD.reimbursement_id, revision_no);
    IF NEW.reimbursement_id <> OLD.reimbursement_id OR NEW.invoice_revision <> OLD.invoice_revision
        OR OLD.invoice_revision <> revision_no THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'An invoice cannot be reassigned or changed after resubmission.';
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_invoices_bd BEFORE DELETE ON reimbursement_invoices FOR EACH ROW
BEGIN
    DECLARE revision_no INT UNSIGNED;
    CALL club_require_editable_invoices(OLD.reimbursement_id, revision_no);
    IF OLD.invoice_revision <> revision_no THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invoices from earlier submissions must be retained.';
    END IF;
END;;

CREATE DEFINER=CURRENT_USER TRIGGER club_memberships_bu BEFORE UPDATE ON student_club_memberships FOR EACH ROW
BEGIN
    IF NEW.member_id <> OLD.member_id OR NEW.user_id <> OLD.user_id OR NEW.club_id <> OLD.club_id THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A membership cannot be reassigned to another user or club.';
    END IF;
END;;

DELIMITER ;

SET SESSION sql_mode = @clubasset_previous_sql_mode;

CREATE ALGORITHM=UNDEFINED DEFINER=CURRENT_USER SQL SECURITY DEFINER
VIEW `club_business_integrity_version` AS select 1 AS `revision`;
