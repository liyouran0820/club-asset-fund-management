-- Fixture import checks only. For the live database run business-integrity-checks.sql.
-- Run immediately after import, before editing fixtures through the website.
-- Every failures value must be 0. Checks deliberately include rules absent from DDL.
-- All queries also run in the offline SQLite verifier against an adapted schema.
SELECT 'fixture_table_row_counts' AS check_name,
 ABS((SELECT COUNT(*) FROM student_user_accounts WHERE user_id BETWEEN 910002 AND 910009)-8)
 + ABS((SELECT COUNT(*) FROM student_clubs WHERE club_id IN ('AB0012','AB0013','AB0014'))-3)
 + ABS((SELECT COUNT(*) FROM club_system_administrators a JOIN student_user_accounts u ON u.user_id=a.user_id WHERE u.email='admin@email.com')-1)
 + ABS((SELECT COUNT(*) FROM student_club_memberships WHERE member_id BETWEEN 920001 AND 920012)-12)
 + ABS((SELECT COUNT(*) FROM inventory_item_types WHERE item_type_id BETWEEN 930001 AND 930010)-10)
 + ABS((SELECT COUNT(*) FROM club_purchase_requests WHERE purchase_request_id BETWEEN 940001 AND 940013)-13)
 + ABS((SELECT COUNT(*) FROM purchase_orders WHERE purchase_id BETWEEN 950001 AND 950010)-10)
 + ABS((SELECT COUNT(*) FROM purchase_order_items WHERE purchase_line_id BETWEEN 955001 AND 955013)-13)
 + ABS((SELECT COUNT(*) FROM club_inventory_units WHERE club_id IN ('AB0012','AB0013'))-60)
 + ABS((SELECT COUNT(*) FROM purchase_reimbursement_requests WHERE reimbursement_id BETWEEN 960001 AND 960006)-6)
 + ABS((SELECT COUNT(*) FROM reimbursement_invoices WHERE invoice_id BETWEEN 965001 AND 965007)-7)
 + ABS((SELECT COUNT(*) FROM inventory_borrowing_and_issuance_requests WHERE loan_request_id BETWEEN 970001 AND 970024)-24)
 + ABS((SELECT COUNT(*) FROM inventory_borrowing_and_issuance_request_items WHERE loan_item_id BETWEEN 975001 AND 975030)-30)
 + ABS((SELECT COUNT(*) FROM inventory_damage_and_loss_reports WHERE damage_report_id BETWEEN 980001 AND 980009)-9)
 + ABS((SELECT COUNT(*) FROM inventory_repair_work_orders WHERE maintenance_order_id BETWEEN 990001 AND 990008)-8)
 + ABS((SELECT COUNT(*) FROM inventory_unit_sale_records WHERE sale_id BETWEEN 995001 AND 995003)-3)
 + ABS((SELECT COUNT(*) FROM club_fund_transactions WHERE fund_transaction_id BETWEEN 999001 AND 999013)-13) AS failures
UNION ALL
SELECT 'purchase_line_positive_quantity', COUNT(*)
FROM purchase_order_items WHERE purchase_line_id BETWEEN 955001 AND 955013 AND (quantity <= 0 OR unit_price < 0)
UNION ALL
SELECT 'purchase_has_lines', COUNT(*) FROM purchase_orders p
WHERE p.purchase_id BETWEEN 950001 AND 950010 AND NOT EXISTS
(SELECT 1 FROM purchase_order_items i WHERE i.purchase_id=p.purchase_id)
UNION ALL
SELECT 'purchase_approved_or_president_direct', COUNT(*) FROM purchase_orders p
JOIN student_club_memberships m ON m.member_id=p.buyer_member_id
LEFT JOIN club_purchase_requests r ON r.purchase_request_id=p.purchase_request_id
LEFT JOIN student_club_memberships a ON a.member_id=r.requester_member_id
WHERE p.purchase_id BETWEEN 950001 AND 950010 AND
((p.purchase_request_id IS NULL AND m.member_role <> 'president') OR
 (p.purchase_request_id IS NOT NULL AND (r.approval_status <> 'approved' OR m.member_id <> a.member_id OR m.club_id <> a.club_id OR p.purchased_on < DATE(r.decided_at))))
