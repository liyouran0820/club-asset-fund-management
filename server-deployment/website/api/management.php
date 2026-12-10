<?php
declare(strict_types=1);

require_once __DIR__.'/http.php';
begin_api_response();

function management_reply(array $data, int $status = 200): never {
    send_api_json($data, $status);
}

function management_text(array $input, string $field): string {
    return is_string($input[$field] ?? null) ? trim($input[$field]) : '';
}

function management_club_id(array $data): string {
    $clubId = strtoupper(management_text($data, 'club'));
    if (!preg_match('/\A[A-Z]{2}[0-9]{4}\z/', $clubId)) {
        management_reply(['error'=>'社团编号应为两个英文字母加四位数字，例如 AB0012。'], 422);
    }
    return $clubId;
}

function management_club(string $clubId): array {
    $query = db()->prepare('SELECT club_id, club_name FROM student_clubs WHERE club_id=?');
    $query->execute([$clubId]);
    $club = $query->fetch();
    if (!$club) management_reply(['error'=>'找不到该社团。'], 404);
    return $club;
}

function management_require(bool $condition): void {
    if (!$condition) management_reply(['error'=>'你没有权限执行这个操作。'], 403);
}

function management_offset(): int {
    return max(0, min(1000000, (int)management_text($_GET, 'offset')));
}

function management_is_duplicate(PDOException $error): bool {
    return (int)($error->errorInfo[1] ?? 0) === 1062;
}

function manage_membership(string $clubId, array $input, bool $systemAdmin): never {
    $email = management_text($input, 'email');
    $role = management_text($input, 'role') ?: 'member';
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email)>254) {
        management_reply(['error'=>'请输入有效的注册邮箱。'], 422);
    }
    if (!in_array($role, ['member','leader','inventory','finance'], true)) {
        management_reply(['error'=>'请选择有效的成员角色。'], 422);
    }
    management_require($systemAdmin || $role === 'member');

    $query = db()->prepare('SELECT user_id FROM student_user_accounts WHERE email=?');
    $query->execute([$email]);
    $userId = $query->fetchColumn();
    if ($userId === false) management_reply(['error'=>'没有找到使用此邮箱注册的用户。'], 404);
    $projectSchema = project_memberships();
    $roleColumn = $projectSchema ? 'member_role' : 'role';
    $dbRole = membership_role_value($role);
    if (!$systemAdmin && club_membership((int)$userId, $clubId)) {
        management_reply(['error'=>'该用户已经是本社团成员。'], 409);
    }

    $columns = $projectSchema ? "user_id, club_id, {$roleColumn}, joined_on" : "user_id, club_id, {$roleColumn}";
    $values = $projectSchema ? '?, ?, ?, ?' : '?, ?, ?';
    $params = [$userId, $clubId, $dbRole];
    if ($projectSchema) $params[] = date('Y-m-d');
    // Only the system administrator can change an existing membership's role.
    $update = $systemAdmin ? " ON DUPLICATE KEY UPDATE {$roleColumn}=VALUES({$roleColumn})" : '';
    try {
        $insert = db()->prepare("INSERT INTO student_club_memberships ({$columns}) VALUES ({$values}){$update}");
        $insert->execute($params);
    } catch (PDOException $error) {
        if (management_is_duplicate($error)) management_reply(['error'=>'该用户已经是本社团成员。'], 409);
        throw $error;
    }
    management_reply(['ok'=>true]);
}

function submit_purchase_request(array $input, array $membership): never {
    $items = management_text($input, 'items');
    $purpose = management_text($input, 'purpose');
    $amount = management_text($input, 'amount');
    if ($items === '' || $purpose === '' || strlen($items)>4000 || strlen($purpose)>4000 ||
        !preg_match('/\A[0-9]{1,10}(?:\.[0-9]{1,2})?\z/', $amount)) {
        management_reply(['error'=>'请填写采购内容、用途和有效金额。'], 422);
    }
    $query = db()->prepare('INSERT INTO club_purchase_requests (requester_member_id, proposed_items, purpose, estimated_amount) VALUES (?,?,?,?)');
    $query->execute([$membership['membership_id'], $items, $purpose, $amount]);
    management_reply(['ok'=>true], 201);
}

