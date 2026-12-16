-- Database: `hotelbookingsystem`
-- Complete 3NF Schema & Initial Seed Data for Noche Viva · Havana Residences Booking System
-- Fresh installs provision the first staff account from MOSTAR_INITIAL_ADMIN_PASSWORD_HASH.

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS `hotelbookingsystem`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `hotelbookingsystem`;

-- 1. Suites catalog (3NF: atomic wing in `kicker`, amenities & gallery normalized to child tables)
CREATE TABLE IF NOT EXISTS `suites` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `suite_code` VARCHAR(40) NOT NULL,
  `kicker` VARCHAR(80) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `nightly_rate` DECIMAL(10, 2) NOT NULL,
  `pin_icon_url` VARCHAR(500) NOT NULL,
  `max_guests` TINYINT UNSIGNED NOT NULL DEFAULT 4,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `is_available` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_suites_code` (`suite_code`),
  CONSTRAINT `chk_suites_rate` CHECK (`nightly_rate` >= 0),
  CONSTRAINT `chk_suites_max_guests` CHECK (`max_guests` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1a. Normalized suite amenities (1NF)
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1b. Normalized suite gallery images (1NF)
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Guests entity (3NF: eliminates transitive guest_name/email/phone duplication on bookings)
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Master transaction table `bookings` (3NF: references `guests(id)`, suite allocations live in `booking_items`)
CREATE TABLE IF NOT EXISTS `bookings` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `booking_ref` CHAR(36) NOT NULL,
  `guest_id` INT UNSIGNED NOT NULL,
  `check_in` DATE NOT NULL,
  `check_out` DATE NOT NULL,
  `total_nights` SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  `total_guests` TINYINT UNSIGNED NOT NULL DEFAULT 2,
  `check_in_time` VARCHAR(20) NOT NULL DEFAULT '03:00 PM',
  `check_out_time` VARCHAR(20) NOT NULL DEFAULT '11:00 AM',
  `total_price` DECIMAL(10, 2) NOT NULL,
  `status` ENUM('Confirmed', 'Pending', 'Checked-In', 'Checked-Out', 'Cancelled') NOT NULL DEFAULT 'Confirmed',
  `special_requests` VARCHAR(255) NOT NULL DEFAULT '',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bookings_ref` (`booking_ref`),
  KEY `idx_bookings_guest` (`guest_id`),
  KEY `idx_bookings_status` (`status`),
  KEY `idx_bookings_dates_status` (`check_in`, `check_out`, `status`),
  CONSTRAINT `fk_bookings_guest`
    FOREIGN KEY (`guest_id`) REFERENCES `guests` (`id`)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT `chk_bookings_dates` CHECK (`check_out` > `check_in`),
  CONSTRAINT `chk_bookings_nights` CHECK (`total_nights` >= 1),
  CONSTRAINT `chk_bookings_guests` CHECK (`total_guests` >= 1),
  CONSTRAINT `chk_bookings_price` CHECK (`total_price` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Itemized suites junction table `booking_items` (resolves M:N bookings <-> suites)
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
    ON DELETE RESTRICT,
  CONSTRAINT `chk_booking_items_guests` CHECK (`guests_allocated` >= 1),
  CONSTRAINT `chk_booking_items_rate` CHECK (`nightly_rate` >= 0),
  CONSTRAINT `chk_booking_items_subtotal` CHECK (`subtotal` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Staff / Admin accounts
CREATE TABLE IF NOT EXISTS `admin_users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(60) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `full_name` VARCHAR(120) NOT NULL,
  `role` VARCHAR(60) NOT NULL DEFAULT 'Operations Director',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admin_users_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Audit logs (links to `bookings` and `admin_users` when applicable; retains `booking_ref` for suite/deleted-booking history)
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
  KEY `idx_booking_logs_created` (`created_at`),
  CONSTRAINT `fk_booking_logs_booking`
    FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`)
    ON UPDATE CASCADE
    ON DELETE SET NULL,
  CONSTRAINT `fk_booking_logs_admin`
    FOREIGN KEY (`admin_id`) REFERENCES `admin_users` (`id`)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Normalized payment & refund ledger (3NF: 1:N against bookings; balances derived from ledger)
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
  CONSTRAINT `fk_payments_booking`
    FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT `fk_payments_admin`
    FOREIGN KEY (`admin_id`) REFERENCES `admin_users` (`id`)
    ON UPDATE CASCADE
    ON DELETE SET NULL,
  CONSTRAINT `chk_payments_amount` CHECK (`amount` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Date-range maintenance & operational blocks (3NF: half-open [start_date, end_date) per suite)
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
  CONSTRAINT `fk_suite_blocks_suite`
    FOREIGN KEY (`suite_code`) REFERENCES `suites` (`suite_code`)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT `fk_suite_blocks_admin`
    FOREIGN KEY (`admin_id`) REFERENCES `admin_users` (`id`)
    ON UPDATE CASCADE
    ON DELETE SET NULL,
  CONSTRAINT `chk_suite_blocks_dates` CHECK (`end_date` > `start_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed initial suites (Noche Viva · Havana Residences)
INSERT INTO `suites` (
  `suite_code`, `kicker`, `name`, `description`, `nightly_rate`, `pin_icon_url`, `max_guests`, `is_active`, `is_available`
) VALUES
  (
    'malecon-terrace',
    'Oceanfront Wing',
    'Malecón Terrace Suite',
    'Private colonial balcony overlooking the moonlit Malecón seawall with morning cortado service.',
    240.00,
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png',
    4,
    1,
    1
  ),
  (
    'habana-vieja',
    'Old Quarter',
    'Habana Vieja Loft',
    'Mahogany-beamed colonial loft above lantern-lit cobblestones and live son cubana clubs.',
    185.00,
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230442_140bc25b-b165-4249-904a-f708bff6970e.png',
    3,
    1,
    1
  ),
  (
    'capitolio-penthouse',
    'Skyline Wing',
    'Capitolio Rooftop Penthouse',
    'Top-floor candlelit sanctuary with arched stone loggia framing the glowing Havana skyline.',
    310.00,
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230448_825949c9-ccdb-4857-b4a6-e349eccc9010.png',
    4,
    1,
    1
  ),
  (
    'prado-courtyard',
    'Colonial Villa',
    'Paseo del Prado Courtyard',
    'Restored 18th-century residence with palm-shaded courtyard, twilight plunge pool, and lounge.',
    275.00,
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png',
    6,
    1,
    1
  ),
  (
    'vedado-studio',
    'Art Deco Wing',
    'Vedado Velvet Studio',
    'Intimate 1950s Art Deco studio with crimson velvet seating, brass lamps, and evening terrace.',
    150.00,
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230442_140bc25b-b165-4249-904a-f708bff6970e.png',
    2,
    1,
    1
  )
ON DUPLICATE KEY UPDATE
  `suite_code` = VALUES(`suite_code`);

-- Seed normalized suite amenities
INSERT IGNORE INTO `suite_amenities` (`suite_id`, `amenity`, `sort_order`)
SELECT s.`id`, a.`amenity`, a.`sort_order`
FROM `suites` s
JOIN (
  SELECT 'malecon-terrace' AS code, '68 m² Seafront Balcony' AS amenity, 1 AS sort_order UNION ALL
  SELECT 'malecon-terrace', 'Direct Malecón Horizon View', 2 UNION ALL
  SELECT 'malecon-terrace', 'Artisan Cuban Breakfast', 3 UNION ALL
  SELECT 'malecon-terrace', 'Private Rainfall Plunge Bath', 4 UNION ALL
  SELECT 'habana-vieja', '54 m² Mahogany Loft', 1 UNION ALL
  SELECT 'habana-vieja', 'Lantern Street Balcony', 2 UNION ALL
  SELECT 'habana-vieja', 'Curated Cuban Rum Cabinet', 3 UNION ALL
  SELECT 'habana-vieja', 'Acoustic Cedar Louvers', 4 UNION ALL
  SELECT 'capitolio-penthouse', '86 m² Rooftop Sanctuary', 1 UNION ALL
  SELECT 'capitolio-penthouse', '360° Old Havana Night Skyline', 2 UNION ALL
  SELECT 'capitolio-penthouse', 'Private Sunset & Rum Deck', 3 UNION ALL
  SELECT 'capitolio-penthouse', 'Dedicated Night Concierge', 4 UNION ALL
  SELECT 'prado-courtyard', '115 m² Walled Courtyard', 1 UNION ALL
  SELECT 'prado-courtyard', 'Candlelit Palm Plunge Pool', 2 UNION ALL
  SELECT 'prado-courtyard', 'Restored Colonial Parlor', 3 UNION ALL
  SELECT 'prado-courtyard', 'Private Patio Dining Table', 4 UNION ALL
  SELECT 'vedado-studio', '42 m² Art Deco Studio', 1 UNION ALL
  SELECT 'vedado-studio', 'Curated Cuban Jazz Vinyl Set', 2 UNION ALL
  SELECT 'vedado-studio', 'Brass-Louvered Night Terrace', 3 UNION ALL
  SELECT 'vedado-studio', 'Artisan Espresso & Rum Tray', 4
) a ON a.`code` = s.`suite_code`;

-- Seed normalized suite gallery images
INSERT INTO `suite_images` (`suite_id`, `image_url`, `sort_order`)
SELECT s.`id`, i.`image_url`, i.`sort_order`
FROM `suites` s
JOIN (
  SELECT 'malecon-terrace' AS code, 'assets/suites/malecon_terrace.jpg' AS image_url, 1 AS sort_order UNION ALL
  SELECT 'malecon-terrace', 'assets/hero/noche-rooftop.jpg', 2 UNION ALL
  SELECT 'habana-vieja', 'assets/suites/habana_vieja_loft.jpg', 1 UNION ALL
  SELECT 'habana-vieja', 'assets/hero/noche-street.jpg', 2 UNION ALL
  SELECT 'capitolio-penthouse', 'assets/suites/capitolio_penthouse.jpg', 1 UNION ALL
  SELECT 'capitolio-penthouse', 'assets/hero/noche-sky.jpg', 2 UNION ALL
  SELECT 'prado-courtyard', 'assets/suites/prado_courtyard.jpg', 1 UNION ALL
  SELECT 'prado-courtyard', 'assets/hero/noche-rooftop.jpg', 2 UNION ALL
  SELECT 'vedado-studio', 'assets/suites/vedado_studio.jpg', 1 UNION ALL
  SELECT 'vedado-studio', 'assets/hero/noche-street.jpg', 2
) i ON i.`code` = s.`suite_code`
WHERE NOT EXISTS (
  SELECT 1 FROM `suite_images` si WHERE si.`suite_id` = s.`id`
);