UNION ALL
SELECT 'purchase_approval_role_and_timing', COUNT(*) FROM club_purchase_requests r
JOIN student_club_memberships m ON m.member_id=r.requester_member_id
LEFT JOIN student_club_memberships a ON a.member_id=r.approver_member_id
WHERE r.purchase_request_id BETWEEN 940001 AND 940013 AND
((r.approval_status='pending' AND (r.approver_member_id IS NOT NULL OR r.decided_at IS NOT NULL OR r.approval_notes IS NOT NULL)) OR
 (r.approval_status<>'pending' AND (a.member_id IS NULL OR a.club_id<>m.club_id OR a.member_role<>'president' OR r.decided_at IS NULL OR r.decided_at<r.requested_at)) OR
 (r.approval_status='rejected' AND COALESCE(r.approval_notes,'')=''))
UNION ALL
SELECT 'asset_code_and_consumption_status', COUNT(*) FROM club_inventory_units u
JOIN inventory_item_types t ON t.item_type_id=u.item_type_id
WHERE u.club_id IN ('AB0012','AB0013') AND
(u.asset_id NOT REGEXP '^[A-Z]{2}[0-9]{4}[A-Z]{2}[0-9]{4}$' OR SUBSTR(u.asset_id,1,6)<>u.club_id OR
 (t.consumption_type='consumable' AND u.status NOT IN ('available_for_issue','issued','written_off','sold')) OR
 (t.consumption_type='non_consumable' AND u.status IN ('available_for_issue','issued')))
UNION ALL
SELECT 'receipt_matches_purchase_type_club_and_date', COUNT(*) FROM club_inventory_units u
JOIN purchase_order_items i ON i.purchase_line_id=u.purchase_line_id
JOIN purchase_orders p ON p.purchase_id=i.purchase_id
JOIN student_club_memberships m ON m.member_id=p.buyer_member_id
WHERE u.club_id IN ('AB0012','AB0013') AND
(u.item_type_id<>i.item_type_id OR u.club_id<>m.club_id OR u.acquired_or_registered_on<p.purchased_on)
UNION ALL
SELECT 'receipt_never_exceeds_quantity', COUNT(*) FROM
(SELECT i.purchase_line_id FROM purchase_order_items i LEFT JOIN club_inventory_units u ON u.purchase_line_id=i.purchase_line_id
 WHERE i.purchase_line_id BETWEEN 955001 AND 955013 GROUP BY i.purchase_line_id, i.quantity HAVING COUNT(u.asset_id)>i.quantity) excess
UNION ALL
SELECT 'reimbursement_amount_and_invoices', COUNT(*) FROM purchase_reimbursement_requests r
WHERE r.reimbursement_id BETWEEN 960001 AND 960006 AND
(r.requested_amount<>(SELECT SUM(i.quantity*i.unit_price) FROM purchase_order_items i WHERE i.purchase_id=r.purchase_id) OR
 NOT EXISTS (SELECT 1 FROM reimbursement_invoices f WHERE f.reimbursement_id=r.reimbursement_id) OR
 r.requested_amount<>(SELECT SUM(f.amount) FROM reimbursement_invoices f WHERE f.reimbursement_id=r.reimbursement_id))
UNION ALL
SELECT 'invoice_attachment_and_date', COUNT(*) FROM reimbursement_invoices f
JOIN purchase_reimbursement_requests r ON r.reimbursement_id=f.reimbursement_id
JOIN purchase_orders p ON p.purchase_id=r.purchase_id
WHERE f.invoice_id BETWEEN 965001 AND 965007 AND
(LENGTH(f.attachment)=0 OR f.amount<=0 OR f.invoiced_on<p.purchased_on OR f.invoiced_on>DATE(r.submitted_at))
UNION ALL
SELECT 'reimbursement_review_role_and_time', COUNT(*) FROM purchase_reimbursement_requests r
JOIN purchase_orders p ON p.purchase_id=r.purchase_id
JOIN student_club_memberships b ON b.member_id=p.buyer_member_id
LEFT JOIN student_club_memberships m ON m.member_id=r.reviewer_member_id
WHERE r.reimbursement_id BETWEEN 960001 AND 960006 AND
(r.submitted_at<p.purchased_on OR
 (r.status='pending_review' AND (r.reviewer_member_id IS NOT NULL OR r.reviewed_at IS NOT NULL OR r.review_notes IS NOT NULL)) OR
 (r.status<>'pending_review' AND (m.member_id IS NULL OR m.member_role<>'finance_officer' OR m.club_id<>b.club_id OR r.reviewed_at IS NULL OR r.reviewed_at<r.submitted_at)) OR
 (r.status='returned_for_revision' AND COALESCE(r.review_notes,'')=''))
