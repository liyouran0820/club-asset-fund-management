-- Run in the project database after the business integrity migration.
-- Errors are actionable anomalies. needs_verification means the historical role was not captured.

WITH receipt_totals AS (
    SELECT purchase_line_id, COUNT(*) AS received
    FROM club_inventory_units WHERE purchase_line_id IS NOT NULL GROUP BY purchase_line_id
), purchase_totals AS (
    SELECT purchase_id, SUM(quantity * unit_price) AS total FROM purchase_order_items GROUP BY purchase_id
), current_invoice_totals AS (
    SELECT r.reimbursement_id, COUNT(i.invoice_id) AS invoice_count, COALESCE(SUM(i.amount), 0) AS total,
           COALESCE(SUM(i.amount <= 0 OR OCTET_LENGTH(i.attachment) = 0), 0) AS invalid_count
    FROM purchase_reimbursement_requests r LEFT JOIN reimbursement_invoices i
    ON i.reimbursement_id = r.reimbursement_id AND i.invoice_revision = r.invoice_revision
    GROUP BY r.reimbursement_id
), payment_totals AS (
    SELECT reimbursement_id, COUNT(*) AS payments
    FROM club_fund_transactions WHERE reimbursement_id IS NOT NULL GROUP BY reimbursement_id
)
SELECT 'error' AS severity, 'purchase_line_quantity' AS check_name, CAST(i.purchase_line_id AS CHAR) AS record_id
FROM purchase_order_items i WHERE i.quantity <= 0
UNION ALL
SELECT 'error', 'purchase_without_initial_line', CAST(p.purchase_id AS CHAR)
FROM purchase_orders p WHERE NOT EXISTS (
    SELECT 1 FROM purchase_order_items i WHERE i.purchase_id = p.purchase_id AND i.is_initial_line = 1
)
UNION ALL
SELECT 'error', 'receipt_quantity_or_counter', CAST(i.purchase_line_id AS CHAR)
FROM purchase_order_items i LEFT JOIN receipt_totals u USING (purchase_line_id)
WHERE COALESCE(u.received, 0) > i.quantity OR i.received_quantity <> COALESCE(u.received, 0)
UNION ALL
SELECT 'error', 'asset_prefix_club', asset_id
FROM club_inventory_units WHERE LEFT(asset_id, 6) <> club_id
UNION ALL
SELECT 'error', 'receipt_purchase_club', u.asset_id
FROM club_inventory_units u JOIN purchase_order_items i USING (purchase_line_id)
JOIN purchase_orders p USING (purchase_id) JOIN student_club_memberships m ON m.member_id = p.buyer_member_id
WHERE u.club_id <> m.club_id
UNION ALL
SELECT 'error', 'multiple_active_handovers', asset_id
FROM inventory_borrowing_and_issuance_request_items
WHERE issued_at IS NOT NULL AND (returned_at IS NULL OR COALESCE(return_inspection_status, 'pending') NOT IN ('intact', 'damaged'))
GROUP BY asset_id HAVING COUNT(*) > 1
UNION ALL
SELECT 'error', 'handover_request_club_or_type', CAST(i.loan_item_id AS CHAR)
FROM inventory_borrowing_and_issuance_request_items i
JOIN inventory_borrowing_and_issuance_requests r USING (loan_request_id)
JOIN club_inventory_units u USING (asset_id)
JOIN inventory_item_types t USING (item_type_id)
WHERE i.issued_at IS NOT NULL AND (r.approval_status <> 'approved' OR r.lending_club_id <> u.club_id
    OR (r.request_type = 'loan' AND t.consumption_type <> 'non_consumable')
    OR (r.request_type = 'issue' AND t.consumption_type <> 'consumable'))
UNION ALL
SELECT 'error', 'purchase_approval_club_role_or_time', CAST(r.purchase_request_id AS CHAR)
FROM club_purchase_requests r JOIN student_club_memberships m ON m.member_id = r.requester_member_id
LEFT JOIN student_club_memberships a ON a.member_id = r.approver_member_id
WHERE (r.approval_status <> 'pending' AND (a.member_id IS NULL OR a.club_id <> m.club_id
       OR r.decided_at IS NULL OR r.decided_at < r.requested_at
       OR (r.approval_role_at_action <> 'president' AND NOT (
           r.approval_status = 'rejected' AND r.approver_member_id = r.requester_member_id
           AND COALESCE(r.approval_notes, '') = 'Withdrawn by requester'))))
   OR (r.approval_status = 'pending' AND (r.approver_member_id IS NOT NULL OR r.decided_at IS NOT NULL))