function submit_inventory_request(array $input, array $membership): never {
    $assetId = strtoupper(management_text($input, 'asset'));
    $purpose = management_text($input, 'purpose');
    $type = management_text($input, 'request_type');
    $returnAt = management_text($input, 'planned_return');
    if (!preg_match('/\A[A-Z]{2}[0-9]{4}[A-Z]{2}[0-9]{4}\z/', $assetId) || $purpose === '' ||
        strlen($purpose)>4000 || !in_array($type, ['loan','issue'], true)) {
        management_reply(['error'=>'请填写有效的资产编号、申请类型和用途。'], 422);
    }
    $planned = null;
    if ($type === 'loan') {
        $date = DateTimeImmutable::createFromFormat('!Y-m-d\TH:i', $returnAt);
        if (!$date || $date->format('Y-m-d\TH:i') !== $returnAt || $date <= new DateTimeImmutable()) {
            management_reply(['error'=>'请填写晚于当前时间的计划归还时间。'], 422);
        }
        $planned = $date->format('Y-m-d H:i:s');
    }
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $status = $type === 'loan' ? 'available' : 'available_for_issue';
        $asset = $pdo->prepare('SELECT asset_id FROM club_inventory_units WHERE asset_id=? AND club_id=? AND status=? FOR UPDATE');
        $asset->execute([$assetId, $membership['club_id'], $status]);
        if (!$asset->fetchColumn()) {
            $pdo->rollBack();
            management_reply(['error'=>'该社团没有可用于此类申请的这件资产。'], 422);
        }
        // The asset row is locked, serializing competing requests for the same unit.
        $reserved = asset_reservation_sql();
        $check = $pdo->prepare("SELECT a.asset_id FROM club_inventory_units a WHERE a.asset_id=? AND {$reserved}");
        $check->execute([$assetId]);
        if ($check->fetchColumn()) {
            $pdo->rollBack();
            management_reply(['error'=>'This item is reserved by another pending or approved request.'], 409);
        }
        $insert = $pdo->prepare('INSERT INTO inventory_borrowing_and_issuance_requests (request_type, requester_member_id, lending_club_id, purpose, planned_return_at) VALUES (?,?,?,?,?)');
        $insert->execute([$type, $membership['membership_id'], $membership['club_id'], $purpose, $planned]);
        $item = $pdo->prepare('INSERT INTO inventory_borrowing_and_issuance_request_items (loan_request_id, asset_id) VALUES (?,?)');
        $item->execute([$pdo->lastInsertId(), $assetId]);
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
    management_reply(['ok'=>true], 201);
}