UNION ALL
SELECT 'loan_approval_role_and_timing', COUNT(*) FROM inventory_borrowing_and_issuance_requests r
LEFT JOIN student_club_memberships a ON a.member_id=r.approver_member_id
WHERE r.loan_request_id BETWEEN 970001 AND 970024 AND
((r.approval_status='pending' AND (r.approver_member_id IS NOT NULL OR r.decided_at IS NOT NULL OR r.approval_notes IS NOT NULL)) OR
 (r.approval_status<>'pending' AND (a.member_id IS NULL OR a.club_id<>r.lending_club_id OR a.member_role<>'president' OR r.decided_at IS NULL OR r.decided_at<r.requested_at)) OR
 (r.approval_status='rejected' AND COALESCE(r.approval_notes,'')='') OR
 (r.request_type='issue' AND r.planned_return_at IS NOT NULL) OR
 (r.request_type='loan' AND (r.planned_return_at IS NULL OR r.planned_return_at<=r.requested_at)))
UNION ALL
SELECT 'loan_items_match_lender_and_type', COUNT(*) FROM inventory_borrowing_and_issuance_request_items i
JOIN inventory_borrowing_and_issuance_requests r ON r.loan_request_id=i.loan_request_id
JOIN club_inventory_units u ON u.asset_id=i.asset_id
JOIN inventory_item_types t ON t.item_type_id=u.item_type_id
WHERE i.loan_item_id BETWEEN 975001 AND 975030 AND
(u.club_id<>r.lending_club_id OR
 (r.request_type='loan' AND t.consumption_type<>'non_consumable') OR
 (r.request_type='issue' AND t.consumption_type<>'consumable'))
UNION ALL
SELECT 'handover_and_inspection_role_and_time', COUNT(*) FROM inventory_borrowing_and_issuance_request_items i
JOIN inventory_borrowing_and_issuance_requests r ON r.loan_request_id=i.loan_request_id
LEFT JOIN student_club_memberships s ON s.member_id=i.issuer_member_id
LEFT JOIN student_club_memberships v ON v.member_id=i.inspector_member_id
WHERE i.loan_item_id BETWEEN 975001 AND 975030 AND
((i.issued_at IS NULL AND (i.issuer_member_id IS NOT NULL OR i.condition_at_issue IS NOT NULL OR i.returned_at IS NOT NULL OR i.return_inspection_status IS NOT NULL OR i.inspector_member_id IS NOT NULL)) OR
 (i.issued_at IS NOT NULL AND (r.approval_status<>'approved' OR s.member_id IS NULL OR s.club_id<>r.lending_club_id OR s.member_role<>'asset_manager' OR i.issued_at<r.decided_at)) OR
 (i.issued_at IS NOT NULL AND r.request_type='loan' AND COALESCE(i.condition_at_issue,'')='') OR
 (i.returned_at IS NOT NULL AND i.returned_at<i.issued_at) OR
 (i.return_inspection_status IN ('intact','damaged','lost') AND (v.member_id IS NULL OR v.club_id<>r.lending_club_id OR v.member_role<>'asset_manager')) OR
 (i.return_inspection_status IN ('intact','damaged') AND i.returned_at IS NULL) OR
 (i.return_inspection_status='lost' AND i.returned_at IS NOT NULL) OR
 ((i.return_inspection_status IS NULL OR i.return_inspection_status='pending') AND i.inspector_member_id IS NOT NULL) OR
 (i.return_inspection_status='pending' AND i.returned_at IS NULL) OR
 (r.request_type='issue' AND (i.condition_at_issue IS NOT NULL OR i.returned_at IS NOT NULL OR i.inspector_member_id IS NOT NULL OR i.return_inspection_status IS NOT NULL)))
