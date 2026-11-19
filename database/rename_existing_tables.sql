SET @previous_group_concat_max_len = @@session.group_concat_max_len;
SET SESSION group_concat_max_len = 4096;

SELECT GROUP_CONCAT(
    CONCAT('`', names.old_name, '` TO `', names.new_name, '`')
    ORDER BY names.old_name SEPARATOR ', '
) INTO @table_rename_pairs
FROM (
    SELECT 'users' AS old_name, 'student_user_accounts' AS new_name
    UNION ALL SELECT 'clubs', 'student_clubs'
    UNION ALL SELECT 'club_members', 'student_club_memberships'
    UNION ALL SELECT 'item_types', 'inventory_item_types'
    UNION ALL SELECT 'purchase_requests', 'club_purchase_requests'
    UNION ALL SELECT 'purchases', 'purchase_orders'
    UNION ALL SELECT 'purchase_lines', 'purchase_order_items'
    UNION ALL SELECT 'assets', 'club_inventory_units'
    UNION ALL SELECT 'reimbursements', 'purchase_reimbursement_requests'
    UNION ALL SELECT 'invoices', 'reimbursement_invoices'
    UNION ALL SELECT 'loan_requests', 'inventory_borrowing_and_issuance_requests'
    UNION ALL SELECT 'loan_items', 'inventory_borrowing_and_issuance_request_items'
    UNION ALL SELECT 'damage_reports', 'inventory_damage_and_loss_reports'
    UNION ALL SELECT 'maintenance_orders', 'inventory_repair_work_orders'
    UNION ALL SELECT 'asset_sales', 'inventory_unit_sale_records'
    UNION ALL SELECT 'fund_transactions', 'club_fund_transactions'
) AS names
WHERE EXISTS (
    SELECT 1
    FROM information_schema.tables AS existing
    WHERE BINARY existing.table_schema = BINARY DATABASE()
      AND BINARY existing.table_name = names.old_name
      AND existing.table_type = 'BASE TABLE'
);

SET SESSION group_concat_max_len = @previous_group_concat_max_len;
SET @rename_sql = CASE
    WHEN DATABASE() IS NULL THEN 'SELECT ''Select the project database first.'' AS migration_status'
    WHEN @table_rename_pairs IS NULL THEN 'SELECT ''No previous table names were found.'' AS migration_status'
    ELSE CONCAT('RENAME TABLE ', @table_rename_pairs)
END;

PREPARE rename_project_tables FROM @rename_sql;
EXECUTE rename_project_tables;
DEALLOCATE PREPARE rename_project_tables;
