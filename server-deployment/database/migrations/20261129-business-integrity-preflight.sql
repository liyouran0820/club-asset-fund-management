-- Read-only. Run in the project database before the business-integrity migration.
-- Every result is a record to reconcile before migration. IDs refer to the named check.
SET NAMES utf8mb4;

WITH payment_invoice_documents AS (
    SELECT r.reimbursement_id,
           (SELECT b.document_id FROM club_business_documents b
            WHERE b.entity_kind = 'purchase_reimbursement_requests' AND b.entity_id = r.reimbursement_id
              AND b.document_type = 'reimburse'
              AND b.document_status = CASE r.status WHEN 'paid' THEN '已付款' ELSE '待付款' END
              AND JSON_TYPE(JSON_EXTRACT(b.payload, '$.invoiceIds')) = 'ARRAY'
            ORDER BY b.updated_at DESC, b.created_at DESC, b.document_id DESC LIMIT 1) AS document_id
    FROM purchase_reimbursement_requests r WHERE r.status IN ('pending_payment', 'paid')
), payment_invoice_totals AS (
    SELECT d.reimbursement_id, COUNT(i.invoice_id) AS invoice_count, COALESCE(SUM(i.amount), 0) AS total,
           COALESCE(SUM(i.amount <= 0 OR OCTET_LENGTH(i.attachment) = 0), 0) AS invalid_count
    FROM payment_invoice_documents d
    LEFT JOIN club_business_documents b ON b.document_id = d.document_id
    LEFT JOIN reimbursement_invoices i ON i.reimbursement_id = d.reimbursement_id
      AND (b.document_id IS NULL OR JSON_CONTAINS(JSON_EXTRACT(b.payload, '$.invoiceIds'), CAST(i.invoice_id AS CHAR)))
    GROUP BY d.reimbursement_id
)
SELECT 'purchase_line_quantity' AS check_name, CAST(i.purchase_line_id AS CHAR) AS record_id
FROM purchase_order_items i WHERE i.quantity <= 0
UNION ALL
SELECT 'purchase_without_lines', CAST(p.purchase_id AS CHAR)
FROM purchase_orders p WHERE NOT EXISTS (SELECT 1 FROM purchase_order_items i WHERE i.purchase_id = p.purchase_id)
UNION ALL
SELECT 'asset_prefix_club', u.asset_id
FROM club_inventory_units u WHERE LEFT(u.asset_id, 6) <> u.club_id
UNION ALL
SELECT 'receipt_purchase_club', u.asset_id
FROM club_inventory_units u JOIN purchase_order_items i USING (purchase_line_id)
JOIN purchase_orders p USING (purchase_id) JOIN student_club_memberships m ON m.member_id = p.buyer_member_id
WHERE u.club_id <> m.club_id
UNION ALL
SELECT 'receipt_quantity_exceeded', CAST(i.purchase_line_id AS CHAR)
FROM purchase_order_items i JOIN club_inventory_units u USING (purchase_line_id)
GROUP BY i.purchase_line_id, i.quantity HAVING COUNT(*) > i.quantity
UNION ALL
SELECT 'multiple_active_handovers', asset_id
FROM inventory_borrowing_and_issuance_request_items
WHERE issued_at IS NOT NULL AND (returned_at IS NULL OR COALESCE(return_inspection_status, 'pending') NOT IN ('intact', 'damaged'))
GROUP BY asset_id HAVING COUNT(*) > 1
UNION ALL
SELECT 'duplicate_reimbursement_payment', CAST(reimbursement_id AS CHAR)
FROM club_fund_transactions WHERE reimbursement_id IS NOT NULL GROUP BY reimbursement_id HAVING COUNT(*) > 1
UNION ALL
SELECT 'invalid_reimbursement_payment', CAST(r.reimbursement_id AS CHAR)
FROM purchase_reimbursement_requests r
LEFT JOIN club_fund_transactions f USING (reimbursement_id)
JOIN purchase_orders p ON p.purchase_id = r.purchase_id
JOIN student_club_memberships m ON m.member_id = p.buyer_member_id
WHERE (r.status = 'paid' AND (f.fund_transaction_id IS NULL OR f.category <> 'purchase_expense'
    OR f.amount <= 0 OR f.amount <> r.requested_amount OR f.club_id <> m.club_id
    OR r.reviewed_at IS NULL OR f.posted_at < r.reviewed_at))
   OR (r.status <> 'paid' AND f.fund_transaction_id IS NOT NULL)
UNION ALL
SELECT 'purchase_expense_without_reimbursement', CAST(fund_transaction_id AS CHAR)
FROM club_fund_transactions WHERE category = 'purchase_expense' AND reimbursement_id IS NULL
UNION ALL
SELECT 'reimbursement_invoices_at_payment', CAST(r.reimbursement_id AS CHAR)
FROM purchase_reimbursement_requests r JOIN payment_invoice_totals i USING (reimbursement_id)
WHERE i.invoice_count = 0 OR i.total <> r.requested_amount OR i.invalid_count > 0
UNION ALL
SELECT 'purchase_approval_club_or_time', CAST(r.purchase_request_id AS CHAR)
FROM club_purchase_requests r JOIN student_club_memberships m ON m.member_id = r.requester_member_id
LEFT JOIN student_club_memberships a ON a.member_id = r.approver_member_id
WHERE r.approval_status <> 'pending'
  AND (a.member_id IS NULL OR a.club_id <> m.club_id OR r.decided_at IS NULL OR r.decided_at < r.requested_at)
ORDER BY check_name, record_id;