UNION ALL
SELECT 'no_overlapping_actual_loans_or_repeated_consumption', COUNT(*) FROM inventory_borrowing_and_issuance_request_items a
JOIN inventory_borrowing_and_issuance_request_items b ON a.asset_id=b.asset_id AND a.loan_item_id<b.loan_item_id
JOIN inventory_borrowing_and_issuance_requests r ON r.loan_request_id=a.loan_request_id
WHERE a.loan_item_id BETWEEN 975001 AND 975030 AND a.issued_at IS NOT NULL AND b.issued_at IS NOT NULL AND
(r.request_type='issue' OR (a.issued_at<COALESCE(b.returned_at,'9999-12-31') AND b.issued_at<COALESCE(a.returned_at,'9999-12-31')))
UNION ALL
SELECT 'damage_and_loss_has_matching_report', COUNT(*) FROM inventory_borrowing_and_issuance_request_items i
WHERE i.loan_item_id BETWEEN 975001 AND 975030 AND i.return_inspection_status IN ('damaged','lost') AND NOT EXISTS
(SELECT 1 FROM inventory_damage_and_loss_reports d WHERE d.loan_item_id=i.loan_item_id AND d.asset_id=i.asset_id AND
 ((i.return_inspection_status='damaged' AND d.reason_category='damage') OR (i.return_inspection_status='lost' AND d.reason_category='loss')))
UNION ALL
SELECT 'report_state_and_confirming_role', COUNT(*) FROM inventory_damage_and_loss_reports d
JOIN club_inventory_units u ON u.asset_id=d.asset_id
LEFT JOIN inventory_borrowing_and_issuance_request_items i ON i.loan_item_id=d.loan_item_id
LEFT JOIN student_club_memberships m ON m.member_id=d.confirmer_member_id
WHERE d.damage_report_id BETWEEN 980001 AND 980009 AND
((d.loan_item_id IS NOT NULL AND (d.asset_id<>i.asset_id OR d.reported_at<i.issued_at OR (i.returned_at IS NOT NULL AND d.reported_at<i.returned_at))) OR
 (d.reason_category='loss' AND d.status IN ('under_repair','repaired')) OR
 (d.status='written_off' AND (u.status<>'written_off' OR m.member_id IS NULL OR m.club_id<>u.club_id OR m.member_role<>'asset_manager' OR d.confirmed_at IS NULL OR d.confirmed_at<d.reported_at)) OR
 (d.status<>'written_off' AND (d.confirmer_member_id IS NOT NULL OR d.confirmed_at IS NOT NULL)) OR
 (d.status='repaired' AND u.status<>'available') OR
 (d.status='under_repair' AND u.status<>'under_repair'))
UNION ALL
SELECT 'repair_state_and_same_asset', COUNT(*) FROM inventory_repair_work_orders r
JOIN club_inventory_units u ON u.asset_id=r.asset_id
LEFT JOIN inventory_damage_and_loss_reports d ON d.damage_report_id=r.damage_report_id
WHERE r.maintenance_order_id BETWEEN 990001 AND 990008 AND
((r.damage_report_id IS NOT NULL AND (r.asset_id<>d.asset_id OR r.reported_at<d.reported_at)) OR
 (r.status IN ('pending','in_progress') AND (u.status<>'under_repair' OR r.completed_at IS NOT NULL OR r.repair_result IS NOT NULL)) OR
 (r.status IN ('repaired','unrepairable') AND (r.completed_at IS NULL OR r.completed_at<r.reported_at OR COALESCE(r.repair_result,'')='')) OR
 (r.status='repaired' AND (u.status<>'available' OR (d.damage_report_id IS NOT NULL AND d.status<>'repaired'))) OR
 (r.status='unrepairable' AND (u.status<>'written_off' OR d.status<>'written_off')))
