<?php
declare(strict_types=1);

ini_set('display_errors', '0');
error_reporting(E_ALL);

/**
 * Ensures the upgraded multi-suite master transaction schema, columns,
 * composite index, and seed metadata exist on the active database.
 */
function ensureUpgradedSchema(PDO $pdo): void
{
    static $migrated = false;
    if ($migrated) {
        return;
    }
    $migrated = true;

    // 1. Alter `suites` to add `amenities`, `gallery_json`, and `is_active`
    $suiteCols = [];
    foreach ($pdo->query("SHOW COLUMNS FROM `suites`") as $row) {
        $suiteCols[$row['Field']] = true;
    }
    if (!isset($suiteCols['amenities'])) {
        $pdo->exec("ALTER TABLE `suites` ADD COLUMN `amenities` TEXT NULL AFTER `max_guests`");
    }
    if (!isset($suiteCols['gallery_json'])) {
        $pdo->exec("ALTER TABLE `suites` ADD COLUMN `gallery_json` TEXT NULL AFTER `amenities`");
    }
    if (!isset($suiteCols['is_active'])) {
        $pdo->exec("ALTER TABLE `suites` ADD COLUMN `is_active` TINYINT(1) NOT NULL DEFAULT 1 AFTER `gallery_json`");
    }
    if (!isset($suiteCols['is_available'])) {
        $pdo->exec("ALTER TABLE `suites` ADD COLUMN `is_available` TINYINT(1) NOT NULL DEFAULT 1 AFTER `is_active`");
    }

    // Populate default amenities & gallery_json if empty
    $defaultSuiteMeta = [
        'stari-most' => [
            'amenities' => '68 m² Riverfront Loggia,Direct Stari Most Arch View,Artisan Bosnian Breakfast,Private Hammam Steam Bath',
            'gallery'   => '["https://raft-blast-61784561.figma.site/_assets/v11/c6a6d8ef49bca43f708aa852692942c45ec950d4.png","https://raft-blast-61784561.figma.site/_assets/v11/ba75252bab2b1c510987b74837770f7bc8a6b2d4.png"]',
        ],
        'kujundziluk' => [
            'amenities' => '54 m² Timber Duplex,Old Bazaar Cobblestone View,Handcrafted Copper Coffee Bar,Soundproofed Heritage Shutters',
            'gallery'   => '["https://raft-blast-61784561.figma.site/_assets/v11/864afe00e41e2fa20a5aa546e15cb807e0f81384.png","https://raft-blast-61784561.figma.site/_assets/v11/7536d7b60a1fce482cf6edf3f0bffd3bad5d0f8a.png"]',
        ],
        'koski-suite' => [
            'amenities' => '86 m² Rooftop Sanctuary,360° Emerald Neretva Panorama,Private Minaret Viewing Deck,Dedicated Heritage Concierge',
            'gallery'   => '["https://raft-blast-61784561.figma.site/_assets/v11/8a7f8af50e0ce92ec2e228e7b0b4112178c51cf1.png","https://raft-blast-61784561.figma.site/_assets/v11/392db6a6a6b98e868bd7f8d3f55bb719d51e5028.png"]',
        ],
        'kajtaz-villa' => [
            'amenities' => '115 m² Walled Estate,Secluded Stone Fountain Garden,Authentic Ottoman Divan Salon,Private Family Dining Loggia',
            'gallery'   => '["https://raft-blast-61784561.figma.site/_assets/v11/ba75252bab2b1c510987b74837770f7bc8a6b2d4.png","https://raft-blast-61784561.figma.site/_assets/v11/864afe00e41e2fa20a5aa546e15cb807e0f81384.png"]',
        ],
        'neretva-studio' => [
            'amenities' => '42 m² Cliffside Studio,Cantilevered River Balcony,Direct Emerald Water Steps,Artisan Pomegranate & Wine Tray',
            'gallery'   => '["https://raft-blast-61784561.figma.site/_assets/v11/16b5007d9c93971e26ffe4e0e3e37946f6bd538c.png","https://raft-blast-61784561.figma.site/_assets/v11/c6a6d8ef49bca43f708aa852692942c45ec950d4.png"]',
        ],
    ];
    $metaStmt = $pdo->prepare(
        "UPDATE `suites`
         SET `amenities` = COALESCE(NULLIF(`amenities`, ''), :amenities),
             `gallery_json` = COALESCE(NULLIF(`gallery_json`, ''), :gallery)
         WHERE `suite_code` = :code"
    );
    foreach ($defaultSuiteMeta as $code => $meta) {
        $metaStmt->execute([
            ':amenities' => $meta['amenities'],
            ':gallery'   => $meta['gallery'],
            ':code'      => $code,
        ]);
    }

    // 2. Refactor `bookings` into a master transaction table
    $bookingCols = [];
    foreach ($pdo->query("SHOW COLUMNS FROM `bookings`") as $row) {
        $bookingCols[$row['Field']] = $row;
    }
    if (isset($bookingCols['suite_code']) && strtoupper((string) $bookingCols['suite_code']['Null']) === 'NO') {
        $pdo->exec("ALTER TABLE `bookings` MODIFY COLUMN `suite_code` VARCHAR(40) NULL DEFAULT NULL");
    }
    if (!isset($bookingCols['guest_phone'])) {
        $pdo->exec("ALTER TABLE `bookings` ADD COLUMN `guest_phone` VARCHAR(40) NOT NULL DEFAULT '' AFTER `guest_email`");
    }
    if (!isset($bookingCols['guest_owner_hash'])) {
        try {
            $pdo->exec('ALTER TABLE `bookings` ADD COLUMN `guest_owner_hash` BINARY(32) NULL, ADD INDEX `idx_bookings_guest_owner` (`guest_owner_hash`)');
        } catch (PDOException $e) {
            if ((int) ($e->errorInfo[1] ?? 0) !== 1060) {
                throw $e;
            }
        }
    }
    if (!isset($bookingCols['total_nights'])) {
        $pdo->exec("ALTER TABLE `bookings` ADD COLUMN `total_nights` SMALLINT UNSIGNED NOT NULL DEFAULT 1 AFTER `check_out`");
        if (isset($bookingCols['nights'])) {
            $pdo->exec("UPDATE `bookings` SET `total_nights` = `nights`");
        }
    }
    if (!isset($bookingCols['total_guests'])) {
        $pdo->exec("ALTER TABLE `bookings` ADD COLUMN `total_guests` TINYINT UNSIGNED NOT NULL DEFAULT 2 AFTER `total_nights`");
        if (isset($bookingCols['guests'])) {
            $pdo->exec("UPDATE `bookings` SET `total_guests` = `guests`");
        }
    }

    // Composite index on bookings(check_in, check_out, status)
    $idxStmt = $pdo->query("SHOW INDEX FROM `bookings` WHERE Key_name = 'idx_bookings_dates_status'");
    if (!$idxStmt->fetch()) {
        $pdo->exec("ALTER TABLE `bookings` ADD INDEX `idx_bookings_dates_status` (`check_in`, `check_out`, `status`)");
    }

    // 3. Create `booking_items` table with foreign key constraints
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `booking_items` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `booking_id` INT UNSIGNED NOT NULL,
          `suite_code` VARCHAR(40) NOT NULL,
          `guests_allocated` TINYINT UNSIGNED NOT NULL DEFAULT 2,
          `extra_guests` TINYINT UNSIGNED NOT NULL DEFAULT 0,
          `extra_bedding_fee` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `nightly_rate` DECIMAL(10, 2) NOT NULL,
          `subtotal` DECIMAL(10, 2) NOT NULL,
          PRIMARY KEY (`id`),
          KEY `idx_booking_items_booking` (`booking_id`),
          KEY `idx_booking_items_suite` (`suite_code`),
          CONSTRAINT `fk_booking_items_booking`
            FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`)
            ON UPDATE CASCADE
            ON DELETE CASCADE,
          CONSTRAINT `fk_booking_items_suite`
            FOREIGN KEY (`suite_code`) REFERENCES `suites` (`suite_code`)
            ON UPDATE CASCADE
            ON DELETE RESTRICT
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $itemColumns = $pdo->query('SHOW COLUMNS FROM `booking_items`')->fetchAll(PDO::FETCH_COLUMN);
    if (!in_array('extra_guests', $itemColumns, true) || !in_array('extra_bedding_fee', $itemColumns, true)) {
        $pdo->exec("
            ALTER TABLE `booking_items`
            ADD COLUMN IF NOT EXISTS `extra_guests` TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER `guests_allocated`,
            ADD COLUMN IF NOT EXISTS `extra_bedding_fee` DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER `extra_guests`
        ");
    }

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `booking_logs` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `booking_ref` VARCHAR(40) NOT NULL,
          `action` VARCHAR(80) NOT NULL,
          `details` VARCHAR(500) NOT NULL,
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_booking_logs_ref` (`booking_ref`),
          KEY `idx_booking_logs_created` (`created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    // Backfill `booking_items` for any existing bookings without items
    $pdo->exec("
        INSERT INTO `booking_items` (`booking_id`, `suite_code`, `guests_allocated`, `nightly_rate`, `subtotal`)
        SELECT b.`id`, b.`suite_code`, b.`total_guests`, s.`nightly_rate`, b.`total_price`
        FROM `bookings` b
        INNER JOIN `suites` s ON s.`suite_code` = b.`suite_code`
        LEFT JOIN `booking_items` bi ON bi.`booking_id` = b.`id`
        WHERE bi.`id` IS NULL AND b.`suite_code` IS NOT NULL
    ");
}

function insertAuditLog(PDO $pdo, string $bookingRef, string $action, string $details): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO booking_logs (booking_ref, action, details) VALUES (:booking_ref, :action, :details)'
    );
    $stmt->execute([
        ':booking_ref' => mb_substr($bookingRef, 0, 40),
        ':action'      => mb_substr($action, 0, 80),
        ':details'     => mb_substr($details, 0, 500),
    ]);
}

function bookingItemBedding(array $item, int $nights): array
{
    $extra = (int) $item['extra_guests'];
    $fee = (float) $item['extra_bedding_fee'];
    if ($extra > 0 && $fee > 0) {
        return [$extra, $fee];
    }

    // Older guest bookings stored the surcharge only in the line subtotal.
    $candidateGuests = $extra ?: max(0, (int) $item['guests_allocated'] - (int) $item['max_guests']);
    $deltaCents = (int) round((float) $item['subtotal'] * 100)
        - (int) round((float) $item['nightly_rate'] * 100) * $nights;
    if ($candidateGuests > 0 && $deltaCents === $candidateGuests * $nights * 3500
        && ($fee === 0.0 || (int) round($fee * 100) === $deltaCents)) {
        return [$candidateGuests, $deltaCents / 100];
    }

    return [$extra, $fee];
}

/**
 * Returns a configured PDO connection to the `"hotelbookingsystem"` database.
 * Automatically initializes the database and schema from database.sql if absent.
 */
function getDatabaseConnection(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $host = getenv('DB_HOST') ?: '127.0.0.1';
    $port = getenv('DB_PORT') ?: '3306';
    $dbName = getenv('DB_NAME') ?: 'hotelbookingsystem';
    $user = getenv('DB_USER') ?: 'root';
    $pass = getenv('DB_PASS') !== false ? getenv('DB_PASS') : '';

    $options = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ];

    try {
        $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, $dbName);
        $pdo = new PDO($dsn, $user, $pass, $options);
    } catch (PDOException $e) {
        $serverDsn = sprintf('mysql:host=%s;port=%s;charset=utf8mb4', $host, $port);
        $pdo = new PDO($serverDsn, $user, $pass, $options);
        $sqlFile = __DIR__ . DIRECTORY_SEPARATOR . 'database.sql';
        if (is_readable($sqlFile)) {
            $sql = file_get_contents($sqlFile);
            if ($sql !== false) {
                $pdo->exec($sql);
            }
        }
        $pdo->exec('USE `' . str_replace('`', '``', $dbName) . '`');
    }

    ensureUpgradedSchema($pdo);
    return $pdo;
}
