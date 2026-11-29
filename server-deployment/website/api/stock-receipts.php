<?php
declare(strict_types=1);

/** Register a physical receipt in the existing inventory tables, without changing the schema.
 * Legacy purchase/receipt documents have browser reference numbers, not database purchase-line IDs.
 * Preserve that provenance in the free-text specification; purchase_line_id remains NULL instead
 * of fabricating an unrelated purchase line. The source marker also makes retries idempotent.
 */
function receive_stock(array $input, array $membership): never {
    management_require(($membership['role'] ?? '') === 'inventory');
    $receipt=$input['receipt'] ?? null;
    if(!is_array($receipt))management_reply(['error'=>'A receipt is required.'],422);
    $ref=management_text($receipt,'id');$purchase=management_text($receipt,'order');
    $date=management_text($receipt,'received_on');$stock=$receipt['stock'] ?? null;
    $parsed=DateTimeImmutable::createFromFormat('!Y-m-d',$date);
    if(!preg_match('/\AIN-[A-Z0-9-]{1,76}\z/',$ref) || !preg_match('/\APO-[A-Z0-9-]{1,76}\z/',$purchase) ||
       !$parsed || $parsed->format('Y-m-d')!==$date || !is_array($stock) || count($stock)<1 || count($stock)>1000) {
        management_reply(['error'=>'Invalid receipt reference, date or stock quantity.'],422);
    }
    $clubId=$membership['club_id'];$items=[];$ids=[];$source='Receipt import '.hash('sha256',$clubId.'|'.$ref).'; ';
    foreach($stock as $item){
        if(!is_array($item))management_reply(['error'=>'Invalid received item.'],422);
        $id=management_text($item,'id');$name=management_text($item,'name');$location=management_text($item,'location');$kind=management_text($item,'kind');
        if(!preg_match('/\A[A-Z]{2}[0-9]{4}[A-Z]{2}[0-9]{4}\z/',$id) || substr($id,0,6)!==$clubId || isset($ids[$id]) ||
           $name==='' || preg_match_all('/./us',$name)>150 || $location==='' || preg_match_all('/./us',$location)>150 ||
           !in_array($kind,['消耗品','非消耗品'],true))management_reply(['error'=>'Invalid item ID, name, storage location or consumption type.'],422);
        $ids[$id]=true;$consumption=$kind==='消耗品'?'consumable':'non_consumable';
        $items[]=['id'=>$id,'name'=>$name,'location'=>$location,'consumption'=>$consumption,
            'specification'=>$source.'Purchase '.$purchase.'; '.substr(hash('sha256',$name.'|'.$consumption),0,24)];
    }
    $pdo=db();$pdo->beginTransaction();$inserted=0;
    try{
        // Serialize receipts for this club, and never overwrite an existing physical unit.
        $lock=$pdo->prepare('SELECT club_id FROM student_clubs WHERE club_id=? FOR UPDATE');$lock->execute([$clubId]);
        $find=$pdo->prepare('SELECT a.club_id,t.item_name,t.consumption_type,t.specification FROM club_inventory_units a JOIN inventory_item_types t ON t.item_type_id=a.item_type_id WHERE a.asset_id=?');
        $findType=$pdo->prepare('SELECT item_type_id FROM inventory_item_types WHERE item_name=? AND consumption_type=? AND specification=? LIMIT 1');
        $newType=$pdo->prepare('INSERT INTO inventory_item_types(item_name,category,consumption_type,unit_of_measure,specification) VALUES(?,?,?,\'piece\',?)');
        $insert=$pdo->prepare('INSERT INTO club_inventory_units(asset_id,club_id,item_type_id,purchase_line_id,acquired_or_registered_on,storage_location,status) VALUES(?,?,?,NULL,?,?,?)');
        $types=[];
        foreach($items as $item){
            $find->execute([$item['id']]);$existing=$find->fetch(PDO::FETCH_ASSOC);
            if($existing){
                if($existing['club_id']!==$clubId || $existing['specification']!==$item['specification'] || $existing['item_name']!==$item['name'] || $existing['consumption_type']!==$item['consumption']){
                    $pdo->rollBack();management_reply(['error'=>'Asset ID '.$item['id'].' already belongs to another receipt. No stock was overwritten.'],409);
                }
                // A retried receipt must not reset an already borrowed, issued or damaged unit.
                continue;
            }
            $key=$item['specification'];
            if(!isset($types[$key])){
                $findType->execute([$item['name'],$item['consumption'],$item['specification']]);$typeId=$findType->fetchColumn();
                if(!$typeId){$newType->execute([$item['name'],'Received stock',$item['consumption'],$item['specification']]);$typeId=$pdo->lastInsertId();}
                $types[$key]=$typeId;
            }
            $insert->execute([$item['id'],$clubId,$types[$key],$date,$item['location'],$item['consumption']==='consumable'?'available_for_issue':'available']);$inserted++;
        }
        $pdo->commit();
    }catch(Throwable $error){if($pdo->inTransaction())$pdo->rollBack();throw $error;}
    management_reply(['ok'=>true,'inserted'=>$inserted,'asset_ids'=>array_column($items,'id')],$inserted?201:200);
}
