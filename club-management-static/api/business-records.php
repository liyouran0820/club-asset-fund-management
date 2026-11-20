<?php
declare(strict_types=1);

function business_datasets(): array {
    $datasets = [
        'inventory_item_types' => ['inventory_item_types', 'item_type_id', '物品品目'],
        'club_inventory_units' => ['club_inventory_units', 'asset_id', '资产库存'],
        'club_purchase_requests' => ['club_purchase_requests', 'purchase_request_id', '采购申请'],
        'purchase_orders' => ['purchase_orders', 'purchase_id', '采购单'],
        'purchase_order_items' => ['purchase_order_items', 'purchase_line_id', '采购明细'],
        'purchase_reimbursement_requests' => ['purchase_reimbursement_requests', 'reimbursement_id', '报销申请'],
        'reimbursement_invoices' => ['reimbursement_invoices', 'invoice_id', '报销发票'],
        'inventory_borrowing_and_issuance_requests' => ['inventory_borrowing_and_issuance_requests', 'loan_request_id', '借用与领用申请'],
        'inventory_borrowing_and_issuance_request_items' => ['inventory_borrowing_and_issuance_request_items', 'loan_item_id', '借领明细'],
        'inventory_damage_and_loss_reports' => ['inventory_damage_and_loss_reports', 'damage_report_id', '报损与丢失'],
        'inventory_repair_work_orders' => ['inventory_repair_work_orders', 'maintenance_order_id', '维修工单'],
        'inventory_unit_sale_records' => ['inventory_unit_sale_records', 'sale_id', '物品出售'],
        'club_fund_transactions' => ['club_fund_transactions', 'fund_transaction_id', '经费流水'],
    ];
    return array_intersect_key($datasets, database_columns());
}

/**
 * Return the joins and filters used by the workspace. The row alias is r.
 * A system administrator reads all rows from the management screen.
 */
function business_scope(string $dataset, ?array $membership, ?string $clubId, bool $systemAdmin): ?array {
    if ($clubId === null) return $systemAdmin ? ['', '', []] : null;

    $role = $membership['role'] ?? null;
    $memberId = $membership['membership_id'] ?? null;
    $leader = $systemAdmin || $role === 'leader';
    $inventory = $leader || $role === 'inventory';
    $finance = $leader || $role === 'finance';

    $ownRecords = static function (string $column, bool $manage) use ($clubId, $memberId): array {
        return [
            " JOIN student_club_memberships m ON m.member_id={$column}",
            $manage ? 'm.club_id=?' : 'm.club_id=? AND m.member_id=?',
            $manage ? [$clubId] : [$clubId, $memberId],
        ];
    };

    $purchase = $ownRecords('p.buyer_member_id', $finance);
    $loans = $ownRecords('l.requester_member_id', $inventory);
    // Inventory leads and club presidents can also see requests made to their club.
    if ($inventory) {
        $loans[1] = '(m.club_id=? OR l.lending_club_id=?)';
        $loans[2][] = $clubId;
    }
    $assetJoin = ' JOIN club_inventory_units a ON a.asset_id=r.asset_id';
    return match ($dataset) {
        'inventory_item_types' => ['', 'EXISTS (SELECT 1 FROM club_inventory_units a WHERE a.item_type_id=r.item_type_id AND a.club_id=?)', [$clubId]],
        'club_inventory_units' => ['', 'r.club_id=?', [$clubId]],
        'club_purchase_requests' => $ownRecords('r.requester_member_id', $leader),
        'purchase_orders' => $ownRecords('r.buyer_member_id', $finance),
        'purchase_order_items' => [' JOIN purchase_orders p ON p.purchase_id=r.purchase_id'.$purchase[0], $purchase[1], $purchase[2]],
        'purchase_reimbursement_requests' => [' JOIN purchase_orders p ON p.purchase_id=r.purchase_id'.$purchase[0], $purchase[1], $purchase[2]],
        'reimbursement_invoices' => [' JOIN purchase_reimbursement_requests b ON b.reimbursement_id=r.reimbursement_id JOIN purchase_orders p ON p.purchase_id=b.purchase_id'.$purchase[0], $purchase[1], $purchase[2]],
        'inventory_borrowing_and_issuance_requests' => [
            str_replace('l.requester_member_id', 'r.requester_member_id', $loans[0]),
            str_replace('l.lending_club_id', 'r.lending_club_id', $loans[1]),
            $loans[2],
        ],
        'inventory_borrowing_and_issuance_request_items' => [' JOIN inventory_borrowing_and_issuance_requests l ON l.loan_request_id=r.loan_request_id'.$loans[0], $loans[1], $loans[2]],
        'inventory_damage_and_loss_reports' => $inventory ? [$assetJoin, 'a.club_id=?', [$clubId]] : $ownRecords('r.reporter_member_id', false),
        'inventory_repair_work_orders', 'inventory_unit_sale_records' => $inventory ? [$assetJoin, 'a.club_id=?', [$clubId]] : null,
        'club_fund_transactions' => $finance ? ['', 'r.club_id=?', [$clubId]] : null,
        default => null,
    };
}

function available_datasets(?array $membership, ?string $clubId, bool $systemAdmin): array {
    $list = [];
    foreach (business_datasets() as $key => [, , $label]) {
        if (business_scope($key, $membership, $clubId, $systemAdmin) !== null) {
            $list[] = ['key'=>$key, 'label'=>$label];
        }
    }
    return $list;
}

function business_rows(string $dataset, array $scope, int $offset): array {
    [$table, $id] = business_datasets()[$dataset];
    [$joins, $where, $values] = $scope;
    $columns = $dataset === 'reimbursement_invoices'
        ? 'r.invoice_id, r.reimbursement_id, r.invoice_number, r.invoiced_on, r.amount'
        : 'r.*';
    $filter = $where === '' ? '' : ' WHERE '.$where;
    $query = db()->prepare("SELECT {$columns} FROM {$table} r{$joins}{$filter} ORDER BY r.{$id} DESC LIMIT 26 OFFSET {$offset}");
    $query->execute($values);
    $rows = $query->fetchAll();
    return ['rows'=>array_slice($rows, 0, 25), 'more'=>count($rows)>25];
}

function download_invoice(string $invoiceId, array $scope): never {
    [$joins, $where, $values] = $scope;
    $filter = $where === '' ? '' : ' AND ('.$where.')';
    $query = db()->prepare('SELECT r.attachment FROM reimbursement_invoices r'.$joins.' WHERE r.invoice_id=?'.$filter);
    $query->execute([$invoiceId, ...$values]);
    $attachment = $query->fetchColumn();
    if ($attachment === false) management_reply(['error'=>'找不到这张发票。'], 404);
    ob_clean();
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="invoice-'.$invoiceId.'"');
    echo $attachment;
    exit;
}
