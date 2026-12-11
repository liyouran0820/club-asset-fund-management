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
        'inventory_repair_work_orders' => ($systemAdmin || $role === 'inventory') ? [$assetJoin, 'a.club_id=?', [$clubId]] : null,
        'inventory_unit_sale_records' => $inventory ? [$assetJoin, 'a.club_id=?', [$clubId]] : null,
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

function business_rows(string $dataset, array $scope, int $offset, bool $canSeeLocations = false): array {
    [$table, $id] = business_datasets()[$dataset];
    [$joins, $where, $values] = $scope;
    $columns = $dataset === 'reimbursement_invoices'
        ? 'r.invoice_id, r.reimbursement_id, r.invoice_number, r.invoiced_on, r.amount'
        : 'r.*';
    if ($dataset === 'club_inventory_units' && !$canSeeLocations) $columns = 'r.asset_id,r.club_id,r.item_type_id,r.purchase_line_id,r.acquired_or_registered_on,NULL AS storage_location,r.status';
    $filter = $where === '' ? '' : ' WHERE '.$where;
    $query = db()->prepare("SELECT {$columns} FROM {$table} r{$joins}{$filter} ORDER BY r.{$id} DESC LIMIT 26 OFFSET {$offset}");
    $query->execute($values);
    $rows = $query->fetchAll();
    return ['rows'=>array_slice($rows, 0, 25), 'more'=>count($rows)>25];
}

/** Pending and approved unissued requests reserve an available physical unit. */
function asset_reservation_sql(string $alias = 'a', string $approval = "'pending','approved'"): string {
    return "EXISTS (SELECT 1 FROM inventory_borrowing_and_issuance_request_items ri
        JOIN inventory_borrowing_and_issuance_requests rq ON rq.loan_request_id=ri.loan_request_id
        WHERE ri.asset_id={$alias}.asset_id AND rq.approval_status IN ({$approval})
          AND ri.issued_at IS NULL AND ri.returned_at IS NULL)";
}

