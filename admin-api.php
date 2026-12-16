<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

const ADMIN_SESSION_MAX_AGE = 86400;
const ORIGINAL_SUITE_CODES = ['malecon-terrace', 'habana-vieja', 'capitolio-penthouse', 'prado-courtyard', 'vedado-studio'];

$adminCookieOptions = [
    'path'     => '/',
    'secure'   => !empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off',
    'httponly' => true,
    'samesite' => 'Strict',
];

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Cache-Control: no-store, no-cache, must-revalidate');

if (session_status() === PHP_SESSION_NONE) {
    $sessionOptions = [
        'use_strict_mode' => 1,
        'use_only_cookies' => 1,
        'gc_maxlifetime' => ADMIN_SESSION_MAX_AGE,
    ];
    if (session_module_name() === 'files') {
        $savePathParts = explode(';', session_save_path());
        $sessionRoot = end($savePathParts) ?: sys_get_temp_dir();
        $staffDirectory = $sessionRoot . DIRECTORY_SEPARATOR . 'mostar-staff-' . substr(hash('sha256', __DIR__), 0, 16);
        if (!is_dir($staffDirectory) && !@mkdir($staffDirectory, 0700) && !is_dir($staffDirectory)) {
            error_log('Mostar staff session directory could not be initialized.');
            respondJson(503, ['ok' => false, 'error' => 'Staff sign-in is temporarily unavailable.']);
        }
        $sessionOptions['save_path'] = $staffDirectory;
    }
    session_name('MostarStaffSession');
    session_set_cookie_params($adminCookieOptions + ['lifetime' => 0]);
    if (!@session_start($sessionOptions)) {
        error_log('Mostar staff session could not be started.');
        respondJson(503, ['ok' => false, 'error' => 'Staff sign-in is temporarily unavailable.']);
    }
}

function respondJson(int $statusCode, array $payload): never
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getRequestPayload(): array
{
    $raw = file_get_contents('php://input');
    if (is_string($raw) && trim($raw) !== '') {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) {
            return $decoded;
        }
    }
    return is_array($_POST) ? $_POST : [];
}