UNION ALL
SELECT 'error', 'purchase_buyer_or_date', CAST(p.purchase_id AS CHAR)
FROM purchase_orders p LEFT JOIN club_purchase_requests r USING (purchase_request_id)
WHERE (p.purchase_request_id IS NULL AND p.buyer_role_at_action <> 'president')
   OR (p.purchase_request_id IS NOT NULL AND (r.approval_status <> 'approved'
       OR r.requester_member_id <> p.buyer_member_id OR r.decided_at IS NULL OR p.purchased_on < DATE(r.decided_at)))
UNION ALL
SELECT 'error', 'reimbursement_current_invoices', CAST(r.reimbursement_id AS CHAR)
FROM purchase_reimbursement_requests r JOIN current_invoice_totals i USING (reimbursement_id)
LEFT JOIN purchase_totals p USING (purchase_id)
WHERE r.status IN ('pending_review', 'pending_payment', 'paid')
  AND (i.invoice_count = 0 OR i.total <> r.requested_amount OR i.invalid_count > 0 OR r.requested_amount > COALESCE(p.total, 0))
UNION ALL
SELECT 'error', 'reimbursement_review_club_role_or_time', CAST(r.reimbursement_id AS CHAR)
FROM purchase_reimbursement_requests r
JOIN purchase_orders p USING (purchase_id) JOIN student_club_memberships b ON b.member_id = p.buyer_member_id
LEFT JOIN student_club_memberships m ON m.member_id = r.reviewer_member_id
WHERE (r.status <> 'pending_review' AND (m.member_id IS NULL OR m.club_id <> b.club_id
       OR r.reviewed_at IS NULL OR r.reviewed_at < r.submitted_at
       OR (r.review_role_at_action <> 'finance_officer' AND NOT (
           r.status = 'returned_for_revision' AND r.reviewer_member_id = p.buyer_member_id
           AND COALESCE(r.review_notes, '') = 'Withdrawn by requester'))))
   OR (r.status = 'pending_review' AND (r.reviewer_member_id IS NOT NULL OR r.reviewed_at IS NOT NULL))
UNION ALL
SELECT 'error', 'reimbursement_payment_count', CAST(r.reimbursement_id AS CHAR)
FROM purchase_reimbursement_requests r LEFT JOIN payment_totals f USING (reimbursement_id)
WHERE COALESCE(f.payments, 0) <> CASE WHEN r.status = 'paid' THEN 1 ELSE 0 END
UNION ALL
SELECT 'error', 'reimbursement_payment_link_amount_or_role', CAST(f.fund_transaction_id AS CHAR)
FROM club_fund_transactions f LEFT JOIN purchase_reimbursement_requests r USING (reimbursement_id)
LEFT JOIN purchase_orders p ON p.purchase_id = r.purchase_id
LEFT JOIN student_club_memberships m ON m.member_id = p.buyer_member_id
WHERE (f.category = 'purchase_expense' AND (r.reimbursement_id IS NULL OR r.status <> 'paid'
       OR f.amount <= 0 OR f.amount <> r.requested_amount OR f.club_id <> m.club_id
       OR r.reviewed_at IS NULL OR f.posted_at < r.reviewed_at OR f.recorder_role_at_action <> 'finance_officer'))
   OR (f.category <> 'purchase_expense' AND f.reimbursement_id IS NOT NULL)
UNION ALL
SELECT 'needs_verification', 'historical_purchase_approval_role', CAST(purchase_request_id AS CHAR)
FROM club_purchase_requests WHERE approval_status <> 'pending' AND approval_role_at_action IS NULL
  AND NOT (approval_status = 'rejected' AND approver_member_id = requester_member_id
      AND COALESCE(approval_notes, '') = 'Withdrawn by requester')
UNION ALL
SELECT 'needs_verification', 'historical_direct_purchase_role', CAST(purchase_id AS CHAR)
FROM purchase_orders WHERE purchase_request_id IS NULL AND buyer_role_at_action IS NULL
UNION ALL
SELECT 'needs_verification', 'historical_reimbursement_reviewer_role', CAST(reimbursement_id AS CHAR)
FROM purchase_reimbursement_requests WHERE status <> 'pending_review' AND review_role_at_action IS NULL
  AND COALESCE(review_notes, '') <> 'Withdrawn by requester'
UNION ALL
SELECT 'needs_verification', 'historical_fund_recorder_role', CAST(fund_transaction_id AS CHAR)
FROM club_fund_transactions WHERE recorder_role_at_action IS NULL
ORDER BY severity, check_name, record_id;