function inventory_availability(string $clubId): array {
    $reserved = asset_reservation_sql();
    $query = db()->prepare("SELECT a.status, COUNT(*) AS total FROM club_inventory_units a
        WHERE a.club_id=? AND a.status IN ('available', 'available_for_issue') AND NOT {$reserved} GROUP BY a.status");
    $query->execute([$clubId]);
    return $query->fetchAll(PDO::FETCH_KEY_PAIR) + ['available'=>0, 'available_for_issue'=>0];
}

function inventory_catalog(array $membership, array $clubIds, array $filters, int $offset): array {
    if (!$clubIds) return ['rows'=>[], 'more'=>false, 'total'=>0];

    $cross = ($filters['catalog'] ?? '') === 'cross';
    $canArchive = in_array($membership['role'], ['leader', 'inventory'], true);
    $archive = $canArchive && ($filters['catalog'] ?? '') === 'archive';
    $sold = ($filters['catalog'] ?? '') === 'sold';
    $state = $sold || $archive ? '' : ($filters['status'] ?? '');
    $pending = asset_reservation_sql('a', "'pending'");
    $approved = asset_reservation_sql('a', "'approved'");
    $effectiveStatus = "CASE WHEN a.status IN ('available','available_for_issue') AND {$approved} THEN 'reserved_approved'
        WHEN a.status IN ('available','available_for_issue') AND {$pending} THEN 'reserved_pending' ELSE a.status END";
    $conditions = ['a.club_id IN ('.implode(',', array_fill(0, count($clubIds), '?')).')'];
    $values = $clubIds;

    if ($sold) {
        $conditions[] = "a.status='sold'";
    } elseif ($archive) {
        $conditions[] = "a.status='written_off'";
    } elseif ($cross || !$canArchive || $state !== 'sold') {
        $conditions[] = "a.status<>'sold'";
    }

    $asset = $filters['asset'] ?? '';
    if ($asset !== '') {
        $conditions[] = 'a.asset_id=?';
        $values[] = $asset;
        $offset = 0;
    } else {
        $search = $filters['q'] ?? '';
        if ($search !== '') {
            $pattern = '%'.strtr($search, ['!'=>'!!', '%'=>'!%', '_'=>'!_']).'%';
            $conditions[] = "(t.item_name LIKE ? ESCAPE '!' OR CONVERT(a.asset_id USING utf8mb4) LIKE ? ESCAPE '!')";
            $values[] = $pattern;
            $values[] = strtoupper($pattern);
        }
        $kind = ['非消耗品'=>'non_consumable', '消耗品'=>'consumable'][$filters['kind'] ?? ''] ?? null;
        if ($kind !== null) {
            $conditions[] = 't.consumption_type=?';
            $values[] = $kind;
        }
        if ($state === 'available' || $state === 'unavailable') {
            $conditions[] = $state === 'available'
                ? "({$effectiveStatus}) IN ('available','available_for_issue')"
                : "({$effectiveStatus}) NOT IN ('available','available_for_issue')";
        } elseif ($canArchive && !$cross && in_array($state, ['available_only','available_for_issue','on_loan','issued','under_repair','written_off','sold','reserved_pending','reserved_approved'], true)) {
            $conditions[] = "({$effectiveStatus})=?";
            $values[] = $state === 'available_only' ? 'available' : $state;
        }
    }

    $location = !$cross && in_array($membership['role'], ['leader','inventory','finance'], true)
        ? 'a.storage_location' : 'NULL';
    $where = implode(' AND ', $conditions);
    $query = db()->prepare("SELECT a.asset_id, c.club_name, t.item_name, t.consumption_type,
        {$location} AS storage_location, {$effectiveStatus} AS status
        FROM club_inventory_units a
        JOIN inventory_item_types t ON t.item_type_id=a.item_type_id
        JOIN student_clubs c ON c.club_id=a.club_id
        WHERE {$where} ORDER BY a.asset_id LIMIT 26 OFFSET {$offset}");
    $query->execute($values);
    $rows = $query->fetchAll();
    $count = db()->prepare("SELECT COUNT(*) FROM club_inventory_units a
        JOIN inventory_item_types t ON t.item_type_id=a.item_type_id
        JOIN student_clubs c ON c.club_id=a.club_id
        WHERE {$where}");
    $count->execute($values);
    return ['rows'=>array_slice($rows, 0, 25), 'more'=>count($rows)>25, 'total'=>(int)$count->fetchColumn()];
}

/**
 * Return a page of available units in the selected scope, optionally filtered by keyword.
 * An exact asset ID can also be used to validate a selection or open it from the catalog.
 */
function inventory_options(string $clubId, string $scope, string $kind, string $search, string $asset, int $limit, int $offset = 0, array $assets = [], string $lender = ''): array {
    $conditions = [];
    $values = [];
    if ($scope === 'cross') {
        $conditions[] = 'a.club_id<>?';
        $values[] = $clubId;
    } elseif ($scope === 'own') {
        $conditions[] = 'a.club_id=?';
        $values[] = $clubId;
    }
    if ($lender !== '') {
        $conditions[] = 'a.club_id=?';
        $values[] = $lender;
    }
    if ($kind === 'issue') {
        $conditions[] = "a.status='available_for_issue'";
        $conditions[] = "t.consumption_type='consumable'";
    } else {
        $conditions[] = "a.status='available'";
        $conditions[] = "t.consumption_type='non_consumable'";
    }
    $conditions[] = 'NOT '.asset_reservation_sql('a');
    if ($assets) {
        $conditions[] = 'a.asset_id IN ('.implode(',',array_fill(0,count($assets),'?')).')';
        array_push($values,...$assets);
    } elseif ($asset !== '') {
        $conditions[] = 'a.asset_id=?';
        $values[] = $asset;
    } elseif ($search !== '') {
        $pattern = '%'.strtr($search, ['!'=>'!!', '%'=>'!%', '_'=>'!_']).'%';
        $conditions[] = "(t.item_name LIKE ? ESCAPE '!' OR CONVERT(a.asset_id USING utf8mb4) LIKE ? ESCAPE '!')";
        $values[] = $pattern;
        $values[] = strtoupper($pattern);
    }
    $query = db()->prepare("SELECT a.asset_id, a.club_id, c.club_name, t.item_name, t.consumption_type
        FROM club_inventory_units a
        JOIN inventory_item_types t ON t.item_type_id=a.item_type_id
        JOIN student_clubs c ON c.club_id=a.club_id
        WHERE ".implode(' AND ', $conditions)."
        ORDER BY a.asset_id LIMIT ".($limit + 1)." OFFSET {$offset}");
    $query->execute($values);
    $rows = $query->fetchAll();
    return ['rows'=>array_slice($rows, 0, $limit), 'more'=>count($rows) > $limit];
}

function invoice_attachment_extension(string $bytes): string {
    if ($bytes === '') return '';
    $mime = (new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
    if ($mime === 'image/png') return '.png';
    if ($mime === 'image/jpeg') return '.jpg';
    if ($mime === 'image/webp') return '.webp';
    $svgMimes = ['image/svg+xml', 'image/svg', 'text/plain', 'text/xml', 'application/xml'];
    if (in_array($mime, $svgMimes, true)
        && preg_match('/\A(?:\xEF\xBB\xBF)?\s*(?:<\?xml[^>]*>\s*)?<svg(?=[\s>])/i', $bytes)
        && stripos($bytes, '</svg>') !== false) {
        return '.svg';
    }
    return '';
}

function download_invoice(string $invoiceId, array $scope): never {
    [$joins, $where, $values] = $scope;
    $filter = $where === '' ? '' : ' AND ('.$where.')';
    $query = db()->prepare('SELECT r.attachment FROM reimbursement_invoices r'.$joins.' WHERE r.invoice_id=?'.$filter);
    $query->execute([$invoiceId, ...$values]);
    $attachment = $query->fetchColumn();
    if ($attachment === false) management_reply(['error'=>'找不到这张发票。'], 404);
    $bytes = (string)$attachment;
    $ext = invoice_attachment_extension($bytes);
    $safeId = preg_replace('/[^A-Za-z0-9_-]/', '', $invoiceId) ?: 'attachment';
    ob_clean();
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="invoice-'.$safeId.$ext.'"');
    echo $bytes;
    exit;
}