function ensureCsrfToken(): string
{
    if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function verifyCsrfToken(array $body): void
{
    $sessionToken = ensureCsrfToken();
    $headerToken  = (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    $bodyToken    = (string) ($body['csrf_token'] ?? '');
    $candidate    = $headerToken !== '' ? $headerToken : $bodyToken;

    if ($candidate === '' || !hash_equals($sessionToken, $candidate)) {
        respondJson(403, [
            'ok'    => false,
            'error' => 'Invalid or expired CSRF security token. Please refresh the portal.',
        ]);
    }
}

function ensureAdminSchema(PDO $pdo): void
{
    static $initialized = false;
    if ($initialized) {
        return;
    }
    $initialized = true;

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `admin_users` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `username` VARCHAR(60) NOT NULL,
          `password_hash` VARCHAR(255) NOT NULL,
          `full_name` VARCHAR(120) NOT NULL,
          `role` VARCHAR(60) NOT NULL DEFAULT 'Operations Director',
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `uq_admin_users_username` (`username`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $colStmt = $pdo->query("SHOW COLUMNS FROM `suites` LIKE 'is_available'");
    if (!$colStmt->fetch()) {
        $pdo->exec("ALTER TABLE `suites` ADD COLUMN `is_available` TINYINT(1) NOT NULL DEFAULT 1 AFTER `max_guests`");
    }

    $statusColStmt = $pdo->query("SHOW COLUMNS FROM `bookings` LIKE 'status'");
    $statusCol = $statusColStmt->fetch();
    if ($statusCol && isset($statusCol['Type']) && strpos((string) $statusCol['Type'], 'Checked-Out') === false) {
        $pdo->exec("
            ALTER TABLE `bookings`
            MODIFY COLUMN `status` ENUM('Confirmed', 'Pending', 'Checked-In', 'Checked-Out', 'Cancelled')
            NOT NULL DEFAULT 'Confirmed'
        ");
    }

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `payments` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `booking_id` INT UNSIGNED NOT NULL,
          `admin_id` INT UNSIGNED NULL DEFAULT NULL,
          `entry_type` ENUM('Payment', 'Refund') NOT NULL DEFAULT 'Payment',
          `amount` DECIMAL(10, 2) NOT NULL,
          `method` ENUM('Cash', 'Card', 'Bank Transfer', 'Online') NOT NULL DEFAULT 'Card',
          `reference_no` VARCHAR(80) NOT NULL DEFAULT '',
          `notes` VARCHAR(255) NOT NULL DEFAULT '',
          `paid_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_payments_booking` (`booking_id`),
          KEY `idx_payments_admin` (`admin_id`),
          KEY `idx_payments_paid_at` (`paid_at`),
          CONSTRAINT `fk_payments_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON UPDATE CASCADE ON DELETE CASCADE,
          CONSTRAINT `fk_payments_admin` FOREIGN KEY (`admin_id`) REFERENCES `admin_users` (`id`) ON UPDATE CASCADE ON DELETE SET NULL,
          CONSTRAINT `chk_payments_amount` CHECK (`amount` > 0)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `suite_blocks` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `suite_code` VARCHAR(40) NOT NULL,
          `admin_id` INT UNSIGNED NULL DEFAULT NULL,
          `start_date` DATE NOT NULL,
          `end_date` DATE NOT NULL,
          `reason` VARCHAR(160) NOT NULL DEFAULT 'Scheduled maintenance',
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_suite_blocks_suite_dates` (`suite_code`, `start_date`, `end_date`),
          KEY `idx_suite_blocks_admin` (`admin_id`),
          CONSTRAINT `fk_suite_blocks_suite` FOREIGN KEY (`suite_code`) REFERENCES `suites` (`suite_code`) ON UPDATE CASCADE ON DELETE CASCADE,
          CONSTRAINT `fk_suite_blocks_admin` FOREIGN KEY (`admin_id`) REFERENCES `admin_users` (`id`) ON UPDATE CASCADE ON DELETE SET NULL,
          CONSTRAINT `chk_suite_blocks_dates` CHECK (`end_date` > `start_date`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $bootstrapHash = getenv('MOSTAR_INITIAL_ADMIN_PASSWORD_HASH') ?: '';
    if (password_get_info($bootstrapHash)['algoName'] !== 'unknown') {
        $seedAdmin = $pdo->prepare(
            'INSERT INTO admin_users (username, password_hash, full_name, role)
             SELECT :username, :password_hash, :full_name, :role
             WHERE NOT EXISTS (SELECT 1 FROM admin_users)
             ON DUPLICATE KEY UPDATE username = admin_users.username'
        );
        $seedAdmin->execute([
            ':username'      => 'admin',
            ':password_hash' => $bootstrapHash,
            ':full_name'     => 'Hotel Staff',
            ':role'          => 'Operations Director',
        ]);
    }
}

function getAuthenticatedAdmin(PDO $pdo): ?array
{
    $adminId = (int) ($_SESSION['admin_id'] ?? 0);
    if ($adminId <= 0) {
        return null;
    }
    if ((int) ($_SESSION['admin_expires_at'] ?? 0) <= time()) {
        unset($_SESSION['admin_id'], $_SESSION['admin_expires_at']);
        return null;
    }

    $stmt = $pdo->prepare('SELECT id, username, full_name, role, created_at FROM admin_users WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $adminId]);
    $admin = $stmt->fetch();

    if (!$admin) {
        unset($_SESSION['admin_id'], $_SESSION['admin_expires_at']);
        return null;
    }

    return [
        'id'        => (int) $admin['id'],
        'username'  => (string) $admin['username'],
        'full_name' => (string) $admin['full_name'],
        'role'      => (string) $admin['role'],
    ];
}

function requireAdminAuth(PDO $pdo): array
{
    $admin = getAuthenticatedAdmin($pdo);
    if (!$admin) {
        respondJson(401, [
            'ok'            => false,
            'authenticated' => false,
            'error'         => 'Authentication required. Please sign in to the Admin Operations Portal.',
        ]);
    }
    return $admin;
}

function generateBookingRef(PDO $pdo): string
{
    $checkStmt = $pdo->prepare('SELECT id FROM bookings WHERE booking_ref = :ref LIMIT 1');
    for ($attempt = 0; $attempt < 20; $attempt++) {
        $candidate = 'NV-' . random_int(1000, 9999);
        $checkStmt->execute([':ref' => $candidate]);
        if (!$checkStmt->fetch()) {
            return $candidate;
        }
    }
    return 'NV-' . strtoupper(bin2hex(random_bytes(3)));
}

function validateAdminBookingInput(array $input): array
{
    $guestName       = trim((string) ($input['guest_name'] ?? ''));
    $guestEmail      = trim((string) ($input['guest_email'] ?? ''));
    $guestPhone      = trim((string) ($input['guest_phone'] ?? ''));
    $checkIn         = trim((string) ($input['check_in'] ?? ''));
    $checkOut        = trim((string) ($input['check_out'] ?? ''));
    $totalGuestsArg  = (int) ($input['total_guests'] ?? $input['guests'] ?? 2);
    $status          = trim((string) ($input['status'] ?? 'Confirmed'));
    $specialRequests = trim((string) ($input['special_requests'] ?? ''));

    if ($guestName === '' || mb_strlen($guestName) > 120) {
        respondJson(422, ['ok' => false, 'error' => 'Guest full name is required (1 to 120 characters).']);
    }

    if (!filter_var($guestEmail, FILTER_VALIDATE_EMAIL) || mb_strlen($guestEmail) > 160) {
        respondJson(422, ['ok' => false, 'error' => 'A valid guest email address is required.']);
    }

    if ($guestPhone !== '' && !preg_match('/^[0-9+\-\s().]{6,40}$/', $guestPhone)) {
        respondJson(422, ['ok' => false, 'error' => 'Please enter a valid contact phone number (6–40 characters).']);
    }

    $allowedStatuses = ['Confirmed', 'Checked-In', 'Checked-Out', 'Pending', 'Cancelled'];
    if (!in_array($status, $allowedStatuses, true)) {
        respondJson(422, ['ok' => false, 'error' => 'Invalid reservation status value.']);
    }

    $inDate  = DateTimeImmutable::createFromFormat('Y-m-d', $checkIn);
    $outDate = DateTimeImmutable::createFromFormat('Y-m-d', $checkOut);
    if (!$inDate || !$outDate || $inDate->format('Y-m-d') !== $checkIn || $outDate->format('Y-m-d') !== $checkOut) {
        respondJson(422, ['ok' => false, 'error' => 'Valid check-in and check-out dates (YYYY-MM-DD) are required.']);
    }

    $diffDays = (int) $inDate->diff($outDate)->format('%r%a');
    if ($diffDays < 1) {
        respondJson(422, ['ok' => false, 'error' => 'Check-out date must be at least 1 night after check-in date.']);
    }

    if ($diffDays > 90) {
        respondJson(422, ['ok' => false, 'error' => 'Reservations cannot exceed 90 nights per booking.']);
    }

    // Parse multi-suite items from `items`, `suites`, or single `suite_code`
    $rawItems = [];
    if (!empty($input['items']) && is_array($input['items'])) {
        foreach ($input['items'] as $it) {
            if (is_array($it) && !empty($it['suite_code'])) {
                $sc = trim((string) $it['suite_code']);
                $rawItems[$sc] = [
                    'suite_code'       => $sc,
                    'guests_allocated' => max(1, (int) ($it['guests_allocated'] ?? 1)),
                ];
            }
        }
    } elseif (!empty($input['suites']) && is_array($input['suites'])) {
        foreach ($input['suites'] as $scVal) {
            $sc = trim((string) $scVal);
            if ($sc !== '') {
                $rawItems[$sc] = [
                    'suite_code'       => $sc,
                    'guests_allocated' => 1,
                ];
            }
        }
    } elseif (!empty($input['suite_code'])) {
        $sc = trim((string) $input['suite_code']);
        $rawItems[$sc] = [
            'suite_code'       => $sc,
            'guests_allocated' => max(1, $totalGuestsArg),
        ];
    }

    if (count($rawItems) === 0) {
        respondJson(422, ['ok' => false, 'error' => 'Please select at least one heritage suite for this reservation.']);
    }

    return [
        'guest_name'       => $guestName,
        'guest_email'      => $guestEmail,
        'guest_phone'      => mb_substr($guestPhone, 0, 40),
        'check_in'         => $checkIn,
        'check_out'        => $checkOut,
        'nights'           => $diffDays,
        'status'           => $status,
        'special_requests' => mb_substr($specialRequests, 0, 255),
        'requested_items'  => array_values($rawItems),
    ];
}

function statusHoldsInventory(string $status): bool
{
    return in_array($status, ['Confirmed', 'Checked-In', 'Pending'], true);
}

function lockAdminSuitesInTransaction(PDO $pdo, array $suiteCodes): array
{
    sort($suiteCodes, SORT_STRING);
    $placeholders = implode(',', array_fill(0, count($suiteCodes), '?'));
    $suiteStmt = $pdo->prepare("
        SELECT suite_code, name, kicker, nightly_rate, max_guests, pin_icon_url, is_active, is_available
        FROM suites
        WHERE suite_code IN ({$placeholders})
        ORDER BY suite_code
        FOR UPDATE
    ");
    $suiteStmt->execute($suiteCodes);
    $lockedSuites = [];
    foreach ($suiteStmt->fetchAll() as $row) {
        $lockedSuites[$row['suite_code']] = $row;
    }

    if (count($lockedSuites) !== count($suiteCodes)) {
        $pdo->rollBack();
        respondJson(422, ['ok' => false, 'error' => 'One or more selected heritage suites do not exist.']);
    }

    return $lockedSuites;
}

function rejectAdminBookingConflict(PDO $pdo, array $suiteCodes, string $checkIn, string $checkOut, int $excludeBookingId): void
{
    $placeholders = implode(',', array_fill(0, count($suiteCodes), '?'));
    $conflictStmt = $pdo->prepare("
        SELECT
            b.id,
            b.booking_ref,
            b.check_in,
            b.check_out,
            COALESCE(s.name, bi.suite_code, 'Heritage Suite') AS suite_name
        FROM bookings b
        INNER JOIN booking_items bi ON bi.booking_id = b.id
        LEFT JOIN suites s ON s.suite_code = bi.suite_code
        WHERE bi.suite_code IN ({$placeholders})
          AND b.status IN ('Confirmed', 'Checked-In', 'Pending')
          AND b.check_in < ?
          AND b.check_out > ?
          AND b.id != ?
        LIMIT 1
        FOR UPDATE
    ");
    $conflictStmt->execute(array_merge($suiteCodes, [$checkOut, $checkIn, $excludeBookingId]));
    $conflict = $conflictStmt->fetch();
    if ($conflict) {
        $pdo->rollBack();
        respondJson(409, [
            'ok'    => false,
            'error' => sprintf(
                '%s is already reserved from %s to %s (Booking Ref: %s).',
                $conflict['suite_name'],
                $conflict['check_in'],
                $conflict['check_out'],
                $conflict['booking_ref']
            ),
        ]);
    }

    $blockStmt = $pdo->prepare("
        SELECT sb.suite_code, sb.start_date, sb.end_date, sb.reason, COALESCE(s.name, sb.suite_code) AS suite_name
        FROM suite_blocks sb
        LEFT JOIN suites s ON s.suite_code = sb.suite_code
        WHERE sb.suite_code IN ({$placeholders})
          AND sb.start_date < ?
          AND sb.end_date > ?
        LIMIT 1
        FOR UPDATE
    ");
    $blockStmt->execute(array_merge($suiteCodes, [$checkOut, $checkIn]));
    $blockConflict = $blockStmt->fetch();
    if ($blockConflict) {
        $pdo->rollBack();
        respondJson(409, [
            'ok'    => false,
            'error' => sprintf(
                '%s is blocked for maintenance from %s to %s (%s).',
                $blockConflict['suite_name'],
                $blockConflict['start_date'],
                $blockConflict['end_date'],
                $blockConflict['reason']
            ),
        ]);
    }
}

function loadAdminBookingSuiteCodes(PDO $pdo, int $bookingId, string $primarySuite = '', bool $lock = false): array
{
    $sql = 'SELECT suite_code FROM booking_items WHERE booking_id = :id ORDER BY suite_code';
    $stmt = $pdo->prepare($lock ? $sql . ' FOR UPDATE' : $sql);
    $stmt->execute([':id' => $bookingId]);
    $codes = $stmt->fetchAll(PDO::FETCH_COLUMN);
    return $codes === [] && $primarySuite !== '' ? [$primarySuite] : array_values(array_unique($codes));
}

function lockAndPriceAdminSuitesInTransaction(
    PDO $pdo,
    array $parsed,
    int $excludeBookingId = 0,
    bool $checkMaintenanceOnCreate = false
): array {
    $requestedItems = $parsed['requested_items'];
    $suiteCodes = array_map(static fn(array $i): string => $i['suite_code'], $requestedItems);
    $lockedSuites = lockAdminSuitesInTransaction($pdo, $suiteCodes);

    if ($checkMaintenanceOnCreate) {
        foreach ($lockedSuites as $sRow) {
            if ((int) ($sRow['is_active'] ?? 1) !== 1 || (int) ($sRow['is_available'] ?? 1) !== 1) {
                $pdo->rollBack();
                respondJson(422, [
                    'ok'    => false,
                    'error' => sprintf('%s is currently marked under maintenance. Enable availability in Suites & Rates first.', $sRow['name']),
                ]);
            }
        }
    }

    if (statusHoldsInventory($parsed['status'])) {
        rejectAdminBookingConflict($pdo, $suiteCodes, $parsed['check_in'], $parsed['check_out'], $excludeBookingId);
    }

    $nights           = (int) $parsed['nights'];
    $extraBeddingRate = 35.00;
    $pricedItems      = [];
    $grandTotal       = 0.0;
    $totalGuests      = 0;

    foreach ($requestedItems as $reqItem) {
        $sc         = $reqItem['suite_code'];
        $sRow       = $lockedSuites[$sc];
        $maxG       = max(1, (int) $sRow['max_guests']);
        $maxAllowed = $maxG + 10;
        $rate       = (float) $sRow['nightly_rate'];
        $alloc      = (int) ($reqItem['guests_allocated'] ?? 2);

        if ($alloc < 1 || $alloc > $maxAllowed) {
            $pdo->rollBack();
            respondJson(422, [
                'ok'    => false,
                'error' => sprintf(
                    '%s guest allocation must be between 1 and %d (standard max %d + up to 10 extra bedding).',
                    $sRow['name'],
                    $maxAllowed,
                    $maxG
                ),
            ]);
        }

        $extraGuests = max(0, $alloc - $maxG);
        $extraFee    = round($extraGuests * $extraBeddingRate * $nights, 2);
        $subtotal    = round(($rate * $nights) + $extraFee, 2);

        $grandTotal  = round($grandTotal + $subtotal, 2);
        $totalGuests += $alloc;

        $pricedItems[] = [
            'suite_code'        => $sc,
            'suite_name'        => (string) $sRow['name'],
            'suite_kicker'      => (string) $sRow['kicker'],
            'pin_icon_url'      => (string) $sRow['pin_icon_url'],
            'guests_allocated'  => $alloc,
            'max_guests'        => $maxG,
            'extra_guests'      => $extraGuests,
            'extra_bedding_fee' => $extraFee,
            'nightly_rate'      => $rate,
            'subtotal'          => $subtotal,
        ];
    }

    return [
        'items'              => $pricedItems,
        'primary_suite_code' => $pricedItems[0]['suite_code'],
        'suite_summary'      => implode(' + ', array_map(static fn(array $i): string => $i['suite_name'], $pricedItems)),
        'total_guests'       => $totalGuests,
        'total_price'        => $grandTotal,
    ];
}

function attachItemsToBookingRows(array $rows, array $itemsByBookingId, array $suiteMap): array
{
    foreach ($rows as &$row) {
        $bId   = (int) $row['id'];
        $items = $itemsByBookingId[$bId] ?? [];
        $row['items']        = $items;
        $names               = array_map(static fn(array $i): string => (string) $i['suite_name'], $items);
        $row['suite_name']   = count($names) > 0 ? implode(' + ', $names) : 'Noche Viva Suite';
        $row['suite_code']   = $items[0]['suite_code'] ?? 'malecon-terrace';
        $row['nightly_rate'] = array_sum(array_map(static fn(array $i): float => (float) $i['nightly_rate'], $items));
    }
    unset($row);
    return $rows;
}

function isOriginalSuite(string $suiteCode): bool
{
    return in_array(strtolower(trim($suiteCode)), ORIGINAL_SUITE_CODES, true);
}

function suiteWasStaffCreated(array $suite, array $audits): bool
{
    $suiteCode = (string) $suite['suite_code'];
    if (isOriginalSuite($suiteCode) || count($audits) !== 1) {
        return false;
    }

    $audit        = $audits[0];
    $creationTime = (int) $suite['created_timestamp'];
    $logTime      = (int) $audit['created_timestamp'];
    $prefix       = sprintf('Added suite %s (%s) at €', $suite['name'], $suiteCode);
    $details      = (string) $audit['details'];
    if ($audit['booking_ref'] !== strtoupper($suiteCode) || $audit['action'] !== 'Suite Created'
        || $creationTime <= 0 || $logTime < $creationTime || !str_starts_with($details, $prefix)
        || !preg_match('/\A\d+\.\d{2}\/nt, Max \d+ guests\.(?: Suite ID (\d+)\.)?\z/', substr($details, strlen($prefix)), $matches)) {
        return false;
    }

    // Previous versions logged the creation immediately after the insert, without recording the suite ID.
    return isset($matches[1])
        ? $matches[1] === (string) $suite['id']
        : $logTime - $creationTime <= 5;
}

function countSuiteReservations(PDO $pdo, string $suiteCode): int
{
    $stmt = $pdo->prepare('SELECT COUNT(DISTINCT booking_id) FROM booking_items WHERE suite_code = :suite_code');
    $stmt->execute([':suite_code' => $suiteCode]);
    return (int) $stmt->fetchColumn();
}

function respondSuiteHasReservations(array $suite, int $count): never
{
    respondJson(409, [
        'ok' => false,
        'code' => 'suite_has_reservations',
        'suite_code' => $suite['suite_code'],
        'linked_reservations_count' => $count,
        'error' => sprintf(
            '%s has %d linked %s. Review the reservations before deleting this suite.',
            $suite['name'],
            $count,
            $count === 1 ? 'reservation' : 'reservations'
        ),
    ]);
}

function fetchPortalState(
    PDO $pdo,
    array $admin,
    array $query = []
): array {
    $search       = is_string($query['search'] ?? null) ? trim($query['search']) : '';
    $statusFilter = is_string($query['status'] ?? null) ? trim($query['status']) : 'All';
    $suiteFilter  = is_string($query['suite_code'] ?? null) ? trim($query['suite_code']) : '';
    $sortBy       = is_string($query['sort_by'] ?? null) ? trim($query['sort_by']) : 'check_in';
    $sortDir      = is_string($query['sort_dir'] ?? null) ? trim($query['sort_dir']) : 'ASC';
    $businessDate = (new DateTimeImmutable('today', new DateTimeZone('Europe/Sarajevo')))->format('Y-m-d');

    // 1. Suites ordered by id ASC
    $amenitiesMap = fetchSuiteAmenitiesMap($pdo);
    $imagesMap    = fetchSuiteImagesMap($pdo);

    $suitesStmt = $pdo->query("
        SELECT
            s.id,
            s.suite_code,
            s.kicker,
            s.name,
            s.description,
            s.nightly_rate,
            s.pin_icon_url,
            s.max_guests,
            s.is_active,
            s.is_available,
            UNIX_TIMESTAMP(s.created_at) AS created_timestamp,
            COALESCE(r.reservation_count, 0) AS linked_reservations_count
        FROM suites s
        LEFT JOIN (
            SELECT suite_code, COUNT(DISTINCT booking_id) AS reservation_count
            FROM booking_items
            GROUP BY suite_code
        ) r ON r.suite_code = s.suite_code
        WHERE s.is_active = 1
        ORDER BY s.id ASC
    ");
    $suites = $suitesStmt->fetchAll();

    $creationAuditsBySuiteId = [];
    $creationAudits = $pdo->query("
        SELECT s.id AS suite_id, l.booking_ref, l.action, l.details, UNIX_TIMESTAMP(l.created_at) AS created_timestamp
        FROM suites s
        INNER JOIN booking_logs l ON l.booking_ref = UPPER(s.suite_code)
        WHERE s.is_active = 1 AND l.action = 'Suite Created'
    ");
    foreach ($creationAudits as $audit) {
        $creationAuditsBySuiteId[(int) $audit['suite_id']][] = $audit;
    }

    // Compute per-suite booking count & revenue across booking_items
    $suiteStatsRows = $pdo->query("
        SELECT
            bi.suite_code AS sc,
            b.id AS booking_id,
            b.status,
            bi.subtotal AS line_total
        FROM bookings b
        INNER JOIN booking_items bi ON bi.booking_id = b.id
    ")->fetchAll();

    $suiteBookingSets = [];
    $suiteRevenueMap  = [];
    foreach ($suiteStatsRows as $stRow) {
        $sc = (string) ($stRow['sc'] ?? '');
        if ($sc === '') {
            continue;
        }
        $st = (string) ($stRow['status'] ?? '');
        if (in_array($st, ['Confirmed', 'Checked-In'], true)) {
            $suiteBookingSets[$sc][(int) $stRow['booking_id']] = true;
        }
        if ($st !== 'Cancelled') {
            $suiteRevenueMap[$sc] = ($suiteRevenueMap[$sc] ?? 0.0) + (float) ($stRow['line_total'] ?? 0);
        }
    }

    $suiteMap = [];
    foreach ($suites as &$s) {
        $sc      = (string) $s['suite_code'];
        $suiteId = (int) $s['id'];
        $s['id']                    = $suiteId;
        $s['nightly_rate']          = (float) $s['nightly_rate'];
        $s['max_guests']            = (int) $s['max_guests'];
        $s['is_active']             = (int) ($s['is_active'] ?? 1);
        $s['is_available']          = (int) ($s['is_available'] ?? 1);
        $s['kicker']                = formatSuiteKicker((string) $s['kicker'], $s['nightly_rate']);
        $s['active_bookings_count'] = isset($suiteBookingSets[$sc]) ? count($suiteBookingSets[$sc]) : 0;
        $s['suite_revenue']         = round((float) ($suiteRevenueMap[$sc] ?? 0.0), 2);
        $s['amenities_list']        = $amenitiesMap[$suiteId] ?? [];
        $s['gallery_list']          = $imagesMap[$suiteId] ?? [];

        $s['linked_reservations_count'] = (int) $s['linked_reservations_count'];
        $s['is_staff_created']          = suiteWasStaffCreated($s, $creationAuditsBySuiteId[$s['id']] ?? []);
        $s['can_delete']                = $s['is_staff_created'] && $s['linked_reservations_count'] === 0;
        unset($s['created_timestamp']);
        $suiteMap[$sc] = $s;
    }
    unset($s);

    // 2. KPI Metrics (multi-suite aware)
    $kpiStmt = $pdo->query("
        SELECT
            COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN total_price ELSE 0 END), 0) AS gross_revenue,
            COUNT(CASE WHEN status IN ('Confirmed', 'Checked-In') THEN 1 END) AS active_bookings,
            COUNT(CASE WHEN status = 'Pending' THEN 1 END) AS pending_requests,
            COUNT(CASE WHEN status = 'Checked-In' THEN 1 END) AS checked_in_count,
            COUNT(CASE WHEN status = 'Confirmed' THEN 1 END) AS confirmed_count,
            COUNT(CASE WHEN status = 'Checked-Out' THEN 1 END) AS checked_out_count,
            COUNT(CASE WHEN status = 'Cancelled' THEN 1 END) AS cancelled_count,
            COUNT(*) AS total_bookings
        FROM bookings
    ");
    $kpiRow = $kpiStmt->fetch() ?: [];

    $occupancyStmt = $pdo->prepare("
        SELECT COUNT(DISTINCT bi.suite_code)
        FROM bookings b
        INNER JOIN booking_items bi ON bi.booking_id = b.id
        WHERE b.status = 'Checked-In'
           OR (b.status = 'Confirmed' AND b.check_in <= ? AND b.check_out > ?)
    ");
    $occupancyStmt->execute([$businessDate, $businessDate]);
    $occupiedSuitesCount = (int) $occupancyStmt->fetchColumn();

    $totalSuites     = max(1, count($suites));
    $occupiedSuites  = min($totalSuites, $occupiedSuitesCount);
    $occupancyRate   = round(($occupiedSuites / $totalSuites) * 100, 1);

    // 3. Today's Arrivals & Today's Departures
    $arrivalsStmt = $pdo->prepare("
        SELECT
            b.id,
            b.booking_ref,
            g.full_name AS guest_name,
            g.email AS guest_email,
            g.phone AS guest_phone,
            b.check_in,
            b.check_out,
            b.total_guests AS guests,
            b.total_nights AS nights,
            b.total_price,
            b.status,
            b.special_requests
        FROM bookings b
        INNER JOIN guests g ON g.id = b.guest_id
        WHERE b.check_in = ?
          AND b.status IN ('Confirmed', 'Pending', 'Checked-In')
        ORDER BY FIELD(b.status, 'Confirmed', 'Pending', 'Checked-In'), b.id DESC
        LIMIT 12
    ");
    $arrivalsStmt->execute([$businessDate]);
    $todayArrivals = $arrivalsStmt->fetchAll();

    $departuresStmt = $pdo->prepare("
        SELECT
            b.id,
            b.booking_ref,
            g.full_name AS guest_name,
            g.email AS guest_email,
            g.phone AS guest_phone,
            b.check_in,
            b.check_out,
            b.total_guests AS guests,
            b.total_nights AS nights,
            b.total_price,
            b.status,
            b.special_requests
        FROM bookings b
        INNER JOIN guests g ON g.id = b.guest_id
        WHERE (b.check_out = ? AND b.status IN ('Checked-In', 'Confirmed', 'Checked-Out'))
           OR b.status = 'Checked-In'
        ORDER BY (b.check_out = ?) DESC, FIELD(b.status, 'Checked-In', 'Confirmed', 'Checked-Out'), b.check_out ASC
        LIMIT 12
    ");
    $departuresStmt->execute([$businessDate, $businessDate]);
    $todayDepartures = $departuresStmt->fetchAll();

    // 4. Filtered & Sorted Bookings Datagrid
    $where  = [];
    $params = [];

    $allowedStatuses = ['Confirmed', 'Checked-In', 'Checked-Out', 'Pending', 'Cancelled'];
    if ($statusFilter !== '' && $statusFilter !== 'All' && in_array($statusFilter, $allowedStatuses, true)) {
        $where[]           = 'b.status = :status';
        $params[':status'] = $statusFilter;
    }

    if ($suiteFilter !== '') {
        $where[] = 'EXISTS (
            SELECT 1 FROM booking_items bi_filter
            WHERE bi_filter.booking_id = b.id AND bi_filter.suite_code = :item_suite_code
        )';
        $params[':item_suite_code'] = $suiteFilter;
    }

    if ($search !== '') {
        $where[]       = '(b.booking_ref LIKE :q1 OR g.full_name LIKE :q2 OR g.email LIKE :q3 OR g.phone LIKE :q4 OR EXISTS (
            SELECT 1 FROM booking_items bi2
            INNER JOIN suites s2 ON s2.suite_code = bi2.suite_code
            WHERE bi2.booking_id = b.id AND (s2.name LIKE :q7 OR bi2.suite_code LIKE :q8)
        ))';
        $like          = '%' . $search . '%';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
        $params[':q3'] = $like;
        $params[':q4'] = $like;
        $params[':q7'] = $like;
        $params[':q8'] = $like;
    }

    $whereSql = count($where) > 0 ? 'WHERE ' . implode(' AND ', $where) : '';

    $sortColumns = [
        'booking_ref' => 'b.booking_ref',
        'guest_name'  => 'g.full_name',
        'suite_name'  => '(SELECT MIN(s_sort.name) FROM booking_items bi_sort INNER JOIN suites s_sort ON s_sort.suite_code = bi_sort.suite_code WHERE bi_sort.booking_id = b.id)',
        'check_in'    => 'b.check_in',
        'check_out'   => 'b.check_out',
        'nights'      => 'b.total_nights',
        'total_price' => 'b.total_price',
        'status'      => 'b.status',
        'created_at'  => 'b.created_at',
    ];
    $orderCol = $sortColumns[$sortBy] ?? 'b.check_in';
    $orderDir = strtoupper($sortDir) === 'DESC' ? 'DESC' : 'ASC';

    $bookingsSql = "
        SELECT
            b.id,
            b.booking_ref,
            g.full_name AS guest_name,
            g.email AS guest_email,
            g.phone AS guest_phone,
            b.check_in,
            b.check_out,
            b.total_guests AS guests,
            b.total_nights AS nights,
            b.total_price,
            b.status,
            b.special_requests,
            b.created_at,
            b.updated_at
        FROM bookings b
        INNER JOIN guests g ON g.id = b.guest_id
        {$whereSql}
        ORDER BY {$orderCol} {$orderDir}, b.id DESC
    ";
    $bookingsStmt = $pdo->prepare($bookingsSql);
    $bookingsStmt->execute($params);
    $bookings = $bookingsStmt->fetchAll();

    // Load booking_items for all visible bookings + arrivals + departures
    $nightsByBookingId = [];
    foreach ([$bookings, $todayArrivals, $todayDepartures] as $collection) {
        foreach ($collection as $r) {
            $nightsByBookingId[(int) $r['id']] = max(1, (int) $r['nights']);
        }
    }
    $itemsByBookingId = [];
    if (count($nightsByBookingId) > 0) {
        $allIds       = array_keys($nightsByBookingId);
        $placeholders = implode(',', array_fill(0, count($allIds), '?'));
        $itemsStmt    = $pdo->prepare("
            SELECT
                bi.id,
                bi.booking_id,
                bi.suite_code,
                bi.guests_allocated,
                bi.extra_guests,
                bi.extra_bedding_fee,
                bi.nightly_rate,
                bi.subtotal,
                s.name AS suite_name,
                s.kicker AS suite_kicker,
                s.max_guests,
                s.pin_icon_url
            FROM booking_items bi
            INNER JOIN suites s ON s.suite_code = bi.suite_code
            WHERE bi.booking_id IN ({$placeholders})
            ORDER BY bi.id ASC
        ");
        $itemsStmt->execute($allIds);
        foreach ($itemsStmt->fetchAll() as $itRow) {
            $bId   = (int) $itRow['booking_id'];
            $alloc = (int) $itRow['guests_allocated'];
            $maxG  = max(1, (int) ($itRow['max_guests'] ?? 4));
            [$extra, $fee] = bookingItemBedding($itRow, $nightsByBookingId[$bId]);
            $itRow['suite_kicker']     = formatSuiteKicker((string) $itRow['suite_kicker'], (float) $itRow['nightly_rate']);
            $itRow['guests_allocated']  = $alloc;
            $itRow['max_guests']        = $maxG;
            $itRow['extra_guests']      = $extra;
            $itRow['extra_bedding_fee'] = $fee;
            $itRow['nightly_rate']      = (float) $itRow['nightly_rate'];
            $itRow['subtotal']          = (float) $itRow['subtotal'];
            $itemsByBookingId[$bId][]   = $itRow;
        }
    }

    $todayArrivals   = attachItemsToBookingRows($todayArrivals, $itemsByBookingId, $suiteMap);
    $todayDepartures = attachItemsToBookingRows($todayDepartures, $itemsByBookingId, $suiteMap);
    $bookings        = attachItemsToBookingRows($bookings, $itemsByBookingId, $suiteMap);

    // 5. Guests Directory Aggregation (normalized via `guests` + `bookings` + `booking_items`)
    $guestsStmt = $pdo->query("
        SELECT
            g.email AS guest_email,
            g.full_name AS guest_name,
            g.phone AS guest_phone,
            COUNT(b.id) AS stays_count,
            COALESCE(SUM(CASE WHEN b.status != 'Cancelled' THEN b.total_price ELSE 0 END), 0) AS total_spent,
            COALESCE(SUM(CASE WHEN b.status != 'Cancelled' THEN b.total_nights ELSE 0 END), 0) AS total_nights,
            MAX(b.check_in) AS last_check_in,
            (
                SELECT bi_pref.suite_code
                FROM bookings b_pref
                INNER JOIN booking_items bi_pref ON bi_pref.booking_id = b_pref.id
                WHERE b_pref.guest_id = g.id
                ORDER BY b_pref.check_in DESC, b_pref.id DESC, bi_pref.id ASC
                LIMIT 1
            ) AS preferred_suite_code,
            (
                SELECT s_pref.name
                FROM bookings b_pref
                INNER JOIN booking_items bi_pref ON bi_pref.booking_id = b_pref.id
                INNER JOIN suites s_pref ON s_pref.suite_code = bi_pref.suite_code
                WHERE b_pref.guest_id = g.id
                ORDER BY b_pref.check_in DESC, b_pref.id DESC, bi_pref.id ASC
                LIMIT 1
            ) AS preferred_suite_name,
            (
                SELECT b_stat.status
                FROM bookings b_stat
                WHERE b_stat.guest_id = g.id
                ORDER BY b_stat.check_in DESC, b_stat.id DESC
                LIMIT 1
            ) AS latest_status
        FROM guests g
        INNER JOIN bookings b ON b.guest_id = g.id
        GROUP BY g.id, g.email, g.full_name, g.phone
        ORDER BY total_spent DESC, last_check_in DESC, g.email ASC
    ");
    $guests = $guestsStmt->fetchAll();

    // 6. Audit Logs
    $logsStmt = $pdo->query("
        SELECT id, booking_ref, action, details, created_at
        FROM booking_logs
        ORDER BY created_at DESC, id DESC
        LIMIT 150
    ");
    $logs = $logsStmt->fetchAll();

    // 7. Attach 3NF Payment Ledger Summaries to bookings
    $paymentsByBooking = [];
    if (count($bookings) > 0) {
        $bIds = array_map(static fn(array $r): int => (int) $r['id'], $bookings);
        $pPh = implode(',', array_fill(0, count($bIds), '?'));
        $pStmt = $pdo->prepare("
            SELECT p.id, p.booking_id, p.entry_type, p.amount, p.method, p.reference_no, p.notes, p.paid_at,
                   COALESCE(a.full_name, 'Staff') AS recorded_by
            FROM payments p
            LEFT JOIN admin_users a ON a.id = p.admin_id
            WHERE p.booking_id IN ({$pPh})
            ORDER BY p.paid_at DESC, p.id DESC
        ");
        $pStmt->execute($bIds);
        foreach ($pStmt->fetchAll() as $pRow) {
            $bId = (int) $pRow['booking_id'];
            $pRow['id'] = (int) $pRow['id'];
            $pRow['booking_id'] = $bId;
            $pRow['amount'] = round((float) $pRow['amount'], 2);
            $paymentsByBooking[$bId][] = $pRow;
        }
    }
    foreach ($bookings as &$bRow) {
        $bId = (int) $bRow['id'];
        $pRows = $paymentsByBooking[$bId] ?? [];
        $grossPaid = 0.0;
        $grossRefunded = 0.0;
        foreach ($pRows as $pr) {
            if (($pr['entry_type'] ?? 'Payment') === 'Refund') {
                $grossRefunded = round($grossRefunded + (float) $pr['amount'], 2);
            } else {
                $grossPaid = round($grossPaid + (float) $pr['amount'], 2);
            }
        }
        $netPaid = round(max(0.0, $grossPaid - $grossRefunded), 2);
        $totalPrice = round((float) ($bRow['total_price'] ?? 0), 2);
        $balanceDue = round(max(0.0, $totalPrice - $netPaid), 2);
        if ($grossPaid > 0 && $netPaid <= 0.005 && $grossRefunded > 0) {
            $payStatus = 'Refunded';
        } elseif ($totalPrice > 0 && $balanceDue <= 0.005) {
            $payStatus = 'Paid';
        } elseif ($netPaid > 0.005) {
            $payStatus = 'Partial';
        } else {
            $payStatus = 'Unpaid';
        }
        $bRow['payments']       = $pRows;
        $bRow['amount_paid']    = $netPaid;
        $bRow['balance_due']    = $balanceDue;
        $bRow['payment_status'] = $payStatus;
    }
    unset($bRow);

    $collectedRow = $pdo->query("
        SELECT COALESCE(SUM(CASE WHEN p.entry_type = 'Payment' THEN p.amount ELSE -p.amount END), 0) AS collected
        FROM payments p
        INNER JOIN bookings b ON b.id = p.booking_id
        WHERE b.status != 'Cancelled'
    ")->fetch();
    $collectedRevenue = round(max(0.0, (float) ($collectedRow['collected'] ?? 0)), 2);
    $outstandingBalance = round(max(0.0, (float) ($kpiRow['gross_revenue'] ?? 0) - $collectedRevenue), 2);

    // 8. Date-Range Maintenance Blocks (`suite_blocks`)
    $blocksStmt = $pdo->query("
        SELECT sb.id, sb.suite_code, sb.start_date, sb.end_date, sb.reason, sb.created_at,
               COALESCE(s.name, sb.suite_code) AS suite_name,
               COALESCE(a.full_name, 'Staff') AS created_by
        FROM suite_blocks sb
        LEFT JOIN suites s ON s.suite_code = sb.suite_code
        LEFT JOIN admin_users a ON a.id = sb.admin_id
        ORDER BY sb.start_date ASC, sb.id DESC
    ");
    $suiteBlocks = $blocksStmt->fetchAll();

    return [
        'ok'               => true,
        'authenticated'    => true,
        'csrf_token'       => ensureCsrfToken(),
        'admin'            => $admin,
        'server_date'      => $businessDate,
        'kpis'             => [
            'gross_revenue'       => (float) ($kpiRow['gross_revenue'] ?? 0),
            'collected_revenue'   => $collectedRevenue,
            'outstanding_balance' => $outstandingBalance,
            'active_bookings'     => (int) ($kpiRow['active_bookings'] ?? 0),
            'occupied_suites'     => $occupiedSuites,
            'total_suites'        => $totalSuites,
            'occupancy_rate'      => $occupancyRate,
            'pending_requests'    => (int) ($kpiRow['pending_requests'] ?? 0),
            'status_counts'       => [
                'All'         => (int) ($kpiRow['total_bookings'] ?? 0),
                'Confirmed'   => (int) ($kpiRow['confirmed_count'] ?? 0),
                'Checked-In'  => (int) ($kpiRow['checked_in_count'] ?? 0),
                'Checked-Out' => (int) ($kpiRow['checked_out_count'] ?? 0),
                'Pending'     => (int) ($kpiRow['pending_requests'] ?? 0),
                'Cancelled'   => (int) ($kpiRow['cancelled_count'] ?? 0),
            ],
        ],
        'today_arrivals'   => $todayArrivals,
        'today_departures' => $todayDepartures,
        'bookings'         => $bookings,
        'suites'           => $suites,
        'suite_blocks'     => $suiteBlocks,
        'guests'           => $guests,
        'logs'             => $logs,
    ];
}

function fetchPortalAfterWrite(PDO $pdo, array $admin, array $query): array
{
    try {
        return fetchPortalState($pdo, $admin, $query);
    } catch (Throwable $e) {
        error_log('Mostar staff portal refresh failed: ' . get_class($e));
        return [
            'ok' => true,
            'authenticated' => true,
            'admin' => $admin,
            'csrf_token' => ensureCsrfToken(),
            'state_refresh_failed' => true,
        ];
    }
}

try {
    $pdo = getDatabaseConnection();
    ensureAdminSchema($pdo);

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $body   = $method === 'GET' ? [] : getRequestPayload();
    $action = trim((string) ($_GET['action'] ?? $body['action'] ?? 'session'));

    // Public session probe (returns CSRF token + current authentication state)
    if ($action === 'session') {
        $admin = getAuthenticatedAdmin($pdo);
        respondJson(200, [
            'ok'            => true,
            'authenticated' => $admin !== null,
            'csrf_token'    => ensureCsrfToken(),
            'admin'         => $admin,
        ]);
    }

    // Login endpoint
    if ($action === 'login') {
        if ($method !== 'POST') {
            respondJson(405, ['ok' => false, 'error' => 'Method not allowed. Use POST.']);
        }

        verifyCsrfToken($body);

        $username = trim((string) ($body['username'] ?? ''));
        $password = (string) ($body['password'] ?? '');

        if ($username === '' || $password === '') {
            respondJson(422, ['ok' => false, 'error' => 'Username and password are required.']);
        }

        $userStmt = $pdo->prepare('SELECT id, username, password_hash, full_name, role FROM admin_users WHERE username = :u LIMIT 1');
        $userStmt->execute([':u' => $username]);
        $user = $userStmt->fetch();

        if (!$user || !password_verify($password, (string) $user['password_hash'])) {
            respondJson(401, ['ok' => false, 'error' => 'Invalid administrator credentials.']);
        }

        if (!session_regenerate_id(true)) {
            throw new RuntimeException('Could not rotate the staff session.');
        }
        $expiresAt = time() + ADMIN_SESSION_MAX_AGE;
        $_SESSION['admin_id'] = (int) $user['id'];
        $_SESSION['admin_expires_at'] = $expiresAt;
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        if (($body['remember'] ?? false) === true) {
            setcookie(session_name(), session_id(), $adminCookieOptions + ['expires' => $expiresAt]);
        }

        $admin = [
            'id'        => (int) $user['id'],
            'username'  => (string) $user['username'],
            'full_name' => (string) $user['full_name'],
            'role'      => (string) $user['role'],
        ];

        insertAuditLog(
            $pdo,
            'AUTH-' . strtoupper($admin['username']),
            'Admin Sign-In',
            sprintf('%s (%s) signed in to Operations Portal.', $admin['full_name'], $admin['role'])
        );

        $state = fetchPortalAfterWrite($pdo, $admin, []);
        $state['message'] = 'Welcome back, ' . $admin['full_name'] . '.';
        respondJson(200, $state);
    }

    // Logout endpoint
    if ($action === 'logout') {
        if ($method !== 'POST') {
            respondJson(405, ['ok' => false, 'error' => 'Method not allowed. Use POST.']);
        }
        verifyCsrfToken($body);

        $admin = getAuthenticatedAdmin($pdo);
        if ($admin) {
            insertAuditLog(
                $pdo,
                'AUTH-' . strtoupper($admin['username']),
                'Admin Sign-Out',
                sprintf('%s signed out of Operations Portal.', $admin['full_name'])
            );
        }

        unset($_SESSION['admin_id'], $_SESSION['admin_expires_at']);
        if (!session_regenerate_id(true)) {
            throw new RuntimeException('Could not rotate the staff session.');
        }
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        respondJson(200, [
            'ok'            => true,
            'authenticated' => false,
            'csrf_token'    => $_SESSION['csrf_token'],
            'message'       => 'Signed out successfully.',
        ]);
    }

    // All subsequent actions require authenticated $_SESSION['admin_id']
    $admin = requireAdminAuth($pdo);

    if ($method === 'GET' && in_array($action, ['dashboard', 'state', 'list'], true)) {
        respondJson(200, fetchPortalState($pdo, $admin, $_GET));
    }

    // Action: Export Filtered Reservations & Payment Balances to CSV (OWASP formula-injection safe)
    if ($method === 'GET' && $action === 'export_csv') {
        $portalState = fetchPortalState($pdo, $admin, $_GET);
        $csvEscape = static function ($value): string {
            $str = (string) $value;
            if ($str !== '' && preg_match('/^[=+\-@\t\r]/', $str) === 1) {
                $str = "'" . $str;
            }
            return $str;
        };

        $filename = 'noche-viva-bookings-' . date('Y-m-d') . '.csv';
        header('Content-Type: text/csv; charset=UTF-8');
        header('Content-Disposition: attachment; filename="' . $filename . '"');
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: no-store, no-cache, must-revalidate');

        $out = fopen('php://output', 'wb');
        fwrite($out, "\xEF\xBB\xBF");
        fputcsv($out, [
            'Booking Ref',
            'Guest Name',
            'Email',
            'Phone',
            'Suites',
            'Check-In',
            'Check-Out',
            'Nights',
            'Guests',
            'Status',
            'Total Price (EUR)',
            'Amount Paid (EUR)',
            'Balance Due (EUR)',
            'Payment Status',
            'Created At',
        ]);

        foreach ($portalState['bookings'] as $b) {
            fputcsv($out, [
                $csvEscape($b['booking_ref'] ?? ''),
                $csvEscape($b['guest_name'] ?? ''),
                $csvEscape($b['guest_email'] ?? ''),
                $csvEscape($b['guest_phone'] ?? ''),
                $csvEscape($b['suite_name'] ?? ''),
                $csvEscape($b['check_in'] ?? ''),
                $csvEscape($b['check_out'] ?? ''),
                (int) ($b['total_nights'] ?? 1),
                (int) ($b['total_guests'] ?? 1),
                $csvEscape($b['status'] ?? ''),
                number_format((float) ($b['total_price'] ?? 0), 2, '.', ''),
                number_format((float) ($b['amount_paid'] ?? 0), 2, '.', ''),
                number_format((float) ($b['balance_due'] ?? 0), 2, '.', ''),
                $csvEscape($b['payment_status'] ?? 'Unpaid'),
                $csvEscape($b['created_at'] ?? ''),
            ]);
        }
        fclose($out);
        exit;
    }

    // All state-mutating operations must use POST and pass CSRF validation
    if ($method !== 'POST') {
        respondJson(405, ['ok' => false, 'error' => 'State mutations require HTTP POST.']);
    }
    verifyCsrfToken($body);

    // Action: Create Walk-In / New Reservation (Multi-Suite + Extra Bedding aware)
    if ($action === 'create_booking') {
        $parsed     = validateAdminBookingInput($body);
        $bookingRef = generateBookingRef($pdo);
        $allowMaint = !empty($body['override_maintenance']);

        $pdo->beginTransaction();
        $locked = lockAndPriceAdminSuitesInTransaction($pdo, $parsed, 0, !$allowMaint);
        $guestId = upsertGuest($pdo, $parsed['guest_name'], $parsed['guest_email'], $parsed['guest_phone']);

        $insertStmt = $pdo->prepare(
            'INSERT INTO bookings
                (booking_ref, guest_id, check_in, check_out, check_in_time, check_out_time, total_nights, total_guests, total_price, status, special_requests)
             VALUES
                (:booking_ref, :guest_id, :check_in, :check_out, :check_in_time, :check_out_time, :total_nights, :total_guests, :total_price, :status, :special_requests)'
        );
        $insertStmt->execute([
            ':booking_ref'      => $bookingRef,
            ':guest_id'         => $guestId,
            ':check_in'         => $parsed['check_in'],
            ':check_out'        => $parsed['check_out'],
            ':check_in_time'    => '03:00 PM',
            ':check_out_time'   => '11:00 AM',
            ':total_nights'     => $parsed['nights'],
            ':total_guests'     => $locked['total_guests'],
            ':total_price'      => $locked['total_price'],
            ':status'           => $parsed['status'],
            ':special_requests' => $parsed['special_requests'],
        ]);
        $newBookingId = (int) $pdo->lastInsertId();

        $itemStmt = $pdo->prepare(
            'INSERT INTO booking_items
                (booking_id, suite_code, guests_allocated, extra_guests, extra_bedding_fee, nightly_rate, subtotal)
             VALUES
                (:booking_id, :suite_code, :guests_allocated, :extra_guests, :extra_bedding_fee, :nightly_rate, :subtotal)'
        );
        foreach ($locked['items'] as $it) {
            $itemStmt->execute([
                ':booking_id'        => $newBookingId,
                ':suite_code'        => $it['suite_code'],
                ':guests_allocated'  => $it['guests_allocated'],
                ':extra_guests'      => $it['extra_guests'],
                ':extra_bedding_fee' => $it['extra_bedding_fee'],
                ':nightly_rate'      => $it['nightly_rate'],
                ':subtotal'          => $it['subtotal'],
            ]);
        }

        $suiteBreakdown = implode(' + ', array_map(
            static fn(array $i): string => sprintf('%s [%dg]', $i['suite_name'], $i['guests_allocated']),
            $locked['items']
        ));
        insertAuditLog(
            $pdo,
            $bookingRef,
            'Walk-In Created',
            sprintf(
                'Created %s booking for %s in %s (%s to %s, %d nights, %d guests, €%.2f).',
                $parsed['status'],
                $parsed['guest_name'],
                $suiteBreakdown,
                $parsed['check_in'],
                $parsed['check_out'],
                $parsed['nights'],
                $locked['total_guests'],
                $locked['total_price']
            ),
            $newBookingId,
            (int) $admin['id']
        );
        $pdo->commit();

        $state                = fetchPortalAfterWrite($pdo, $admin, $_GET);
        $state['booking_ref'] = $bookingRef;
        $state['message']     = sprintf('Reservation %s created for %s.', $bookingRef, $parsed['guest_name']);
        respondJson(201, $state);
    }

    // Action: Edit Reservation Drawer (Multi-Suite + Extra Bedding aware)
    if ($action === 'update_booking') {
        $bookingId = (int) ($body['id'] ?? 0);
        if ($bookingId <= 0) {
            respondJson(422, ['ok' => false, 'error' => 'Valid reservation ID is required.']);
        }

        $parsed = validateAdminBookingInput($body);
        $pdo->beginTransaction();
        $locked = lockAndPriceAdminSuitesInTransaction($pdo, $parsed, $bookingId, false);

        $existingStmt = $pdo->prepare(
            'SELECT b.booking_ref, g.full_name AS guest_name, g.phone AS guest_phone, b.check_in, b.check_out,
                    b.total_guests, b.status, b.total_price
             FROM bookings b
             INNER JOIN guests g ON g.id = b.guest_id
             WHERE b.id = :id
             FOR UPDATE'
        );
        $existingStmt->execute([':id' => $bookingId]);
        $existing = $existingStmt->fetch();

        if (!$existing) {
            $pdo->rollBack();
            respondJson(404, ['ok' => false, 'error' => 'Reservation record not found.']);
        }

        $existingItemsStmt = $pdo->prepare(
            'SELECT bi.suite_code, bi.guests_allocated, s.name AS suite_name
             FROM booking_items bi
             LEFT JOIN suites s ON s.suite_code = bi.suite_code
             WHERE bi.booking_id = :id
             ORDER BY bi.id ASC'
        );
        $existingItemsStmt->execute([':id' => $bookingId]);
        $existingItems = $existingItemsStmt->fetchAll();
        $oldSuiteLabel = count($existingItems) > 0
            ? implode(' + ', array_map(static fn(array $r): string => sprintf('%s [%dg]', $r['suite_name'] ?? $r['suite_code'], (int) $r['guests_allocated']), $existingItems))
            : 'Heritage Suite';

        $newSuiteLabel = implode(' + ', array_map(
            static fn(array $i): string => sprintf('%s [%dg]', $i['suite_name'], $i['guests_allocated']),
            $locked['items']
        ));

        $changes = [];
        if ($existing['guest_name'] !== $parsed['guest_name']) {
            $changes[] = sprintf('guest "%s" -> "%s"', $existing['guest_name'], $parsed['guest_name']);
        }
        if (($existing['guest_phone'] ?? '') !== $parsed['guest_phone']) {
            $changes[] = sprintf('phone "%s" -> "%s"', (string) ($existing['guest_phone'] ?? ''), $parsed['guest_phone']);
        }
        if ($oldSuiteLabel !== $newSuiteLabel) {
            $changes[] = sprintf('suites %s -> %s', $oldSuiteLabel, $newSuiteLabel);
        }
        if ($existing['check_in'] !== $parsed['check_in'] || $existing['check_out'] !== $parsed['check_out']) {
            $changes[] = sprintf('dates %s..%s -> %s..%s', $existing['check_in'], $existing['check_out'], $parsed['check_in'], $parsed['check_out']);
        }
        if ((int) $existing['total_guests'] !== $locked['total_guests']) {
            $changes[] = sprintf('guests %d -> %d', (int) $existing['total_guests'], $locked['total_guests']);
        }
        if ($existing['status'] !== $parsed['status']) {
            $changes[] = sprintf('status %s -> %s', $existing['status'], $parsed['status']);
        }
        if ((float) $existing['total_price'] !== $locked['total_price']) {
            $changes[] = sprintf('folio €%.2f -> €%.2f', (float) $existing['total_price'], $locked['total_price']);
        }
        $changeSummary = count($changes) > 0 ? implode(', ', $changes) : 'Updated special requests / metadata';

        $guestId = upsertGuest($pdo, $parsed['guest_name'], $parsed['guest_email'], $parsed['guest_phone']);

        $updateStmt = $pdo->prepare(
            'UPDATE bookings
             SET guest_id         = :guest_id,
                 check_in         = :check_in,
                 check_out        = :check_out,
                 total_nights     = :total_nights,
                 total_guests     = :total_guests,
                 total_price      = :total_price,
                 status           = :status,
                 special_requests = :special_requests
             WHERE id = :id'
        );
        $updateStmt->execute([
            ':guest_id'         => $guestId,
            ':check_in'         => $parsed['check_in'],
            ':check_out'        => $parsed['check_out'],
            ':total_nights'     => $parsed['nights'],
            ':total_guests'     => $locked['total_guests'],
            ':total_price'      => $locked['total_price'],
            ':status'           => $parsed['status'],
            ':special_requests' => $parsed['special_requests'],
            ':id'               => $bookingId,
        ]);

        $pdo->prepare('DELETE FROM booking_items WHERE booking_id = :id')->execute([':id' => $bookingId]);
        $itemStmt = $pdo->prepare(
            'INSERT INTO booking_items
                (booking_id, suite_code, guests_allocated, extra_guests, extra_bedding_fee, nightly_rate, subtotal)
             VALUES
                (:booking_id, :suite_code, :guests_allocated, :extra_guests, :extra_bedding_fee, :nightly_rate, :subtotal)'
        );
        foreach ($locked['items'] as $it) {
            $itemStmt->execute([
                ':booking_id'        => $bookingId,
                ':suite_code'        => $it['suite_code'],
                ':guests_allocated'  => $it['guests_allocated'],
                ':extra_guests'      => $it['extra_guests'],
                ':extra_bedding_fee' => $it['extra_bedding_fee'],
                ':nightly_rate'      => $it['nightly_rate'],
                ':subtotal'          => $it['subtotal'],
            ]);
        }

        insertAuditLog(
            $pdo,
            (string) $existing['booking_ref'],
            'Reservation Edited',
            sprintf('Modified reservation for %s: %s.', $parsed['guest_name'], $changeSummary),
            $bookingId,
            (int) $admin['id']
        );
        $pdo->commit();

        $state            = fetchPortalAfterWrite($pdo, $admin, $_GET);
        $state['message'] = sprintf('Reservation %s updated.', $existing['booking_ref']);
        respondJson(200, $state);
    }

    // Action: 1-Click Status Transition (Check-In / Check-Out / Confirm / Cancel)
    if ($action === 'update_status') {
        $bookingId = (int) ($body['id'] ?? 0);
        $newStatus = trim((string) ($body['status'] ?? ''));

        $allowedStatuses = ['Confirmed', 'Checked-In', 'Checked-Out', 'Pending', 'Cancelled'];
        if ($bookingId <= 0 || !in_array($newStatus, $allowedStatuses, true)) {
            respondJson(422, ['ok' => false, 'error' => 'Valid reservation ID and target status are required.']);
        }

        $pdo->beginTransaction();
        $rowSql = 'SELECT b.booking_ref, g.full_name AS guest_name, b.status, b.check_in, b.check_out FROM bookings b INNER JOIN guests g ON g.id = b.guest_id WHERE b.id = :id';
        $holdsInventory = statusHoldsInventory($newStatus);
        if ($holdsInventory) {
            $snapshotStmt = $pdo->prepare($rowSql);
            $snapshotStmt->execute([':id' => $bookingId]);
            $snapshot = $snapshotStmt->fetch();
            if (!$snapshot) {
                $pdo->rollBack();
                respondJson(404, ['ok' => false, 'error' => 'Reservation not found.']);
            }
            $suiteCodes = loadAdminBookingSuiteCodes($pdo, $bookingId);
            lockAdminSuitesInTransaction($pdo, $suiteCodes);
        }

        $rowStmt = $pdo->prepare($rowSql . ' FOR UPDATE');
        $rowStmt->execute([':id' => $bookingId]);
        $booking = $rowStmt->fetch();

        if (!$booking) {
            $pdo->rollBack();
            respondJson(404, ['ok' => false, 'error' => 'Reservation not found.']);
        }

        $oldStatus = (string) $booking['status'];
        if ($holdsInventory) {
            $currentCodes = loadAdminBookingSuiteCodes($pdo, $bookingId, '', true);
            if ($currentCodes !== $suiteCodes) {
                $pdo->rollBack();
                respondJson(409, ['ok' => false, 'error' => 'The assigned suites changed. Refresh the reservation and try again.']);
            }
            if (!statusHoldsInventory($oldStatus)) {
                rejectAdminBookingConflict($pdo, $suiteCodes, $booking['check_in'], $booking['check_out'], $bookingId);
            }
        }

        $updStmt = $pdo->prepare('UPDATE bookings SET status = :status WHERE id = :id');
        $updStmt->execute([
            ':status' => $newStatus,
            ':id'     => $bookingId,
        ]);

        $suiteNamesStmt = $pdo->prepare('SELECT s.name FROM booking_items bi INNER JOIN suites s ON s.suite_code = bi.suite_code WHERE bi.booking_id = :id ORDER BY bi.id ASC');
        $suiteNamesStmt->execute([':id' => $bookingId]);
        $suiteNamesList = $suiteNamesStmt->fetchAll(PDO::FETCH_COLUMN);
        $suiteName = count($suiteNamesList) > 0 ? implode(' + ', $suiteNamesList) : 'Heritage Suite';
        insertAuditLog(
            $pdo,
            (string) $booking['booking_ref'],
            'Status -> ' . $newStatus,
            sprintf(
                'Status transitioned from %s to %s for %s (%s).',
                $oldStatus,
                $newStatus,
                $booking['guest_name'],
                $suiteName
            ),
            $bookingId,
            (int) $admin['id']
        );
        $pdo->commit();

        $state            = fetchPortalAfterWrite($pdo, $admin, $_GET);
        $state['message'] = sprintf('%s marked as %s.', $booking['booking_ref'], $newStatus);
        respondJson(200, $state);
    }

    // Action: Delete Reservation
    if ($action === 'delete_booking') {
        $bookingId = (int) ($body['id'] ?? 0);
        if ($bookingId <= 0) {
            respondJson(422, ['ok' => false, 'error' => 'Valid reservation ID is required.']);
        }

        $pdo->beginTransaction();
        $rowStmt = $pdo->prepare('SELECT b.id, b.booking_ref, g.full_name AS guest_name, b.total_price FROM bookings b INNER JOIN guests g ON g.id = b.guest_id WHERE b.id = :id FOR UPDATE');
        $rowStmt->execute([':id' => $bookingId]);
        $booking = $rowStmt->fetch();

        if (!$booking) {
            $pdo->rollBack();
            respondJson(404, ['ok' => false, 'error' => 'Reservation not found.']);
        }

        $delStmt = $pdo->prepare('DELETE FROM bookings WHERE id = :id');
        $delStmt->execute([':id' => $bookingId]);

        insertAuditLog(
            $pdo,
            (string) $booking['booking_ref'],
            'Reservation Deleted',
            sprintf('Permanently removed booking %s for %s (€%.2f).', $booking['booking_ref'], $booking['guest_name'], (float) $booking['total_price']),
            null,
            (int) $admin['id']
        );
        $pdo->commit();

        $state            = fetchPortalAfterWrite($pdo, $admin, $_GET);
        $state['message'] = sprintf('Reservation %s deleted.', $booking['booking_ref']);
        respondJson(200, $state);
    }

    // Action: Create New Suite in Suites & Rates
    if ($action === 'create_suite') {
        $name        = trim(strip_tags((string) ($body['name'] ?? '')));
        $rawCode     = trim((string) ($body['suite_code'] ?? ''));
        $wing        = trim(strip_tags((string) ($body['wing'] ?? 'Old Quarter')));
        $description = trim(strip_tags((string) ($body['description'] ?? '')));
        $nightlyRate = isset($body['nightly_rate']) ? round((float) $body['nightly_rate'], 2) : 0.0;
        $maxGuests   = isset($body['max_guests']) ? (int) $body['max_guests'] : 4;
        $amenities   = trim(strip_tags((string) ($body['amenities'] ?? '')));
        $photoUrl    = trim((string) ($body['photo_url'] ?? 'assets/suites/malecon_terrace.jpg'));
        $pinIconUrl  = trim((string) ($body['pin_icon_url'] ?? 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png'));
        $isAvailable = isset($body['is_available']) ? ((int) $body['is_available'] === 1 ? 1 : 0) : 1;

        if ($name === '' || mb_strlen($name) < 2 || mb_strlen($name) > 120) {
            respondJson(422, ['ok' => false, 'error' => 'Suite name must be between 2 and 120 characters.']);
        }

        if ($rawCode === '') {
            $slug = strtolower(preg_replace('/[^a-z0-9]+/i', '-', $name) ?? '');
            $suiteCode = trim($slug, '-');
        } else {
            $suiteCode = strtolower(trim(preg_replace('/[^a-z0-9-]+/i', '-', $rawCode) ?? '', '-'));
        }
        $suiteCode = mb_substr($suiteCode, 0, 40);

        if ($suiteCode === '' || !preg_match('/^[a-z0-9][a-z0-9-]{1,39}$/', $suiteCode)) {
            respondJson(422, ['ok' => false, 'error' => 'Suite code must be 2–40 lowercase letters, numbers, or hyphens.']);
        }

        if ($wing === '') {
            $wing = 'Old Quarter';
        }
        $wing = mb_substr($wing, 0, 40);

        if ($description === '' || mb_strlen($description) < 5 || mb_strlen($description) > 255) {
            respondJson(422, ['ok' => false, 'error' => 'Suite description must be between 5 and 255 characters.']);
        }

        if ($nightlyRate < 50 || $nightlyRate > 5000) {
            respondJson(422, ['ok' => false, 'error' => 'Nightly rate must be between €50.00 and €5,000.00.']);
        }

        if ($maxGuests < 1 || $maxGuests > 16) {
            respondJson(422, ['ok' => false, 'error' => 'Standard max guests must be between 1 and 16.']);
        }

        if ($amenities === '') {
            $amenities = 'Candlelit Colonial Balcony,Artisan Cuban Breakfast,Restored Mahogany Interior,Night Concierge';
        }
        $amenities = mb_substr($amenities, 0, 500);

        if ($photoUrl === '' || (!preg_match('/^assets\/[a-zA-Z0-9_\/\.-]+$/', $photoUrl) && !filter_var($photoUrl, FILTER_VALIDATE_URL))) {
            $photoUrl = 'assets/suites/malecon_terrace.jpg';
        }
        if ($pinIconUrl === '' || !filter_var($pinIconUrl, FILTER_VALIDATE_URL)) {
            $pinIconUrl = 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png';
        }

        if (isOriginalSuite($suiteCode)) {
            respondJson(409, ['ok' => false, 'error' => "Suite code \"{$suiteCode}\" is reserved for the original suite."]);
        }

        $pdo->beginTransaction();
        $insSuite = $pdo->prepare(
            'INSERT INTO suites
                (suite_code, kicker, name, description, nightly_rate, pin_icon_url, max_guests, is_active, is_available)
             VALUES
                (:suite_code, :kicker, :name, :description, :nightly_rate, :pin_icon_url, :max_guests, 1, :is_available)'
        );
        try {
            $insSuite->execute([
                ':suite_code'   => $suiteCode,
                ':kicker'       => $wing,
                ':name'         => $name,
                ':description'  => $description,
                ':nightly_rate' => $nightlyRate,
                ':pin_icon_url' => $pinIconUrl,
                ':max_guests'   => $maxGuests,
                ':is_available' => $isAvailable,
            ]);
        } catch (PDOException $e) {
            if ((int) ($e->errorInfo[1] ?? 0) !== 1062) {
                throw $e;
            }
            $pdo->rollBack();
            respondJson(409, ['ok' => false, 'error' => "A suite with code \"{$suiteCode}\" already exists."]);
        }
        $suiteId = (int) $pdo->lastInsertId();

        $amenityItems = array_values(array_filter(array_map('trim', explode(',', $amenities))));
        if (count($amenityItems) > 0) {
            $insAmenity = $pdo->prepare('INSERT IGNORE INTO suite_amenities (suite_id, amenity, sort_order) VALUES (?, ?, ?)');
            foreach ($amenityItems as $idx => $item) {
                $insAmenity->execute([$suiteId, mb_substr($item, 0, 120), $idx + 1]);
            }
        }
        if ($photoUrl !== '') {
            $pdo->prepare('INSERT INTO suite_images (suite_id, image_url, sort_order) VALUES (?, ?, 1)')->execute([$suiteId, mb_substr($photoUrl, 0, 500)]);
        }

        // The insert holds the unique suite code lock. Read any committed deletion before publishing a replacement.
        $retiredStmt = $pdo->prepare("SELECT 1 FROM booking_logs WHERE booking_ref = :code AND action = 'Suite Deleted' LIMIT 1");
        $retiredStmt->execute([':code' => strtoupper($suiteCode)]);
        if ($retiredStmt->fetchColumn()) {
            $pdo->rollBack();
            respondJson(409, [
                'ok' => false,
                'code' => 'suite_code_retired',
                'error' => "Suite code \"{$suiteCode}\" belongs to a deleted suite. Choose a different code.",
            ]);
        }

        insertAuditLog(
            $pdo,
            strtoupper($suiteCode),
            'Suite Created',
            sprintf('Added suite %s (%s) at €%.2f/nt, Max %d guests. Suite ID %d.', $name, $suiteCode, $nightlyRate, $maxGuests, $suiteId),
            null,
            (int) $admin['id']
        );
        $pdo->commit();

        $state                       = fetchPortalAfterWrite($pdo, $admin, $_GET);
        $state['created_suite_code'] = $suiteCode;
        $state['message']            = sprintf('Suite "%s" added (€%.2f/nt · Max %d guests).', $name, $nightlyRate, $maxGuests);
        respondJson(201, $state);
    }

    if ($action === 'delete_suite') {
        $requestedId = $body['id'] ?? null;
        $suiteId = (is_int($requestedId) || is_string($requestedId))
            ? filter_var($requestedId, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 4294967295]])
            : false;
        if ($suiteId === false) {
            respondJson(422, ['ok' => false, 'error' => 'Valid suite ID is required.']);
        }

        $codeStmt = $pdo->prepare('SELECT suite_code FROM suites WHERE id = :id');
        $codeStmt->execute([':id' => $suiteId]);
        $suiteCode = $codeStmt->fetchColumn();
        $codeStmt->closeCursor();
        if ($suiteCode === false) {
            respondJson(404, ['ok' => false, 'code' => 'suite_not_found', 'error' => 'Suite no longer exists.']);
        }

        // Lock the same unique suite-code entry as guest and staff reservation writes, then confirm its ID.
        $pdo->beginTransaction();
        $lockStmt = $pdo->prepare(
            'SELECT id, suite_code, name, UNIX_TIMESTAMP(created_at) AS created_timestamp
             FROM suites WHERE suite_code = :code FOR UPDATE'
        );
        $lockStmt->execute([':code' => $suiteCode]);
        $suite = $lockStmt->fetch();
        $lockStmt->closeCursor();
        if (!$suite || (int) $suite['id'] !== $suiteId) {
            $pdo->rollBack();
            respondJson(404, ['ok' => false, 'code' => 'suite_not_found', 'error' => 'Suite no longer exists.']);
        }

        if (isOriginalSuite($suiteCode)) {
            $pdo->rollBack();
            respondJson(409, ['ok' => false, 'code' => 'suite_protected', 'error' => 'The original hotel suites are protected from deletion.']);
        }

        $creationStmt = $pdo->prepare("
            SELECT booking_ref, action, details, UNIX_TIMESTAMP(created_at) AS created_timestamp
            FROM booking_logs WHERE booking_ref = :code AND action = 'Suite Created'
        ");
        $creationStmt->execute([':code' => strtoupper($suiteCode)]);
        if (!suiteWasStaffCreated($suite, $creationStmt->fetchAll())) {
            $pdo->rollBack();
            respondJson(409, [
                'ok' => false,
                'code' => 'suite_protected',
                'error' => 'Only suites with a verified staff creation record can be deleted.',
            ]);
        }

        // The snapshot started after taking the suite lock, so prior reservation writes are visible.
        $reservationCount = countSuiteReservations($pdo, $suiteCode);
        if ($reservationCount > 0) {
            $pdo->rollBack();
            respondSuiteHasReservations($suite, $reservationCount);
        }

        $deleteStmt = $pdo->prepare('DELETE FROM suites WHERE id = :id');
        try {
            $deleteStmt->execute([':id' => $suiteId]);
        } catch (PDOException $e) {
            if ((int) ($e->errorInfo[1] ?? 0) !== 1451) {
                throw $e;
            }
            $pdo->rollBack();
            $reservationCount = countSuiteReservations($pdo, $suiteCode);
            if ($reservationCount > 0) {
                respondSuiteHasReservations($suite, $reservationCount);
            }
            respondJson(409, ['ok' => false, 'code' => 'suite_in_use', 'error' => 'A record still references this suite. Refresh the suite and try again.']);
        }

        insertAuditLog(
            $pdo,
            strtoupper($suiteCode),
            'Suite Deleted',
            sprintf(
                'Permanently deleted suite %s (%s), ID %d, by %s (%s).',
                $suite['name'],
                $suiteCode,
                $suiteId,
                $admin['full_name'],
                $admin['username']
            ),
            null,
            (int) $admin['id']
        );
        $pdo->commit();

        $state = fetchPortalAfterWrite($pdo, $admin, $_GET);
        $state['deleted_suite_code'] = $suiteCode;
        $state['message'] = sprintf('Suite "%s" permanently deleted.', $suite['name']);
        respondJson(200, $state);
    }

    // Action: Update Suite Rate & Maintenance Availability
    if ($action === 'update_suite') {
        $suiteCode   = trim((string) ($body['suite_code'] ?? ''));
        $nightlyRate = $body['nightly_rate'] ?? null;
        $isAvailable = $body['is_available'] ?? null;

        if ($suiteCode === '') {
            respondJson(422, ['ok' => false, 'error' => 'Suite code is required.']);
        }
        if ($nightlyRate === null && $isAvailable === null) {
            respondJson(422, ['ok' => false, 'error' => 'Provide a nightly rate or an availability setting.']);
        }
        if ($nightlyRate !== null) {
            if (!is_numeric($nightlyRate) || !is_finite((float) $nightlyRate)) {
                respondJson(422, ['ok' => false, 'error' => 'Enter a valid nightly rate.']);
            }
            $nightlyRate = round((float) $nightlyRate, 2);
            if ($nightlyRate < 50 || $nightlyRate > 5000) {
                respondJson(422, ['ok' => false, 'error' => 'Nightly rate must be between €50.00 and €5,000.00.']);
            }
        }
        if ($isAvailable !== null && !in_array($isAvailable, [0, 1, '0', '1'], true)) {
            respondJson(422, ['ok' => false, 'error' => 'Provide a valid availability setting.']);
        }

        $pdo->beginTransaction();
        $suiteStmt = $pdo->prepare('SELECT name, kicker, nightly_rate, is_available FROM suites WHERE suite_code = :code FOR UPDATE');
        $suiteStmt->execute([':code' => $suiteCode]);
        $suite = $suiteStmt->fetch();

        if (!$suite) {
            $pdo->rollBack();
            respondJson(404, ['ok' => false, 'error' => 'Heritage suite not found.']);
        }

        $newRate   = $nightlyRate ?? (float) $suite['nightly_rate'];
        $newAvail  = (int) ($isAvailable ?? $suite['is_available']);

        $updSuite = $pdo->prepare(
            'UPDATE suites
             SET nightly_rate = :rate,
                 is_available = :avail
             WHERE suite_code = :code'
        );
        $updSuite->execute([
            ':rate'  => $newRate,
            ':avail' => $newAvail,
            ':code'  => $suiteCode,
        ]);

        $logChanges = [];
        if ((float) $suite['nightly_rate'] !== $newRate) {
            $logChanges[] = sprintf('rate €%.2f -> €%.2f/nt', (float) $suite['nightly_rate'], $newRate);
        }
        if ((int) $suite['is_available'] !== $newAvail) {
            $logChanges[] = sprintf('availability -> %s', $newAvail === 1 ? 'Available' : 'Under Maintenance');
        }
        $logDetails = count($logChanges) > 0
            ? sprintf('%s (%s): %s.', $suite['name'], $suiteCode, implode(', ', $logChanges))
            : sprintf('%s settings verified (€%.2f/nt).', $suite['name'], $newRate);

        insertAuditLog(
            $pdo,
            strtoupper($suiteCode),
            'Suite Rate / Status',
            $logDetails,
            null,
            (int) $admin['id']
        );
        $pdo->commit();

        $state            = fetchPortalAfterWrite($pdo, $admin, $_GET);
        $state['message'] = sprintf('%s updated (€%.2f/nt · %s).', $suite['name'], $newRate, $newAvail === 1 ? 'Available' : 'Maintenance');
        respondJson(200, $state);
    }

    // Action: Record Payment or Refund Entry (3NF `payments` ledger with FOR UPDATE balance lock)
    if ($action === 'record_payment') {
        $bookingId = (int) ($body['booking_id'] ?? 0);
        $entryType = trim((string) ($body['entry_type'] ?? 'Payment'));
        $methodVal = trim((string) ($body['method'] ?? 'Card'));
        $amountRaw = $body['amount'] ?? null;
        $refNo     = mb_substr(trim((string) ($body['reference_no'] ?? '')), 0, 80);
        $notes     = mb_substr(trim((string) ($body['notes'] ?? '')), 0, 255);

        if ($bookingId <= 0) {
            respondJson(422, ['ok' => false, 'error' => 'Valid booking ID is required.']);
        }
        if (!in_array($entryType, ['Payment', 'Refund'], true)) {
            respondJson(422, ['ok' => false, 'error' => 'Entry type must be Payment or Refund.']);
        }
        if (!in_array($methodVal, ['Cash', 'Card', 'Bank Transfer', 'Online'], true)) {
            respondJson(422, ['ok' => false, 'error' => 'Choose a valid payment method.']);
        }
        if (!is_numeric($amountRaw) || !is_finite((float) $amountRaw)) {
            respondJson(422, ['ok' => false, 'error' => 'Enter a valid payment amount.']);
        }
        $amount = round((float) $amountRaw, 2);
        if ($amount <= 0 || $amount > 100000) {
            respondJson(422, ['ok' => false, 'error' => 'Amount must be greater than €0.00.']);
        }

        $pdo->beginTransaction();
        $bStmt = $pdo->prepare('SELECT id, booking_ref, total_price, status FROM bookings WHERE id = :id FOR UPDATE');
        $bStmt->execute([':id' => $bookingId]);
        $booking = $bStmt->fetch();
        if (!$booking) {
            $pdo->rollBack();
            respondJson(404, ['ok' => false, 'error' => 'Reservation not found.']);
        }

        $sumStmt = $pdo->prepare("
            SELECT COALESCE(SUM(CASE WHEN entry_type = 'Payment' THEN amount ELSE -amount END), 0) AS net_paid
            FROM payments
            WHERE booking_id = :id
            FOR UPDATE
        ");
        $sumStmt->execute([':id' => $bookingId]);
        $netPaid = round((float) ($sumStmt->fetchColumn() ?: 0), 2);
        $totalPrice = round((float) $booking['total_price'], 2);

        if ($entryType === 'Payment' && ($netPaid + $amount) > ($totalPrice + 0.005)) {
            $pdo->rollBack();
            $remaining = round(max(0.0, $totalPrice - $netPaid), 2);
            respondJson(422, [
                'ok'    => false,
                'error' => sprintf('Payment exceeds remaining balance (€%.2f due).', $remaining),
            ]);
        }
        if ($entryType === 'Refund' && $amount > ($netPaid + 0.005)) {
            $pdo->rollBack();
            respondJson(422, [
                'ok'    => false,
                'error' => sprintf('Refund cannot exceed net amount paid (€%.2f).', $netPaid),
            ]);
        }

        $ins = $pdo->prepare('
            INSERT INTO payments (booking_id, admin_id, entry_type, amount, method, reference_no, notes)
            VALUES (:booking_id, :admin_id, :entry_type, :amount, :method, :ref, :notes)
        ');
        $ins->execute([
            ':booking_id' => $bookingId,
            ':admin_id'   => (int) $admin['id'],
            ':entry_type' => $entryType,
            ':amount'     => $amount,
            ':method'     => $methodVal,
            ':ref'        => $refNo,
            ':notes'      => $notes,
        ]);

        insertAuditLog(
            $pdo,
            (string) $booking['booking_ref'],
            $entryType === 'Refund' ? 'Refund Recorded' : 'Payment Recorded',
            sprintf('%s €%.2f via %s%s.', $entryType, $amount, $methodVal, $refNo !== '' ? " (Ref: {$refNo})" : ''),
            $bookingId,
            (int) $admin['id']
        );
        $pdo->commit();

        $state = fetchPortalAfterWrite($pdo, $admin, $_GET);
        $state['message'] = sprintf('%s of €%.2f recorded for %s.', $entryType, $amount, $booking['booking_ref']);
        respondJson(201, $state);
    }

    // Action: Delete Payment Entry
    if ($action === 'delete_payment') {
        $paymentId = (int) ($body['payment_id'] ?? 0);
        if ($paymentId <= 0) {
            respondJson(422, ['ok' => false, 'error' => 'Valid payment ID is required.']);
        }

        $pdo->beginTransaction();
        $pStmt = $pdo->prepare('
            SELECT p.id, p.booking_id, p.entry_type, p.amount, p.method, b.booking_ref
            FROM payments p
            INNER JOIN bookings b ON b.id = p.booking_id
            WHERE p.id = :id
            FOR UPDATE
        ');
        $pStmt->execute([':id' => $paymentId]);
        $pRow = $pStmt->fetch();
        if (!$pRow) {
            $pdo->rollBack();
            respondJson(404, ['ok' => false, 'error' => 'Payment entry not found.']);
        }

        $pdo->prepare('DELETE FROM payments WHERE id = :id')->execute([':id' => $paymentId]);
        insertAuditLog(
            $pdo,
            (string) $pRow['booking_ref'],
            'Payment Entry Voided',
            sprintf('Removed %s of €%.2f (%s).', $pRow['entry_type'], (float) $pRow['amount'], $pRow['method']),
            (int) $pRow['booking_id'],
            (int) $admin['id']
        );
        $pdo->commit();

        $state = fetchPortalAfterWrite($pdo, $admin, $_GET);
        $state['message'] = sprintf('Removed %s entry (€%.2f).', strtolower((string) $pRow['entry_type']), (float) $pRow['amount']);
        respondJson(200, $state);
    }

    // Action: Create Date-Range Maintenance Block (`suite_blocks` with canonical lock order)
    if ($action === 'create_suite_block') {
        $suiteCode = trim((string) ($body['suite_code'] ?? ''));
        $startDate = trim((string) ($body['start_date'] ?? ''));
        $endDate   = trim((string) ($body['end_date'] ?? ''));
        $reason    = mb_substr(trim((string) ($body['reason'] ?? 'Scheduled maintenance')), 0, 160);
        if ($reason === '') {
            $reason = 'Scheduled maintenance';
        }

        $startObj = DateTimeImmutable::createFromFormat('Y-m-d', $startDate);
        $endObj   = DateTimeImmutable::createFromFormat('Y-m-d', $endDate);
        if ($suiteCode === '' || !$startObj || !$endObj || $startObj->format('Y-m-d') !== $startDate || $endObj->format('Y-m-d') !== $endDate) {
            respondJson(422, ['ok' => false, 'error' => 'Select a suite and valid YYYY-MM-DD start and end dates.']);
        }
        if ($endObj <= $startObj) {
            respondJson(422, ['ok' => false, 'error' => 'Block end date must be after start date.']);
        }

        $pdo->beginTransaction();
        $lockedSuites = lockAdminSuitesInTransaction($pdo, [$suiteCode]);
        $suite = $lockedSuites[$suiteCode];
        rejectAdminBookingConflict($pdo, [$suiteCode], $startDate, $endDate, 0);

        $ins = $pdo->prepare('
            INSERT INTO suite_blocks (suite_code, admin_id, start_date, end_date, reason)
            VALUES (:code, :admin_id, :start_date, :end_date, :reason)
        ');
        $ins->execute([
            ':code'       => $suiteCode,
            ':admin_id'   => (int) $admin['id'],
            ':start_date' => $startDate,
            ':end_date'   => $endDate,
            ':reason'     => $reason,
        ]);

        insertAuditLog(
            $pdo,
            strtoupper($suiteCode),
            'Suite Dates Blocked',
            sprintf('%s blocked %s to %s (%s).', $suite['name'], $startDate, $endDate, $reason),
            null,
            (int) $admin['id']
        );
        $pdo->commit();

        $state = fetchPortalAfterWrite($pdo, $admin, $_GET);
        $state['message'] = sprintf('%s blocked from %s to %s.', $suite['name'], $startDate, $endDate);
        respondJson(201, $state);
    }

    // Action: Remove Date-Range Maintenance Block
    if ($action === 'delete_suite_block') {
        $blockId = (int) ($body['block_id'] ?? 0);
        if ($blockId <= 0) {
            respondJson(422, ['ok' => false, 'error' => 'Valid maintenance block ID is required.']);
        }

        $pdo->beginTransaction();
        $bStmt = $pdo->prepare('
            SELECT sb.id, sb.suite_code, sb.start_date, sb.end_date, sb.reason, COALESCE(s.name, sb.suite_code) AS suite_name
            FROM suite_blocks sb
            LEFT JOIN suites s ON s.suite_code = sb.suite_code
            WHERE sb.id = :id
            FOR UPDATE
        ');
        $bStmt->execute([':id' => $blockId]);
        $block = $bStmt->fetch();
        if (!$block) {
            $pdo->rollBack();
            respondJson(404, ['ok' => false, 'error' => 'Maintenance block not found.']);
        }

        $pdo->prepare('DELETE FROM suite_blocks WHERE id = :id')->execute([':id' => $blockId]);
        insertAuditLog(
            $pdo,
            strtoupper((string) $block['suite_code']),
            'Suite Block Removed',
            sprintf('Unblocked %s (%s to %s).', $block['suite_name'], $block['start_date'], $block['end_date']),
            null,
            (int) $admin['id']
        );
        $pdo->commit();

        $state = fetchPortalAfterWrite($pdo, $admin, $_GET);
        $state['message'] = sprintf('Maintenance block removed for %s.', $block['suite_name']);
        respondJson(200, $state);
    }

    respondJson(400, ['ok' => false, 'error' => 'Unsupported admin API action.']);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Mostar staff API request failed: ' . get_class($e));
    respondJson(500, [
        'ok'    => false,
        'error' => 'Internal server error while processing database operation.',
    ]);
}
