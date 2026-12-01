<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

$isFontRequest = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET' && ($_GET['action'] ?? '') === 'font';
if (!$isFontRequest && session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 86400,
        'path'     => '/',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Cache-Control: no-store, no-cache, must-revalidate');

function respondJson(int $statusCode, array $payload): never
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function generateBookingRef(): string
{
    return 'MST-' . random_int(1000, 9999);
}

function ensureCsrfToken(): string
{
    if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function getGuestOwnerHash(bool $issueCookie = false): ?string
{
    $cookieName = 'mostar_guest_owner';
    $token = $_COOKIE[$cookieName] ?? '';
    if (is_string($token) && preg_match('/\A[0-9a-f]{64}\z/', $token)) {
        return hash('sha256', $token);
    }

    if (!$issueCookie) {
        return null;
    }

    // Concurrent requests in the same PHP session must issue the same owner cookie.
    $token = $_SESSION[$cookieName] ??= bin2hex(random_bytes(32));
    setcookie($cookieName, $token, [
        'expires' => time() + 365 * 86400,
        'path' => '/',
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    return hash('sha256', $token);
}

function verifyCsrfToken(array $body): void
{
    $sessionToken = ensureCsrfToken();
    $headerToken  = trim((string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''));
    $bodyToken    = trim((string) ($body['csrf_token'] ?? ''));
    $candidate    = $headerToken !== '' ? $headerToken : $bodyToken;

    if ($candidate === '' || !hash_equals($sessionToken, $candidate)) {
        respondJson(403, [
            'ok'    => false,
            'error' => 'Security session expired or invalid CSRF token. Please reload the page and try again.',
        ]);
    }
}

/**
 * Throttles booking submissions to a maximum of 5 requests per 10 minutes (600 seconds).
 */
function enforceRateLimit(int $maxRequests = 5, int $windowSeconds = 600): void
{
    $now = time();
    $timestamps = isset($_SESSION['booking_rate_timestamps']) && is_array($_SESSION['booking_rate_timestamps'])
        ? $_SESSION['booking_rate_timestamps']
        : [];

    $timestamps = array_values(array_filter($timestamps, static fn($ts): bool => is_int($ts) && ($now - $ts) < $windowSeconds));

    if (count($timestamps) >= $maxRequests) {
        $retryAfter = max(1, $windowSeconds - ($now - $timestamps[0]));
        header('Retry-After: ' . $retryAfter);
        respondJson(429, [
            'ok'    => false,
            'error' => 'Too many reservation requests. Please wait a few minutes before submitting again (limit: 5 per 10 minutes).',
        ]);
    }

    $timestamps[] = $now;
    $_SESSION['booking_rate_timestamps'] = $timestamps;
}

function sanitizeText(string $input, int $maxLength = 255): string
{
    $cleaned = strip_tags($input);
    $cleaned = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $cleaned) ?? '';
    $cleaned = trim(preg_replace('/\s+/u', ' ', $cleaned) ?? '');
    return mb_substr($cleaned, 0, $maxLength);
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

/**
 * Sends the booking confirmation if a PHP mail transport is available.
 */
function dispatchConfirmationEmail(array $booking, array $items): array
{
    $ref        = (string) $booking['booking_ref'];
    $guestName  = (string) $booking['guest_name'];
    $guestEmail = (string) $booking['guest_email'];
    $guestPhone = (string) ($booking['guest_phone'] ?? '');
    $checkIn    = (string) $booking['check_in'];
    $checkOut   = (string) $booking['check_out'];
    $nights     = (int) $booking['total_nights'];
    $guests     = (int) $booking['total_guests'];
    $totalPrice = number_format((float) $booking['total_price'], 2, '.', '');

    $rowsHtml = '';
    foreach ($items as $it) {
        $sName = htmlspecialchars((string) ($it['suite_name'] ?? $it['suite_code']), ENT_QUOTES, 'UTF-8');
        $gAlloc = (int) ($it['guests_allocated'] ?? 1);
        $rate = number_format((float) $it['nightly_rate'], 2, '.', '');
        $sub = number_format((float) $it['subtotal'], 2, '.', '');
        $extraGuests = (int) ($it['extra_guests'] ?? 0);
        $extraBadge = $extraGuests > 0 ? "<br><span style='font-size:11px;color:#b45309;font-weight:600;'>+{$extraGuests} Rollaway Bedding (€35/nt)</span>" : '';
        $rowsHtml .= "<tr>
            <td style='padding:8px 12px;border-bottom:1px solid #e5dccb;'>{$sName}{$extraBadge}</td>
            <td style='padding:8px 12px;border-bottom:1px solid #e5dccb;text-align:center;'>{$gAlloc}</td>
            <td style='padding:8px 12px;border-bottom:1px solid #e5dccb;text-align:right;'>€{$rate} × {$nights} nt</td>
            <td style='padding:8px 12px;border-bottom:1px solid #e5dccb;text-align:right;font-weight:bold;'>€{$sub}</td>
        </tr>";
    }

    $safeName  = htmlspecialchars($guestName, ENT_QUOTES, 'UTF-8');
    $safeEmail = htmlspecialchars($guestEmail, ENT_QUOTES, 'UTF-8');
    $safePhone = htmlspecialchars($guestPhone ?: 'Not provided', ENT_QUOTES, 'UTF-8');
    $safeRef   = htmlspecialchars($ref, ENT_QUOTES, 'UTF-8');

    $checkInTime  = (string) ($booking['check_in_time'] ?? '03:00 PM');
    $checkOutTime = (string) ($booking['check_out_time'] ?? '11:00 AM');

    $subject = "Mostar Heritage Sanctuary — Reservation Confirmed ({$ref})";
    $htmlBody = "<!DOCTYPE html>
<html lang='en'>
<head><meta charset='UTF-8'><title>{$subject}</title></head>
<body style='margin:0;padding:24px;background:#fdf1e1;color:#111411;font-family:Georgia,serif;'>
  <div style='max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #d8cbb8;border-radius:16px;padding:28px;'>
    <p style='margin:0 0 6px;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#5c5f5c;'>Mostar City Heritage Sanctuary</p>
    <h1 style='margin:0 0 12px;font-size:26px;color:#111411;'>Reservation Folio {$safeRef}</h1>
    <p style='margin:0 0 20px;font-size:14px;color:#3b3e3b;'>Dear {$safeName}, your riverside sanctuary above the Neretva is confirmed.</p>
    <div style='padding:12px 16px;background:#f8efe2;border-radius:10px;margin-bottom:20px;font-size:13px;line-height:1.6;'>
      <div><strong>Guest:</strong> {$safeName} ({$safeEmail} · {$safePhone})</div>
      <div><strong>Check-In:</strong> {$checkIn} at {$checkInTime} &nbsp;|&nbsp; <strong>Check-Out:</strong> {$checkOut} at {$checkOutTime}</div>
      <div><strong>Duration &amp; Party:</strong> {$nights} night(s) · {$guests} guest(s)</div>
    </div>
    <table style='width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;'>
      <thead>
        <tr style='background:#f3e7d6;text-align:left;'>
          <th style='padding:8px 12px;'>Suite</th>
          <th style='padding:8px 12px;text-align:center;'>Guests</th>
          <th style='padding:8px 12px;text-align:right;'>Rate</th>
          <th style='padding:8px 12px;text-align:right;'>Subtotal</th>
        </tr>
      </thead>
      <tbody>{$rowsHtml}</tbody>
      <tfoot>
        <tr>
          <td colspan='3' style='padding:12px;text-align:right;font-weight:bold;font-size:15px;'>Total Settled Reservation</td>
          <td style='padding:12px;text-align:right;font-weight:bold;font-size:16px;'>€{$totalPrice}</td>
        </tr>
      </tfoot>
    </table>
    <p style='margin:0;font-size:12px;color:#686b68;'>Stari Most Quarter · Mostar 88000, Bosnia and Herzegovina · concierge@mostar-sanctuary.ba</p>
  </div>
</body>
</html>";

    $headers = implode("\r\n", [
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=UTF-8',
        'From: Mostar Heritage Sanctuary <concierge@mostar-sanctuary.ba>',
        'Reply-To: concierge@mostar-sanctuary.ba',
    ]);

    $mailSent = false;
    if (function_exists('mail')) {
        $smtpHost = (string) (ini_get('SMTP') ?: '127.0.0.1');
        $smtpPort = (int) (ini_get('smtp_port') ?: 25);
        $sendmailPath = trim((string) ini_get('sendmail_path'));
        $canAttemptSmtp = ($sendmailPath !== '');
        if (!$canAttemptSmtp && $smtpPort > 0) {
            $sock = @fsockopen($smtpHost, $smtpPort, $errno, $errstr, 0.05);
            if (is_resource($sock)) {
                fclose($sock);
                $canAttemptSmtp = true;
            }
        }
        if ($canAttemptSmtp) {
            $mailSent = @mail($guestEmail, $subject, $htmlBody, $headers);
        }
    }

    return [
        'dispatched' => $mailSent,
        'recipient'  => $guestEmail,
    ];
}

function fetchDashboardState(PDO $pdo, ?string $ownerHash, string $search = '', string $statusFilter = 'All'): array
{
    $suitesStmt = $pdo->query(
        'SELECT suite_code, kicker, name, description, nightly_rate, pin_icon_url, max_guests, amenities, gallery_json, is_active, is_available
         FROM suites
         WHERE is_active = 1
         ORDER BY id ASC'
    );
    $rawSuites = $suitesStmt->fetchAll();
    $suites = [];
    foreach ($rawSuites as $s) {
        $amenitiesRaw = (string) ($s['amenities'] ?? '');
        $amenitiesList = array_values(array_filter(array_map('trim', explode(',', $amenitiesRaw))));
        $galleryList = [];
        if (!empty($s['gallery_json'])) {
            $decodedGallery = json_decode((string) $s['gallery_json'], true);
            if (is_array($decodedGallery)) {
                $galleryList = $decodedGallery;
            }
        }
        $s['nightly_rate']   = (float) $s['nightly_rate'];
        $s['max_guests']     = (int) $s['max_guests'];
        $s['is_active']      = (int) ($s['is_active'] ?? 1);
        $s['is_available']   = (int) ($s['is_available'] ?? 1);
        $s['amenities_list'] = $amenitiesList;
        $s['gallery_list']   = $galleryList;
        $suites[] = $s;
    }

    $where = ['b.guest_owner_hash = UNHEX(:owner)'];
    $params = [':owner' => $ownerHash];

    if ($statusFilter !== '' && $statusFilter !== 'All') {
        $where[] = 'b.status = :status';
        $params[':status'] = $statusFilter;
    }

    if ($search !== '') {
        $where[] = '(b.guest_name LIKE :q1 OR b.guest_email LIKE :q2 OR b.booking_ref LIKE :q3
            OR b.check_in LIKE :q5 OR b.check_out LIKE :q6 OR EXISTS (
            SELECT 1 FROM booking_items bi2
            INNER JOIN suites s2 ON s2.suite_code = bi2.suite_code
            WHERE bi2.booking_id = b.id AND s2.name LIKE :q4
        ))';
        $like = '%' . $search . '%';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
        $params[':q3'] = $like;
        $params[':q4'] = $like;
        $params[':q5'] = $like;
        $params[':q6'] = $like;
    }

    $whereSql = 'WHERE ' . implode(' AND ', $where);

    $bookingsSql = "
        SELECT
            b.id,
            b.booking_ref,
            b.suite_code,
            b.guest_name,
            b.guest_email,
            b.guest_phone,
            b.check_in,
            b.check_out,
            b.total_nights,
            b.total_guests,
            b.guests,
            b.nights,
            b.total_price,
            b.status,
            b.special_requests,
            b.created_at
        FROM bookings b
        {$whereSql}
        ORDER BY b.check_in ASC, b.id DESC
    ";

    $stmt = $pdo->prepare($bookingsSql);
    $stmt->execute($params);
    $bookings = $stmt->fetchAll();

    // Attach booking_items to each booking
    $itemsByBookingId = [];
    if (count($bookings) > 0) {
        $bookingIds = array_map(static fn(array $r): int => (int) $r['id'], $bookings);
        $placeholders = implode(',', array_fill(0, count($bookingIds), '?'));
        $itemsStmt = $pdo->prepare("
            SELECT
                bi.id,
                bi.booking_id,
                bi.suite_code,
                bi.guests_allocated,
                bi.nightly_rate,
                bi.subtotal,
                s.name AS suite_name,
                s.kicker AS suite_kicker,
                s.pin_icon_url
            FROM booking_items bi
            INNER JOIN suites s ON s.suite_code = bi.suite_code
            WHERE bi.booking_id IN ({$placeholders})
            ORDER BY bi.id ASC
        ");
        $itemsStmt->execute($bookingIds);
        foreach ($itemsStmt->fetchAll() as $itemRow) {
            $bId = (int) $itemRow['booking_id'];
            $itemRow['guests_allocated'] = (int) $itemRow['guests_allocated'];
            $itemRow['nightly_rate']     = (float) $itemRow['nightly_rate'];
            $itemRow['subtotal']         = (float) $itemRow['subtotal'];
            $itemsByBookingId[$bId][] = $itemRow;
        }
    }

    $suiteMap = [];
    foreach ($suites as $s) {
        $suiteMap[$s['suite_code']] = $s;
    }

    foreach ($bookings as &$b) {
        $bId = (int) $b['id'];
        $items = $itemsByBookingId[$bId] ?? [];
        if (count($items) === 0 && !empty($b['suite_code']) && isset($suiteMap[$b['suite_code']])) {
            $sc = $b['suite_code'];
            $sInfo = $suiteMap[$sc];
            $items = [[
                'id'               => 0,
                'booking_id'       => $bId,
                'suite_code'       => $sc,
                'guests_allocated' => (int) ($b['total_guests'] ?: $b['guests']),
                'nightly_rate'     => (float) $sInfo['nightly_rate'],
                'subtotal'         => (float) $b['total_price'],
                'suite_name'       => $sInfo['name'],
                'suite_kicker'     => $sInfo['kicker'],
                'pin_icon_url'     => $sInfo['pin_icon_url'],
            ]];
        }
        $b['items']        = $items;
        $b['total_nights'] = (int) ($b['total_nights'] ?: $b['nights'] ?: 1);
        $b['total_guests'] = (int) ($b['total_guests'] ?: $b['guests'] ?: 2);
        $b['nights']       = $b['total_nights'];
        $b['guests']       = $b['total_guests'];
        $b['total_price']  = (float) $b['total_price'];

        $suiteNames = array_map(static fn(array $i): string => (string) $i['suite_name'], $items);
        $b['suite_name']   = count($suiteNames) > 0 ? implode(' + ', $suiteNames) : 'Heritage Suite';
        $b['suite_code']   = $items[0]['suite_code'] ?? ($b['suite_code'] ?? 'stari-most');
        $b['nightly_rate'] = array_sum(array_map(static fn(array $i): float => (float) $i['nightly_rate'], $items));
    }
    unset($b);

    $statsStmt = $pdo->prepare(
        "SELECT
            COUNT(*) AS total_count,
            COALESCE(SUM(total_price), 0) AS total_revenue,
            COALESCE(SUM(total_nights), 0) AS total_nights,
            COALESCE(SUM(status = 'Confirmed'), 0) AS confirmed_count,
            COALESCE(SUM(status = 'Pending'), 0) AS pending_count,
            COALESCE(SUM(status = 'Checked-In'), 0) AS checked_in_count
         FROM bookings
         WHERE guest_owner_hash = UNHEX(:owner)"
    );
    $statsStmt->execute([':owner' => $ownerHash]);
    $stats = $statsStmt->fetch() ?: ['total_count' => 0, 'total_revenue' => 0, 'total_nights' => 0];

    return [
        'ok'         => true,
        'csrf_token' => ensureCsrfToken(),
        'database'   => 'hotelbookingsystem',
        'suites'     => $suites,
        'bookings'   => $bookings,
        'stats'      => [
            'total_count'   => (int) $stats['total_count'],
            'total_revenue' => (float) $stats['total_revenue'],
            'total_nights'  => (int) $stats['total_nights'],
            'confirmed_count' => (int) ($stats['confirmed_count'] ?? 0),
            'pending_count' => (int) ($stats['pending_count'] ?? 0),
            'checked_in_count' => (int) ($stats['checked_in_count'] ?? 0),
        ],
    ];
}

function findManageableBooking(PDO $pdo, int $bookingId, ?string $ownerHash, bool $lock = false): array
{
    $query = 'SELECT booking_ref, status FROM bookings WHERE id = :id AND guest_owner_hash = UNHEX(:owner)';
    $stmt = $pdo->prepare($lock ? $query . ' FOR UPDATE' : $query);
    $stmt->execute([':id' => $bookingId, ':owner' => $ownerHash]);
    $booking = $stmt->fetch();
    if (!$booking || !in_array($booking['status'], ['Confirmed', 'Pending'], true)) {
        if ($lock) {
            $pdo->rollBack();
        }
        if (!$booking) {
            respondJson(404, ['ok' => false, 'error' => 'Reservation not found.']);
        }
        respondJson(409, ['ok' => false, 'error' => 'Contact the front desk to change this reservation.']);
    }
    return $booking;
}

function fetchGuestStateAfterWrite(PDO $pdo, ?string $ownerHash): array
{
    try {
        return fetchDashboardState($pdo, $ownerHash);
    } catch (Throwable $e) {
        error_log('Mostar guest booking refresh failed: ' . get_class($e));
        return ['ok' => true, 'csrf_token' => ensureCsrfToken(), 'state_refresh_failed' => true];
    }
}

/**
 * Returns occupied date ranges and individual YYYY-MM-DD dates for the requested suites.
 */
function fetchOccupiedDates(PDO $pdo, array $suiteCodes, int $excludeBookingId, ?string $ownerHash): array
{
    $cleanCodes = array_values(array_unique(array_filter(array_map(
        static fn($c): string => preg_replace('/[^a-z0-9_-]/i', '', trim((string) $c)) ?? '',
        $suiteCodes
    ))));

    $where = ["b.status IN ('Confirmed', 'Checked-In', 'Pending')"];
    $params = [];

    if ($excludeBookingId > 0 && $ownerHash !== null) {
        $where[] = '(b.id != ? OR NOT (b.guest_owner_hash <=> UNHEX(?)))';
        $params[] = $excludeBookingId;
        $params[] = $ownerHash;
    }

    if (count($cleanCodes) > 0) {
        $inPlaceholders = implode(',', array_fill(0, count($cleanCodes), '?'));
        $where[] = "COALESCE(bi.suite_code, b.suite_code) IN ({$inPlaceholders})";
        foreach ($cleanCodes as $c) {
            $params[] = $c;
        }
    }

    $whereSql = implode(' AND ', $where);
    $sql = "
        SELECT DISTINCT
            b.check_in,
            b.check_out,
            COALESCE(bi.suite_code, b.suite_code) AS suite_code
        FROM bookings b
        LEFT JOIN booking_items bi ON bi.booking_id = b.id
        WHERE {$whereSql}
        ORDER BY b.check_in ASC
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $ranges = $stmt->fetchAll();

    $occupiedSet = [];
    $bySuite = [];

    foreach ($ranges as $r) {
        $sc = (string) $r['suite_code'];
        if (!isset($bySuite[$sc])) {
            $bySuite[$sc] = [];
        }
        $start = DateTimeImmutable::createFromFormat('Y-m-d', (string) $r['check_in']);
        $end   = DateTimeImmutable::createFromFormat('Y-m-d', (string) $r['check_out']);
        if (!$start || !$end) {
            continue;
        }
        $cursor = $start;
        while ($cursor < $end) {
            $dStr = $cursor->format('Y-m-d');
            $occupiedSet[$dStr] = true;
            $bySuite[$sc][$dStr] = true;
            $cursor = $cursor->modify('+1 day');
        }
    }

    $occupiedDates = array_keys($occupiedSet);
    sort($occupiedDates);

    $bySuiteFormatted = [];
    foreach ($bySuite as $sc => $dateMap) {
        $dates = array_keys($dateMap);
        sort($dates);
        $bySuiteFormatted[$sc] = $dates;
    }

    return [
        'ok'             => true,
        'csrf_token'     => ensureCsrfToken(),
        'suites'         => $cleanCodes,
        'ranges'         => $ranges,
        'occupied_dates' => $occupiedDates,
        'by_suite'       => $bySuiteFormatted,
    ];
}

/**
 * Validates and normalizes booking input (without pricing or row locking, which happen inside the transaction).
 */
function parseAndValidateBookingInput(array $input): array
{
    $guestName       = sanitizeText((string) ($input['guest_name'] ?? ''), 120);
    $guestEmail      = trim((string) ($input['guest_email'] ?? ''));
    $guestPhone      = sanitizeText((string) ($input['guest_phone'] ?? ''), 40);
    $checkIn         = trim((string) ($input['check_in'] ?? ''));
    $checkOut        = trim((string) ($input['check_out'] ?? ''));
    $totalGuests     = (int) ($input['total_guests'] ?? $input['guests'] ?? 2);
    $specialRequests = sanitizeText((string) ($input['special_requests'] ?? ''), 255);

    if ($guestName === '' || mb_strlen($guestName) < 2) {
        respondJson(422, ['ok' => false, 'error' => 'Please enter a valid guest full name (2–120 characters).']);
    }

    if (!filter_var($guestEmail, FILTER_VALIDATE_EMAIL) || mb_strlen($guestEmail) > 160) {
        respondJson(422, ['ok' => false, 'error' => 'Please enter a valid guest email address.']);
    }

    if ($guestPhone !== '' && !preg_match('/^[0-9+\-\s().]{6,40}$/', $guestPhone)) {
        respondJson(422, ['ok' => false, 'error' => 'Please enter a valid contact phone number.']);
    }

    $inDate  = DateTimeImmutable::createFromFormat('Y-m-d', $checkIn);
    $outDate = DateTimeImmutable::createFromFormat('Y-m-d', $checkOut);
    if (!$inDate || !$outDate || $inDate->format('Y-m-d') !== $checkIn || $outDate->format('Y-m-d') !== $checkOut) {
        respondJson(422, ['ok' => false, 'error' => 'Please select valid check-in and check-out dates from the calendar.']);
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
            'guests_allocated' => max(1, $totalGuests),
        ];
    }

    if (count($rawItems) === 0) {
        respondJson(422, ['ok' => false, 'error' => 'Please add at least one heritage suite to your booking tray.']);
    }

    if ($totalGuests < 1 || $totalGuests > 25) {
        respondJson(422, ['ok' => false, 'error' => 'Total guest count must be between 1 and the combined suite capacity.']);
    }
    if (!empty($input['items']) && is_array($input['items'])
        && array_sum(array_column($rawItems, 'guests_allocated')) !== $totalGuests) {
        respondJson(422, ['ok' => false, 'error' => 'The suite guest counts must add up to the total guest count.']);
    }

    return [
        'guest_name'       => $guestName,
        'guest_email'      => $guestEmail,
        'guest_phone'      => $guestPhone,
        'check_in'         => $checkIn,
        'check_out'        => $checkOut,
        'total_nights'     => $diffDays,
        'total_guests'     => $totalGuests,
        'special_requests' => $specialRequests,
        'requested_items'  => array_values($rawItems),
    ];
}

/**
 * Locks suites and overlapping bookings with `SELECT ... FOR UPDATE`,
 * enforces combined guest capacity and zero date conflicts, and computes server-authoritative pricing.
 */
function lockAndPriceSuitesInTransaction(PDO $pdo, array $parsed, int $excludeBookingId = 0): array
{
    $requestedItems = $parsed['requested_items'];
    $suiteCodes = array_map(static fn(array $i): string => $i['suite_code'], $requestedItems);
    $placeholders = implode(',', array_fill(0, count($suiteCodes), '?'));

    // 1. Lock requested suite rows with SELECT ... FOR UPDATE
    $suiteStmt = $pdo->prepare("
        SELECT suite_code, name, kicker, nightly_rate, max_guests, pin_icon_url, is_active, is_available
        FROM suites
        WHERE suite_code IN ({$placeholders})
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

    $combinedStandardMax = 0;
    $combinedAllowedMax = 0;
    foreach ($lockedSuites as $sc => $sRow) {
        if ((int) ($sRow['is_active'] ?? 1) !== 1 || (int) ($sRow['is_available'] ?? 1) !== 1) {
            $pdo->rollBack();
            respondJson(422, ['ok' => false, 'error' => "Suite \"{$sRow['name']}\" is currently unavailable for reservation."]);
        }
        $stdMax = (int) $sRow['max_guests'];
        $combinedStandardMax += $stdMax;
        $combinedAllowedMax += ($stdMax + 10); // Hospitality buffer: up to +10 extra guests with rollaway bedding
    }

    $totalGuests = (int) $parsed['total_guests'];
    if ($totalGuests > $combinedAllowedMax) {
        $pdo->rollBack();
        respondJson(422, [
            'ok'    => false,
            'error' => "Total guests ({$totalGuests}) exceeds the maximum allowable capacity of your selected suites (Max {$combinedAllowedMax} guests including rollaway bedding). Please add another suite to your tray.",
        ]);
    }

    // 2. Lock and check overlapping bookings with SELECT ... FOR UPDATE
    $overlapParams = array_merge($suiteCodes, [
        $parsed['check_out'],
        $parsed['check_in'],
        $excludeBookingId,
        $excludeBookingId,
    ]);
    $overlapStmt = $pdo->prepare("
        SELECT
            b.id,
            b.booking_ref,
            b.check_in,
            b.check_out,
            COALESCE(bi.suite_code, b.suite_code) AS suite_code,
            COALESCE(s.name, b.suite_code, 'Heritage Suite') AS suite_name
        FROM bookings b
        LEFT JOIN booking_items bi ON bi.booking_id = b.id
        LEFT JOIN suites s ON s.suite_code = COALESCE(bi.suite_code, b.suite_code)
        WHERE COALESCE(bi.suite_code, b.suite_code) IN ({$placeholders})
          AND b.status IN ('Confirmed', 'Checked-In', 'Pending')
          AND b.check_in < ?
          AND b.check_out > ?
          AND (? = 0 OR b.id != ?)
        FOR UPDATE
    ");
    $overlapStmt->execute($overlapParams);
    $conflict = $overlapStmt->fetch();

    if ($conflict) {
        $pdo->rollBack();
        respondJson(409, [
            'ok'    => false,
            'error' => sprintf(
                '%s is already reserved from %s to %s. Please choose different dates or suites.',
                $conflict['suite_name'],
                $conflict['check_in'],
                $conflict['check_out']
            ),
        ]);
    }

    // 3. Allocate guests across selected suites & calculate server-authoritative pricing (including rollaway bedding surcharges)
    $nights = (int) $parsed['total_nights'];
    $pricedItems = [];
    $grandTotal = 0.0;
    $extraBeddingRate = 35.00; // €35 per extra guest per night

    foreach ($requestedItems as $reqItem) {
        $sc = $reqItem['suite_code'];
        $sRow = $lockedSuites[$sc];
        $maxG = (int) $sRow['max_guests'];
        $maxAllowed = $maxG + 10;
        $rate = (float) $sRow['nightly_rate'];

        $alloc = (int) ($reqItem['guests_allocated'] ?? $maxG);
        if ($alloc > $maxAllowed) {
            $pdo->rollBack();
            respondJson(422, ['ok' => false, 'error' => 'The guest count exceeds the capacity of a selected suite.']);
        }

        $extraGuests = max(0, $alloc - $maxG);
        $extraFee = round($extraGuests * $extraBeddingRate * $nights, 2);
        $baseSub = round($rate * $nights, 2);
        $itemSub = round($baseSub + $extraFee, 2);
        $grandTotal = round($grandTotal + $itemSub, 2);

        $pricedItems[] = [
            'suite_code'       => $sc,
            'suite_name'       => (string) $sRow['name'],
            'suite_kicker'     => (string) $sRow['kicker'],
            'pin_icon_url'     => (string) $sRow['pin_icon_url'],
            'guests_allocated' => $alloc,
            'max_guests'       => $maxG,
            'extra_guests'     => $extraGuests,
            'extra_fee'        => $extraFee,
            'nightly_rate'     => $rate,
            'subtotal'         => $itemSub,
        ];
    }

    return [
        'items'               => $pricedItems,
        'total_price'         => $grandTotal,
        'primary_suite_code'  => $pricedItems[0]['suite_code'],
        'combined_max_guests' => $combinedAllowedMax,
    ];
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $action = (string) ($_GET['action'] ?? '');

    if ($action === 'font') {
        $fontUrl = 'https://dcym8fthxf5uu.cloudfront.net/fonts/247a073c-29f5-4a89-aa3a-741020f346fc/OggText-Medium.woff2';
        $ctx = stream_context_create([
            'http' => ['timeout' => 10],
            'ssl'  => ['verify_peer' => false, 'verify_peer_name' => false],
        ]);
        $fontData = @file_get_contents($fontUrl, false, $ctx);
        if ($fontData !== false) {
            header('Content-Type: font/woff2');
            header('Access-Control-Allow-Origin: *');
            header('Cache-Control: public, max-age=31536000, immutable');
            echo $fontData;
            exit;
        }
        http_response_code(404);
        exit;
    }

    $pdo    = getDatabaseConnection();
    $body   = $method === 'GET' ? [] : getRequestPayload();
    $action = (string) ($_GET['action'] ?? $body['action'] ?? ($method === 'GET' ? 'list' : ''));

    if ($action === 'csrf_token' && $method === 'GET') {
        getGuestOwnerHash(true);
        respondJson(200, ['ok' => true, 'csrf_token' => ensureCsrfToken()]);
    }

    if ($action === 'occupied_dates' && $method === 'GET') {
        $rawSuites = $_GET['suites'] ?? $body['suites'] ?? '';
        $suiteList = is_array($rawSuites)
            ? $rawSuites
            : array_filter(array_map('trim', explode(',', (string) $rawSuites)));
        $excludeId = (int) ($_GET['exclude_id'] ?? $body['exclude_id'] ?? 0);
        respondJson(200, fetchOccupiedDates($pdo, $suiteList, $excludeId, getGuestOwnerHash()));
    }

    if ($action === 'list' && $method === 'GET') {
        $search = trim((string) ($_GET['search'] ?? $body['search'] ?? ''));
        $status = trim((string) ($_GET['status'] ?? $body['status'] ?? 'All'));
        respondJson(200, fetchDashboardState($pdo, getGuestOwnerHash(true), $search, $status));
    }

    if (in_array($action, ['create', 'update', 'delete'], true) && $method !== 'POST') {
        header('Allow: POST');
        respondJson(405, ['ok' => false, 'error' => 'Use POST for booking changes.']);
    }

    if ($action === 'create') {
        verifyCsrfToken($body);
        enforceRateLimit(5, 600);

        $parsed = parseAndValidateBookingInput($body);
        if ($parsed['check_in'] < date('Y-m-d')) {
            respondJson(422, ['ok' => false, 'error' => 'Check-in cannot be in the past.']);
        }
        $bookingRef = generateBookingRef();
        $ownerHash = getGuestOwnerHash(true);

        $pdo->beginTransaction();
        $locked = lockAndPriceSuitesInTransaction($pdo, $parsed, 0);

        $insertStmt = $pdo->prepare(
            'INSERT INTO bookings
                (booking_ref, suite_code, guest_name, guest_email, guest_phone, guest_owner_hash, check_in, check_out, total_nights, total_guests, guests, nights, total_price, status, special_requests)
             VALUES
                (:booking_ref, :suite_code, :guest_name, :guest_email, :guest_phone, UNHEX(:owner), :check_in, :check_out, :total_nights, :total_guests, :guests, :nights, :total_price, :status, :special_requests)'
        );
        $insertStmt->execute([
            ':booking_ref'      => $bookingRef,
            ':suite_code'       => $locked['primary_suite_code'],
            ':guest_name'       => $parsed['guest_name'],
            ':guest_email'      => $parsed['guest_email'],
            ':guest_phone'      => $parsed['guest_phone'],
            ':owner'            => $ownerHash,
            ':check_in'         => $parsed['check_in'],
            ':check_out'        => $parsed['check_out'],
            ':total_nights'     => $parsed['total_nights'],
            ':total_guests'     => $parsed['total_guests'],
            ':guests'           => $parsed['total_guests'],
            ':nights'           => $parsed['total_nights'],
            ':total_price'      => $locked['total_price'],
            ':status'           => 'Confirmed',
            ':special_requests' => $parsed['special_requests'],
        ]);
        $newId = (int) $pdo->lastInsertId();

        $itemStmt = $pdo->prepare(
            'INSERT INTO booking_items
                (booking_id, suite_code, guests_allocated, nightly_rate, subtotal)
             VALUES
                (:booking_id, :suite_code, :guests_allocated, :nightly_rate, :subtotal)'
        );
        foreach ($locked['items'] as $it) {
            $itemStmt->execute([
                ':booking_id'       => $newId,
                ':suite_code'       => $it['suite_code'],
                ':guests_allocated' => $it['guests_allocated'],
                ':nightly_rate'     => $it['nightly_rate'],
                ':subtotal'         => $it['subtotal'],
            ]);
        }

        $pdo->commit();

        try {
            $emailStatus = dispatchConfirmationEmail([
                'booking_ref'  => $bookingRef,
                'guest_name'   => $parsed['guest_name'],
                'guest_email'  => $parsed['guest_email'],
                'guest_phone'  => $parsed['guest_phone'],
                'check_in'     => $parsed['check_in'],
                'check_out'    => $parsed['check_out'],
                'total_nights' => $parsed['total_nights'],
                'total_guests' => $parsed['total_guests'],
                'total_price'  => $locked['total_price'],
            ], $locked['items']);
        } catch (Throwable $e) {
            error_log('Mostar guest confirmation email failed: ' . get_class($e));
            $emailStatus = ['dispatched' => false, 'recipient' => $parsed['guest_email']];
        }

        $state = fetchGuestStateAfterWrite($pdo, $ownerHash);
        $state['message']         = 'Reservation confirmed.';
        $state['created_id']      = $newId;
        $state['booking_ref']     = $bookingRef;
        $state['created_items']   = $locked['items'];
        $state['created_total']   = $locked['total_price'];
        $state['email_dispatch']  = $emailStatus;
        respondJson(201, $state);
    }

    if ($action === 'update') {
        verifyCsrfToken($body);
        enforceRateLimit(5, 600);

        $bookingId = (int) ($body['id'] ?? $_GET['id'] ?? 0);
        if ($bookingId <= 0) {
            respondJson(422, ['ok' => false, 'error' => 'Valid reservation ID is required for update.']);
        }

        $ownerHash = getGuestOwnerHash();
        findManageableBooking($pdo, $bookingId, $ownerHash);
        $parsed = parseAndValidateBookingInput($body);

        $pdo->beginTransaction();
        $locked = lockAndPriceSuitesInTransaction($pdo, $parsed, $bookingId);
        $existingRow = findManageableBooking($pdo, $bookingId, $ownerHash, true);

        $updateStmt = $pdo->prepare(
            'UPDATE bookings
             SET suite_code       = :suite_code,
                 guest_name       = :guest_name,
                 guest_email      = :guest_email,
                 guest_phone      = :guest_phone,
                 check_in         = :check_in,
                 check_out        = :check_out,
                 total_nights     = :total_nights,
                 total_guests     = :total_guests,
                 guests           = :guests,
                 nights           = :nights,
                 total_price      = :total_price,
                 special_requests = :special_requests
             WHERE id = :id AND guest_owner_hash = UNHEX(:owner)'
        );
        $updateStmt->execute([
            ':suite_code'       => $locked['primary_suite_code'],
            ':guest_name'       => $parsed['guest_name'],
            ':guest_email'      => $parsed['guest_email'],
            ':guest_phone'      => $parsed['guest_phone'],
            ':check_in'         => $parsed['check_in'],
            ':check_out'        => $parsed['check_out'],
            ':total_nights'     => $parsed['total_nights'],
            ':total_guests'     => $parsed['total_guests'],
            ':guests'           => $parsed['total_guests'],
            ':nights'           => $parsed['total_nights'],
            ':total_price'      => $locked['total_price'],
            ':special_requests' => $parsed['special_requests'],
            ':id'               => $bookingId,
            ':owner'            => $ownerHash,
        ]);

        $pdo->prepare('DELETE FROM booking_items WHERE booking_id = :id')->execute([':id' => $bookingId]);
        $itemStmt = $pdo->prepare(
            'INSERT INTO booking_items
                (booking_id, suite_code, guests_allocated, nightly_rate, subtotal)
             VALUES
                (:booking_id, :suite_code, :guests_allocated, :nightly_rate, :subtotal)'
        );
        foreach ($locked['items'] as $it) {
            $itemStmt->execute([
                ':booking_id'       => $bookingId,
                ':suite_code'       => $it['suite_code'],
                ':guests_allocated' => $it['guests_allocated'],
                ':nightly_rate'     => $it['nightly_rate'],
                ':subtotal'         => $it['subtotal'],
            ]);
        }

        $pdo->commit();

        $state = fetchGuestStateAfterWrite($pdo, $ownerHash);
        $state['message']     = 'Reservation ' . $existingRow['booking_ref'] . ' updated.';
        $state['booking_ref'] = $existingRow['booking_ref'];
        respondJson(200, $state);
    }

    if ($action === 'delete') {
        verifyCsrfToken($body);

        $bookingId = (int) ($body['id'] ?? $_GET['id'] ?? 0);
        if ($bookingId <= 0) {
            respondJson(422, ['ok' => false, 'error' => 'Valid reservation ID is required for cancellation.']);
        }

        $ownerHash = getGuestOwnerHash();
        $pdo->beginTransaction();
        findManageableBooking($pdo, $bookingId, $ownerHash, true);
        $delStmt = $pdo->prepare('DELETE FROM bookings WHERE id = :id AND guest_owner_hash = UNHEX(:owner)');
        $delStmt->execute([':id' => $bookingId, ':owner' => $ownerHash]);
        $pdo->commit();

        $state = fetchGuestStateAfterWrite($pdo, $ownerHash);
        $state['message'] = 'Reservation cancelled.';
        respondJson(200, $state);
    }

    respondJson(400, ['ok' => false, 'error' => 'Unsupported API action.']);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Mostar guest API request failed: ' . get_class($e));
    respondJson(500, [
        'ok'    => false,
        'error' => 'Reservation service encountered an error. Please try again.',
    ]);
}
