<?php
declare(strict_types=1);

/** Old clients can confirm a previous import. New receipts use the purchase workflow. */
function receive_stock(array $input, array $membership): never {
    management_require(($membership['role'] ?? '') === 'inventory');
    $receipt = $input['receipt'] ?? null;
    if (!is_array($receipt)) management_reply(['error'=>'A receipt is required.'], 422);

    $reference = management_text($receipt, 'id');
    $stock = $receipt['stock'] ?? null;
    if (!preg_match('/\AIN-[A-Z0-9-]{1,76}\z/', $reference) || !is_array($stock) || count($stock) < 1 || count($stock) > 1000) {
        management_reply(['error'=>'Invalid receipt reference or stock quantity.'], 422);
    }

    $clubId = $membership['club_id'];
    $source = 'Receipt import '.hash('sha256', $clubId.'|'.$reference).'; ';
    $find = db()->prepare('SELECT t.specification
        FROM club_inventory_units a JOIN inventory_item_types t USING (item_type_id)
        WHERE a.asset_id=? AND a.club_id=?');
    $assetIds = [];
    foreach ($stock as $item) {
        $assetId = is_array($item) ? management_text($item, 'id') : '';
        if (!preg_match('/\A[A-Z]{2}[0-9]{4}[A-Z]{2}[0-9]{4}\z/', $assetId)
            || substr($assetId, 0, 6) !== $clubId || isset($assetIds[$assetId])) {
            management_reply(['error'=>'Invalid or duplicate asset ID.'], 422);
        }
        $find->execute([$assetId, $clubId]);
        if (!str_starts_with((string)$find->fetchColumn(), $source)) {
            management_reply(['error'=>'在「采购与入库」选择对应的采购明细，才能登记新入库。'], 409);
        }
        $assetIds[$assetId] = true;
    }

    management_reply(['ok'=>true, 'inserted'=>0, 'asset_ids'=>array_keys($assetIds)], 200);
}
