<?php
declare(strict_types=1);

ini_set('display_errors', '0');
error_reporting(E_ALL);

/**
 * Ensures the 3NF schema, normalized child tables, foreign keys,
 * check constraints, and migrated data exist on the active database.
 */
function ensureUpgradedSchema(PDO $pdo): void
{
    static $migrated = false;
    if ($migrated) {
        return;
    }
    $migrated = true;

    // 1. Create normalized 3NF child & entity tables if absent
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `suite_amenities` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `suite_id` INT UNSIGNED NOT NULL,
          `amenity` VARCHAR(120) NOT NULL,
          `sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
          PRIMARY KEY (`id`),
          UNIQUE KEY `uq_suite_amenity` (`suite_id`, `amenity`),
          KEY `idx_suite_amenities_order` (`suite_id`, `sort_order`),
          CONSTRAINT `fk_suite_amenities_suite`
            FOREIGN KEY (`suite_id`) REFERENCES `suites` (`id`)
            ON UPDATE CASCADE
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `suite_images` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `suite_id` INT UNSIGNED NOT NULL,
          `image_url` VARCHAR(500) NOT NULL,
          `sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
          PRIMARY KEY (`id`),
          KEY `idx_suite_images_suite` (`suite_id`, `sort_order`),
          CONSTRAINT `fk_suite_images_suite`
            FOREIGN KEY (`suite_id`) REFERENCES `suites` (`id`)
            ON UPDATE CASCADE
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `guests` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `full_name` VARCHAR(120) NOT NULL,
          `email` VARCHAR(160) NOT NULL,
          `phone` VARCHAR(40) NOT NULL DEFAULT '',
          `owner_hash` BINARY(32) NULL,
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `uq_guests_email` (`email`),
          KEY `idx_guests_owner_hash` (`owner_hash`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    // 2. Migrate `suites` columns (`amenities`, `gallery_json`, `kicker`) into 1NF/3NF
    $suiteCols = [];
    foreach ($pdo->query('SHOW COLUMNS FROM `suites`') as $row) {
        $suiteCols[$row['Field']] = true;
    }
    if (!isset($suiteCols['is_active'])) {
        $pdo->exec('ALTER TABLE `suites` ADD COLUMN `is_active` TINYINT(1) NOT NULL DEFAULT 1 AFTER `max_guests`');
    }
    if (!isset($suiteCols['is_available'])) {
        $pdo->exec('ALTER TABLE `suites` ADD COLUMN `is_available` TINYINT(1) NOT NULL DEFAULT 1 AFTER `is_active`');
    }

    if (isset($suiteCols['amenities']) || isset($suiteCols['gallery_json'])) {
        $selectCols = ['id', 'suite_code', 'kicker'];
        if (isset($suiteCols['amenities'])) {
            $selectCols[] = 'amenities';
        }
        if (isset($suiteCols['gallery_json'])) {
            $selectCols[] = 'gallery_json';
        }
        $insAmenity = $pdo->prepare('INSERT IGNORE INTO `suite_amenities` (`suite_id`, `amenity`, `sort_order`) VALUES (?, ?, ?)');
        $chkImages  = $pdo->prepare('SELECT COUNT(*) FROM `suite_images` WHERE `suite_id` = ?');
        $insImage   = $pdo->prepare('INSERT INTO `suite_images` (`suite_id`, `image_url`, `sort_order`) VALUES (?, ?, ?)');

        foreach ($pdo->query('SELECT ' . implode(', ', $selectCols) . ' FROM `suites`') as $sRow) {
            $sId = (int) $sRow['id'];
            if (!empty($sRow['amenities'])) {
                $parts = array_values(array_filter(array_map('trim', explode(',', (string) $sRow['amenities']))));
                foreach ($parts as $idx => $item) {
                    $insAmenity->execute([$sId, mb_substr($item, 0, 120), $idx + 1]);
                }
            }
            if (!empty($sRow['gallery_json'])) {
                $chkImages->execute([$sId]);
                if ((int) $chkImages->fetchColumn() === 0) {
                    $urls = json_decode((string) $sRow['gallery_json'], true);
                    if (is_array($urls)) {
                        $order = 1;
                        foreach ($urls as $url) {
                            if (is_string($url) && trim($url) !== '') {
                                $insImage->execute([$sId, mb_substr(trim($url), 0, 500), $order++]);
                            }
                        }
                    }
                }
            }
        }
        if (isset($suiteCols['amenities'])) {
            $pdo->exec('ALTER TABLE `suites` DROP COLUMN `amenities`');
        }
        if (isset($suiteCols['gallery_json'])) {
            $pdo->exec('ALTER TABLE `suites` DROP COLUMN `gallery_json`');
        }
    }

    // Strip embedded price from `suites.kicker` (remove update anomaly)
    $updKicker = $pdo->prepare('UPDATE `suites` SET `kicker` = ? WHERE `id` = ?');
    foreach ($pdo->query('SELECT `id`, `kicker` FROM `suites`') as $kRow) {
        $rawKicker = (string) $kRow['kicker'];
        if (str_contains($rawKicker, '·')) {
            $wing = trim(explode('·', $rawKicker, 2)[0]);
            if ($wing !== '') {
                $updKicker->execute([mb_substr($wing, 0, 80), (int) $kRow['id']]);
            }
        }
    }

    // 3. Ensure `booking_items` exists before migrating `bookings`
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
        $pdo->exec('
            ALTER TABLE `booking_items`
            ADD COLUMN IF NOT EXISTS `extra_guests` TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER `guests_allocated`,
            ADD COLUMN IF NOT EXISTS `extra_bedding_fee` DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER `extra_guests`
        ');
    }

    // 4. Migrate `bookings` to 3NF (`guest_id` FK -> `guests`, drop redundant columns)
    $bookingCols = [];
    foreach ($pdo->query('SHOW COLUMNS FROM `bookings`') as $row) {
        $bookingCols[$row['Field']] = $row;
    }

    if (!isset($bookingCols['total_nights'])) {
        $pdo->exec('ALTER TABLE `bookings` ADD COLUMN `total_nights` SMALLINT UNSIGNED NOT NULL DEFAULT 1 AFTER `check_out`');
        if (isset($bookingCols['nights'])) {
            $pdo->exec('UPDATE `bookings` SET `total_nights` = GREATEST(1, `nights`)');
        }
    }
    if (!isset($bookingCols['total_guests'])) {
        $pdo->exec('ALTER TABLE `bookings` ADD COLUMN `total_guests` TINYINT UNSIGNED NOT NULL DEFAULT 2 AFTER `total_nights`');
        if (isset($bookingCols['guests'])) {
            $pdo->exec('UPDATE `bookings` SET `total_guests` = GREATEST(1, `guests`)');
        }
    }

    // Backfill `booking_items` for any legacy bookings referencing `bookings.suite_code`
    if (isset($bookingCols['suite_code'])) {
        $pdo->exec("
            INSERT INTO `booking_items` (`booking_id`, `suite_code`, `guests_allocated`, `nightly_rate`, `subtotal`)
            SELECT b.`id`, b.`suite_code`, GREATEST(1, b.`total_guests`), s.`nightly_rate`, b.`total_price`
            FROM `bookings` b
            INNER JOIN `suites` s ON s.`suite_code` = b.`suite_code`
            LEFT JOIN `booking_items` bi ON bi.`booking_id` = b.`id`
            WHERE bi.`id` IS NULL AND b.`suite_code` IS NOT NULL
        ");
    }

    if (!isset($bookingCols['guest_id'])) {
        $pdo->exec('ALTER TABLE `bookings` ADD COLUMN `guest_id` INT UNSIGNED NULL AFTER `booking_ref`');
    }

    if (isset($bookingCols['guest_email'])) {
        $hasOwnerHash = isset($bookingCols['guest_owner_hash']);
        $hasPhone     = isset($bookingCols['guest_phone']);
        $selectGuestSql = 'SELECT `id`, `guest_name`, `guest_email`'
            . ($hasPhone ? ', `guest_phone`' : ", '' AS `guest_phone`")
            . ($hasOwnerHash ? ', HEX(`guest_owner_hash`) AS `owner_hex`' : ', NULL AS `owner_hex`')
            . ' FROM `bookings` WHERE `guest_id` IS NULL';
        $updBookingGuest = $pdo->prepare('UPDATE `bookings` SET `guest_id` = ? WHERE `id` = ?');
        foreach ($pdo->query($selectGuestSql)->fetchAll() as $bRow) {
            $gId = upsertGuest(
                $pdo,
                (string) $bRow['guest_name'],
                (string) $bRow['guest_email'],
                (string) ($bRow['guest_phone'] ?? ''),
                !empty($bRow['owner_hex']) ? (string) $bRow['owner_hex'] : null
            );
            $updBookingGuest->execute([$gId, (int) $bRow['id']]);
        }
    }

    // Enforce NOT NULL + FK on `bookings.guest_id` if no orphan rows remain
    $nullGuests = (int) $pdo->query('SELECT COUNT(*) FROM `bookings` WHERE `guest_id` IS NULL')->fetchColumn();
    if ($nullGuests === 0) {
        if (isset($bookingCols['guest_id']) ? strtoupper((string) $bookingCols['guest_id']['Null']) === 'YES' : true) {
            $pdo->exec('ALTER TABLE `bookings` MODIFY COLUMN `guest_id` INT UNSIGNED NOT NULL');
        }
        $fkExists = $pdo->query("
            SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND CONSTRAINT_NAME = 'fk_bookings_guest'
        ")->fetchColumn();
        if ((int) $fkExists === 0) {
            $pdo->exec('
                ALTER TABLE `bookings`
                ADD INDEX `idx_bookings_guest` (`guest_id`),
                ADD CONSTRAINT `fk_bookings_guest`
                  FOREIGN KEY (`guest_id`) REFERENCES `guests` (`id`)
                  ON UPDATE CASCADE
                  ON DELETE RESTRICT
            ');
        }
    }

    // Drop any legacy foreign key on `bookings.suite_code` before dropping redundant columns
    if (isset($bookingCols['suite_code'])) {
        $legacyFks = $pdo->query("
            SELECT CONSTRAINT_NAME
            FROM information_schema.KEY_COLUMN_USAGE
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'bookings'
              AND COLUMN_NAME = 'suite_code'
              AND REFERENCED_TABLE_NAME IS NOT NULL
        ")->fetchAll(PDO::FETCH_COLUMN);
        foreach ($legacyFks as $fkName) {
            $pdo->exec("ALTER TABLE `bookings` DROP FOREIGN KEY `{$fkName}`");
        }
    }

    // Drop redundant / unnormalized columns & duplicate index on `bookings`
    $dropCols = ['suite_code', 'guest_name', 'guest_email', 'guest_phone', 'guest_owner_hash', 'guests', 'nights'];
    foreach ($dropCols as $col) {
        if (isset($bookingCols[$col])) {
            $pdo->exec("ALTER TABLE `bookings` DROP COLUMN `{$col}`");
        }
    }
    if ($pdo->query("SHOW INDEX FROM `bookings` WHERE Key_name = 'idx_bookings_suite'")->fetch()) {
        $pdo->exec('ALTER TABLE `bookings` DROP INDEX `idx_bookings_suite`');
    }
    if ($pdo->query("SHOW INDEX FROM `bookings` WHERE Key_name = 'idx_bookings_guest_owner'")->fetch()) {
        $pdo->exec('ALTER TABLE `bookings` DROP INDEX `idx_bookings_guest_owner`');
    }
    if ($pdo->query("SHOW INDEX FROM `bookings` WHERE Key_name = 'idx_bookings_dates'")->fetch()) {
        $pdo->exec('ALTER TABLE `bookings` DROP INDEX `idx_bookings_dates`');
    }
    if (!$pdo->query("SHOW INDEX FROM `bookings` WHERE Key_name = 'idx_bookings_dates_status'")->fetch()) {
        $pdo->exec('ALTER TABLE `bookings` ADD INDEX `idx_bookings_dates_status` (`check_in`, `check_out`, `status`)');
    }

    // 5. Ensure `booking_logs` has nullable `booking_id` & `admin_id` FKs
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `booking_logs` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `booking_id` INT UNSIGNED NULL DEFAULT NULL,
          `admin_id` INT UNSIGNED NULL DEFAULT NULL,
          `booking_ref` VARCHAR(40) NOT NULL,
          `action` VARCHAR(80) NOT NULL,
          `details` VARCHAR(500) NOT NULL,
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_booking_logs_booking` (`booking_id`),
          KEY `idx_booking_logs_admin` (`admin_id`),
          KEY `idx_booking_logs_ref` (`booking_ref`),
          KEY `idx_booking_logs_created` (`created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $logCols = [];
    foreach ($pdo->query('SHOW COLUMNS FROM `booking_logs`') as $row) {
        $logCols[$row['Field']] = true;
    }
    if (!isset($logCols['booking_id'])) {
        $pdo->exec('ALTER TABLE `booking_logs` ADD COLUMN `booking_id` INT UNSIGNED NULL DEFAULT NULL AFTER `id`, ADD INDEX `idx_booking_logs_booking` (`booking_id`)');
        $pdo->exec('UPDATE `booking_logs` l INNER JOIN `bookings` b ON b.`booking_ref` = l.`booking_ref` SET l.`booking_id` = b.`id`');
    }
    if (!isset($logCols['admin_id'])) {
        $pdo->exec('ALTER TABLE `booking_logs` ADD COLUMN `admin_id` INT UNSIGNED NULL DEFAULT NULL AFTER `booking_id`, ADD INDEX `idx_booking_logs_admin` (`admin_id`)');
    }

    $addFkIfMissing = static function (PDO $pdo, string $table, string $name, string $sql): void {
        $exists = $pdo->query("
            SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = '{$table}' AND CONSTRAINT_NAME = '{$name}'
        ")->fetchColumn();
        if ((int) $exists === 0) {
            $pdo->exec($sql);
        }
    };
    $addFkIfMissing($pdo, 'booking_logs', 'fk_booking_logs_booking', 'ALTER TABLE `booking_logs` ADD CONSTRAINT `fk_booking_logs_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON UPDATE CASCADE ON DELETE SET NULL');
    $addFkIfMissing($pdo, 'booking_logs', 'fk_booking_logs_admin', 'ALTER TABLE `booking_logs` ADD CONSTRAINT `fk_booking_logs_admin` FOREIGN KEY (`admin_id`) REFERENCES `admin_users` (`id`) ON UPDATE CASCADE ON DELETE SET NULL');

    // 6. Add CHECK constraints for domain integrity
    $addCheckIfMissing = static function (PDO $pdo, string $table, string $name, string $expr): void {
        $exists = $pdo->query("
            SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = '{$table}' AND CONSTRAINT_NAME = '{$name}'
        ")->fetchColumn();
        if ((int) $exists === 0) {
            try {
                $pdo->exec("ALTER TABLE `{$table}` ADD CONSTRAINT `{$name}` CHECK ({$expr})");
            } catch (PDOException $e) {
                // Ignore if an older MySQL build rejects CHECK syntax
            }
        }
    };
    $addCheckIfMissing($pdo, 'suites', 'chk_suites_rate', '`nightly_rate` >= 0');
    $addCheckIfMissing($pdo, 'suites', 'chk_suites_max_guests', '`max_guests` >= 1');
    $addCheckIfMissing($pdo, 'bookings', 'chk_bookings_dates', '`check_out` > `check_in`');
    $addCheckIfMissing($pdo, 'bookings', 'chk_bookings_nights', '`total_nights` >= 1');
    $addCheckIfMissing($pdo, 'bookings', 'chk_bookings_guests', '`total_guests` >= 1');
    $addCheckIfMissing($pdo, 'bookings', 'chk_bookings_price', '`total_price` >= 0');
    $addCheckIfMissing($pdo, 'booking_items', 'chk_booking_items_guests', '`guests_allocated` >= 1');
    $addCheckIfMissing($pdo, 'booking_items', 'chk_booking_items_rate', '`nightly_rate` >= 0');
    $addCheckIfMissing($pdo, 'booking_items', 'chk_booking_items_subtotal', '`subtotal` >= 0');
}

function formatSuiteKicker(string $wing, float $nightlyRate): string
{
    $cleanWing = trim(explode('·', $wing, 2)[0]);
    if ($cleanWing === '') {
        $cleanWing = 'Heritage Wing';
    }
    return sprintf('%s · €%d/nt', $cleanWing, (int) round($nightlyRate));
}

function fetchSuiteAmenitiesMap(PDO $pdo): array
{
    $map = [];
    $stmt = $pdo->query('SELECT `suite_id`, `amenity` FROM `suite_amenities` ORDER BY `suite_id` ASC, `sort_order` ASC, `id` ASC');
    foreach ($stmt->fetchAll() as $row) {
        $map[(int) $row['suite_id']][] = (string) $row['amenity'];
    }
    return $map;
}

function fetchSuiteImagesMap(PDO $pdo): array
{
    $map = [];
    $stmt = $pdo->query('SELECT `suite_id`, `image_url` FROM `suite_images` ORDER BY `suite_id` ASC, `sort_order` ASC, `id` ASC');
    foreach ($stmt->fetchAll() as $row) {
        $map[(int) $row['suite_id']][] = (string) $row['image_url'];
    }
    return $map;
}

function upsertGuest(PDO $pdo, string $fullName, string $email, string $phone = '', ?string $ownerHashHex = null): int
{
    $cleanEmail = strtolower(trim($email));
    $cleanName  = trim($fullName);
    $cleanPhone = trim($phone);

    $stmt = $pdo->prepare('
        INSERT INTO `guests` (`full_name`, `email`, `phone`, `owner_hash`)
        VALUES (:full_name, :email, :phone, UNHEX(:owner_hash))
        ON DUPLICATE KEY UPDATE
            `id`         = LAST_INSERT_ID(`id`),
            `full_name`  = VALUES(`full_name`),
            `phone`      = COALESCE(NULLIF(VALUES(`phone`), \'\'), `phone`),
            `owner_hash` = COALESCE(VALUES(`owner_hash`), `owner_hash`)
    ');
    $stmt->execute([
        ':full_name'  => mb_substr($cleanName, 0, 120),
        ':email'      => mb_substr($cleanEmail, 0, 160),
        ':phone'      => mb_substr($cleanPhone, 0, 40),
        ':owner_hash' => $ownerHashHex ?: null,
    ]);

    $id = (int) $pdo->lastInsertId();
    if ($id > 0) {
        return $id;
    }

    $lookup = $pdo->prepare('SELECT `id` FROM `guests` WHERE `email` = :email LIMIT 1');
    $lookup->execute([':email' => mb_substr($cleanEmail, 0, 160)]);
    return (int) $lookup->fetchColumn();
}

function insertAuditLog(
    PDO $pdo,
    string $bookingRef,
    string $action,
    string $details,
    ?int $bookingId = null,
    ?int $adminId = null
): void {
    $stmt = $pdo->prepare(
        'INSERT INTO `booking_logs` (`booking_id`, `admin_id`, `booking_ref`, `action`, `details`)
         VALUES (:booking_id, :admin_id, :booking_ref, :action, :details)'
    );
    $stmt->execute([
        ':booking_id'  => $bookingId,
        ':admin_id'    => $adminId,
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