try {
    require_once __DIR__.'/bootstrap.php';
    require_once __DIR__.'/business-records.php';
    require_once __DIR__.'/stock-receipts.php';
    $method = $_SERVER['REQUEST_METHOD'];
    start_session();
    if ($method === 'GET') session_write_close();
    $user = current_user();
    if (!$user) management_reply(['error'=>'请先登录。'], 401);
    $userId = (int)$user['user_id'];
    $systemAdmin = is_system_admin($userId);
    $action = management_text($_GET, 'action');

    if ($method === 'GET') {
        if ($action === 'overview') {
            management_require($systemAdmin);
            $clubs = db()->query('SELECT c.club_id, c.club_name, COUNT(m.user_id) AS member_count FROM student_clubs c LEFT JOIN student_club_memberships m ON m.club_id=c.club_id GROUP BY c.club_id, c.club_name ORDER BY c.club_id')->fetchAll();
            management_reply(['clubs'=>$clubs, 'datasets'=>available_datasets(null, null, true)]);
        }
        if ($action === 'users') {
            management_require($systemAdmin);
            $offset = management_offset();
            $term = substr(management_text($_GET, 'q'), 0, 190);
            $query = db()->prepare("SELECT u.user_id, u.full_name, u.email, CASE WHEN a.user_id IS NULL THEN 0 ELSE 1 END AS system_admin
                FROM student_user_accounts u LEFT JOIN club_system_administrators a ON a.user_id=u.user_id
                WHERE u.full_name LIKE ? OR u.email LIKE ? ORDER BY u.user_id DESC LIMIT 26 OFFSET {$offset}");
            $query->execute(['%'.$term.'%', '%'.$term.'%']);
            $list = $query->fetchAll();
            management_reply(['rows'=>array_slice($list, 0, 25), 'more'=>count($list)>25]);
        }
        if (in_array($action, ['workspace','roster','records','invoice','inventory','inventory_options'], true)) {
            $clubId = management_text($_GET, 'club') !== '' ? management_club_id($_GET) : null;
            $membership = $clubId === null ? null : club_membership($userId, $clubId);
            management_require($systemAdmin || $membership !== null);
            if ($action === 'inventory') {
                management_require($membership !== null);
                $tables = database_columns();
                if (!isset($tables['club_inventory_units'], $tables['inventory_item_types'])) {
                    management_reply(['error'=>'当前数据库缺少库存业务表。'], 409);
                }
                if (management_text($_GET, 'summary') === '1') {
                    management_reply(['availability'=>inventory_availability($clubId)]);
                }
                $filters = [];
                foreach (['catalog','asset','q','kind','status'] as $key) {
                    $filters[$key] = management_text($_GET, $key);
                }
                if (strlen($filters['q'])>600) management_reply(['error'=>'搜索词过长。'], 422);
                $clubIds = $filters['catalog'] === 'cross'
                    ? array_values(array_diff(db()->query('SELECT club_id FROM student_clubs')->fetchAll(PDO::FETCH_COLUMN), [$clubId]))
                    : [$clubId];
                management_reply(inventory_catalog($membership, $clubIds, $filters, management_offset()));
            }
            if ($action === 'inventory_options') {
                management_require($membership !== null);
                $scope = management_text($_GET, 'scope');
                $kind = management_text($_GET, 'kind');
                $asset = strtoupper(management_text($_GET, 'asset'));
                $assetList = management_text($_GET, 'assets');
                $assets = $assetList === '' ? [] : explode(',', $assetList);
                $lender = management_text($_GET, 'lender');
                $search = management_text($_GET, 'q');
                if (strlen($search) > 600) management_reply(['error'=>'搜索词过长。'], 422);
                if (!in_array($kind, ['borrow','issue'], true)) {
                    management_reply(['error'=>'请先选择借领类型。'], 422);
                }
                if ($asset !== '') {
                    if (!preg_match('/\A[A-Z]{2}[0-9]{4}[A-Z]{2}[0-9]{4}\z/', $asset)) {
                        management_reply(['error'=>'资产编号格式不正确。'], 422);
                    }
                } elseif (!in_array($scope, ['own','cross'], true)) {
                    management_reply(['error'=>'请先选择本社团或跨社团。'], 422);
                }
                if ($assets && ($kind !== 'borrow' || $asset !== '' || count($assets) > 50 ||
                    count(array_unique($assets)) !== count($assets) ||
                    count(preg_grep('/\A[A-Z]{2}[0-9]{4}[A-Z]{2}[0-9]{4}\z/', $assets)) !== count($assets))) {
                    management_reply(['error'=>'请为借用单选择 1 至 50 件不同物品。'], 422);
                }
                if ($lender !== '' && !preg_match('/\A[A-Z]{2}[0-9]{4}\z/', $lender)) {
                    management_reply(['error'=>'出借社团编号格式不正确。'], 422);
                }
                $limit = (int)management_text($_GET, 'limit');
                $offset = $asset === '' ? management_offset() : 0;
                management_reply(inventory_options((string)$clubId, $scope, $kind, $search, $asset,
                    $assets ? count($assets) : ($limit > 0 ? min($limit, 200) : 60), $assets ? 0 : $offset, $assets, $lender));
            }
            if ($action === 'workspace') {
                if ($clubId === null) management_reply(['error'=>'请选择社团。'], 422);
                management_reply([
                    'club'=>management_club($clubId), 'membership'=>$membership,
                    'canManage'=>$systemAdmin || ($membership['role'] ?? null) === 'leader',
                    'datasets'=>available_datasets($membership, $clubId, $systemAdmin),
                    'canSubmit'=>$membership !== null && project_memberships(),
                ]);
            }
            if ($action === 'roster') {
                if ($clubId === null) management_reply(['error'=>'请选择社团。'], 422);
                management_require($systemAdmin || ($membership['role'] ?? null) === 'leader');
                $role = project_memberships() ? 'member_role' : 'role';
                $query = db()->prepare("SELECT u.user_id, u.full_name, u.email, m.{$role} AS role FROM student_club_memberships m JOIN student_user_accounts u ON u.user_id=m.user_id WHERE m.club_id=? ORDER BY u.full_name, u.user_id");
                $query->execute([$clubId]);
                $rows = $query->fetchAll();
                foreach ($rows as &$row) $row['role'] = club_role($row['role']);
                unset($row);
                management_reply(['rows'=>$rows]);
            }
            $dataset = $action === 'invoice' ? 'reimbursement_invoices' : management_text($_GET, 'dataset');
            if (!isset(business_datasets()[$dataset])) management_reply(['error'=>'找不到这个业务数据表。'], 404);
            $scope = business_scope($dataset, $membership, $clubId, $systemAdmin);
            management_require($scope !== null);
            if ($action === 'invoice') {
                $id = management_text($_GET, 'id');
                if (!ctype_digit($id)) management_reply(['error'=>'发票编号无效。'], 422);
                download_invoice($id, $scope);
            }
            management_reply(business_rows($dataset, $scope, management_offset(), $systemAdmin || in_array($membership['role'] ?? '', ['leader','inventory','finance'], true)));
        }
        management_reply(['error'=>'找不到这个操作。'], 404);
    }

    if ($method !== 'POST') management_reply(['error'=>'不支持该请求方法。'], 405);
    if (!str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) management_reply(['error'=>'请求格式无效。'], 415);
    if (!hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) {
        management_reply(['error'=>'会话已更新，请刷新页面后重试。'], 403);
    }
    $input = json_decode(file_get_contents('php://input'), true, 512, JSON_THROW_ON_ERROR);
    if (!is_array($input)) management_reply(['error'=>'请求内容无效。'], 400);

    if ($action === 'create-club') {
        management_require($systemAdmin);
        $clubId = management_club_id($input);
        $name = management_text($input, 'name');
        if ($name === '' || preg_match_all('/./us', $name)>100) management_reply(['error'=>'社团名称应为 1 至 100 个字符。'], 422);
        try {
            $query = db()->prepare('INSERT INTO student_clubs (club_id, club_name) VALUES (?,?)');
            $query->execute([$clubId, $name]);
        } catch (PDOException $error) {
            if (management_is_duplicate($error)) management_reply(['error'=>'这个社团编号已经存在。'], 409);
            throw $error;
        }
        management_reply(['ok'=>true], 201);
    }
    if (!in_array($action, ['set-member','remove-member','purchase-request','inventory-request','receive-stock'], true)) {
        management_reply(['error'=>'找不到这个操作。'], 404);
    }

    $clubId = management_club_id($input);
    $membership = club_membership($userId, $clubId);
    if ($action === 'set-member') {
        management_require($systemAdmin || ($membership['role'] ?? null) === 'leader');
        management_club($clubId);
        manage_membership($clubId, $input, $systemAdmin);
    }
    if ($action === 'remove-member') {
        management_require($systemAdmin);
        $target = management_text($input, 'user_id');
        if (!ctype_digit($target)) management_reply(['error'=>'用户编号无效。'], 422);
        try {
            $query = db()->prepare('DELETE FROM student_club_memberships WHERE user_id=? AND club_id=?');
            $query->execute([$target, $clubId]);
        } catch (PDOException $error) {
            if ((int)($error->errorInfo[1] ?? 0) === 1451) {
                management_reply(['error'=>'该成员关联了历史业务记录，不能直接移除。'], 409);
            }
            throw $error;
        }
        if ($query->rowCount() === 0) management_reply(['error'=>'找不到这条成员记录。'], 404);
        management_reply(['ok'=>true]);
    }
    management_require($membership !== null);
    $datasets = business_datasets();
    if ($action === 'receive-stock') receive_stock($input, $membership);
    if ($action === 'purchase-request' && isset($datasets['club_purchase_requests'])) {
        submit_purchase_request($input, $membership);
    }
    if ($action === 'inventory-request' && isset($datasets['inventory_borrowing_and_issuance_requests'], $datasets['inventory_borrowing_and_issuance_request_items'], $datasets['club_inventory_units'])) {
        submit_inventory_request($input, $membership);
    }
    management_reply(['error'=>'当前数据库还没有导入对应的业务表。'], 409);
} catch (JsonException $error) {
    management_reply(['error'=>'请求内容无效。'], 400);
} catch (Throwable $error) {
    error_log('Club management: '.$error->getMessage());
    management_reply(['error'=>'管理服务暂不可用，请稍后重试。'], 503);
}