UNION ALL
SELECT 'sale_state_and_date', COUNT(*) FROM inventory_unit_sale_records s
JOIN club_inventory_units u ON u.asset_id=s.asset_id
WHERE s.sale_id BETWEEN 995001 AND 995003 AND (u.status<>'sold' OR s.sold_at<u.acquired_or_registered_on)
UNION ALL
SELECT 'fund_positive_amount_and_recorder_club', COUNT(*) FROM club_fund_transactions f
WHERE f.fund_transaction_id BETWEEN 999001 AND 999013 AND
(f.amount<=0 OR NOT EXISTS (SELECT 1 FROM student_club_memberships m WHERE m.user_id=f.recorded_by_user_id AND m.club_id=f.club_id AND m.member_role='finance_officer'))
UNION ALL
SELECT 'fund_link_category_club_and_time', COUNT(*) FROM club_fund_transactions f
LEFT JOIN purchase_reimbursement_requests r ON r.reimbursement_id=f.reimbursement_id
LEFT JOIN purchase_orders p ON p.purchase_id=r.purchase_id
LEFT JOIN student_club_memberships m ON m.member_id=p.buyer_member_id
LEFT JOIN inventory_repair_work_orders w ON w.maintenance_order_id=f.maintenance_order_id
LEFT JOIN club_inventory_units a ON a.asset_id=w.asset_id
LEFT JOIN inventory_unit_sale_records s ON s.sale_id=f.sale_id
LEFT JOIN club_inventory_units b ON b.asset_id=s.asset_id
WHERE f.fund_transaction_id BETWEEN 999001 AND 999013 AND
((f.category='purchase_expense' AND (r.reimbursement_id IS NULL OR r.status<>'paid' OR m.club_id<>f.club_id OR f.amount<>r.requested_amount OR f.posted_at<r.reviewed_at)) OR
 (f.category<>'purchase_expense' AND f.reimbursement_id IS NOT NULL) OR
 (f.category='repair_expense' AND (w.maintenance_order_id IS NULL OR a.club_id<>f.club_id OR w.completed_at IS NULL OR f.posted_at<w.completed_at)) OR
 (f.category<>'repair_expense' AND f.maintenance_order_id IS NOT NULL) OR
 (f.category='sale_income' AND (s.sale_id IS NULL OR b.club_id<>f.club_id OR f.posted_at<s.sold_at)) OR
 (f.category<>'sale_income' AND f.sale_id IS NOT NULL))
UNION ALL
SELECT 'paid_reimbursement_exactly_one_payment', COUNT(*) FROM purchase_reimbursement_requests r
WHERE r.reimbursement_id BETWEEN 960001 AND 960006 AND
((r.status='paid' AND (SELECT COUNT(*) FROM club_fund_transactions f WHERE f.reimbursement_id=r.reimbursement_id)<>1) OR
 (r.status<>'paid' AND EXISTS (SELECT 1 FROM club_fund_transactions f WHERE f.reimbursement_id=r.reimbursement_id)))
UNION ALL
SELECT 'issued_consumables_match_inventory', COUNT(*) FROM inventory_borrowing_and_issuance_request_items i
JOIN inventory_borrowing_and_issuance_requests r ON r.loan_request_id=i.loan_request_id
JOIN club_inventory_units u ON u.asset_id=i.asset_id
WHERE i.loan_item_id BETWEEN 975001 AND 975030 AND r.request_type='issue' AND i.issued_at IS NOT NULL AND u.status<>'issued';

-- Expected balances: AB0012 = 15010.00, AB0013 = 7610.00, AB0014 = 0.00.
SELECT c.club_id, c.club_name,
       COALESCE(SUM(CASE WHEN f.category IN ('school_funding','activity_income','sale_income') THEN f.amount ELSE -f.amount END),0) AS balance
FROM student_clubs c LEFT JOIN club_fund_transactions f ON f.club_id=c.club_id
WHERE c.club_id IN ('AB0012','AB0013','AB0014') GROUP BY c.club_id, c.club_name ORDER BY c.club_id;

-- Expected: photography paper 7, batteries 5; board-game paper 3, tape 3.
SELECT u.club_id, t.item_name, COUNT(*) AS available_quantity
FROM club_inventory_units u JOIN inventory_item_types t ON t.item_type_id=u.item_type_id
WHERE u.club_id IN ('AB0012','AB0013') AND u.status='available_for_issue'
GROUP BY u.club_id, t.item_name ORDER BY u.club_id, t.item_name;

-- Expected: purchase lines 955012 = 1/2 received, 955013 = 0/3 received.
SELECT i.purchase_line_id, i.quantity AS ordered_quantity, COUNT(u.asset_id) AS received_quantity
FROM purchase_order_items i LEFT JOIN club_inventory_units u ON u.purchase_line_id=i.purchase_line_id
WHERE i.purchase_line_id BETWEEN 955001 AND 955013
GROUP BY i.purchase_line_id, i.quantity HAVING COUNT(u.asset_id)<i.quantity;
