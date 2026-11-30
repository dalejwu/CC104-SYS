-- Database: `hotelbookingsystem`
-- Complete Schema & Initial Seed Data for Mostar City Heritage Hotel Booking System

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS `hotelbookingsystem`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `hotelbookingsystem`;

CREATE TABLE IF NOT EXISTS `suites` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `suite_code` VARCHAR(40) NOT NULL,
  `kicker` VARCHAR(80) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `nightly_rate` DECIMAL(10, 2) NOT NULL,
  `pin_icon_url` VARCHAR(500) NOT NULL,
  `max_guests` TINYINT UNSIGNED NOT NULL DEFAULT 4,
  `amenities` TEXT NULL,
  `gallery_json` TEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `is_available` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_suites_code` (`suite_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Alter `suites` for existing installations
ALTER TABLE `suites`
  ADD COLUMN IF NOT EXISTS `amenities` TEXT NULL AFTER `max_guests`,
  ADD COLUMN IF NOT EXISTS `gallery_json` TEXT NULL AFTER `amenities`,
  ADD COLUMN IF NOT EXISTS `is_active` TINYINT(1) NOT NULL DEFAULT 1 AFTER `gallery_json`;

-- Master transaction table `bookings`
CREATE TABLE IF NOT EXISTS `bookings` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `booking_ref` CHAR(36) NOT NULL,
  `suite_code` VARCHAR(40) NULL DEFAULT NULL,
  `guest_name` VARCHAR(120) NOT NULL,
  `guest_email` VARCHAR(160) NOT NULL,
  `guest_phone` VARCHAR(40) NOT NULL DEFAULT '',
  `check_in` DATE NOT NULL,
  `check_out` DATE NOT NULL,
  `total_nights` SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  `total_guests` TINYINT UNSIGNED NOT NULL DEFAULT 2,
  `check_in_time` VARCHAR(20) NOT NULL DEFAULT '15:00 (3:00 PM)',
  `check_out_time` VARCHAR(20) NOT NULL DEFAULT '11:00 (11:00 AM)',
  `guests` TINYINT UNSIGNED NOT NULL DEFAULT 2,
  `nights` SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  `total_price` DECIMAL(10, 2) NOT NULL,
  `status` ENUM('Confirmed', 'Pending', 'Checked-In', 'Checked-Out', 'Cancelled') NOT NULL DEFAULT 'Confirmed',
  `special_requests` VARCHAR(255) NOT NULL DEFAULT '',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bookings_ref` (`booking_ref`),
  KEY `idx_bookings_suite` (`suite_code`),
  KEY `idx_bookings_status` (`status`),
  KEY `idx_bookings_dates` (`check_in`, `check_out`),
  KEY `idx_bookings_dates_status` (`check_in`, `check_out`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Alter `bookings` for existing installations
ALTER TABLE `bookings`
  MODIFY COLUMN `suite_code` VARCHAR(40) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `guest_phone` VARCHAR(40) NOT NULL DEFAULT '' AFTER `guest_email`,
  ADD COLUMN IF NOT EXISTS `total_nights` SMALLINT UNSIGNED NOT NULL DEFAULT 1 AFTER `check_out`,
  ADD COLUMN IF NOT EXISTS `total_guests` TINYINT UNSIGNED NOT NULL DEFAULT 2 AFTER `total_nights`,
  ADD COLUMN IF NOT EXISTS `check_in_time` VARCHAR(20) NOT NULL DEFAULT '03:00 PM' AFTER `total_guests`,
  ADD COLUMN IF NOT EXISTS `check_out_time` VARCHAR(20) NOT NULL DEFAULT '11:00 AM' AFTER `check_in_time`,
  ADD INDEX IF NOT EXISTS `idx_bookings_dates_status` (`check_in`, `check_out`, `status`);

-- Itemized suites table `booking_items`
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Alter `booking_items` for existing installations
ALTER TABLE `booking_items`
  ADD COLUMN IF NOT EXISTS `extra_guests` TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER `guests_allocated`,
  ADD COLUMN IF NOT EXISTS `extra_bedding_fee` DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER `extra_guests`;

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

CREATE TABLE IF NOT EXISTS `booking_logs` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `booking_ref` VARCHAR(40) NOT NULL,
  `action` VARCHAR(80) NOT NULL,
  `details` VARCHAR(500) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_booking_logs_ref` (`booking_ref`),
  KEY `idx_booking_logs_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `suites` (
  `suite_code`, `kicker`, `name`, `description`, `nightly_rate`, `pin_icon_url`, `max_guests`, `amenities`, `gallery_json`, `is_active`, `is_available`
) VALUES
  (
    'stari-most',
    'Bridge View · €240/nt',
    'Stari Most Suite',
    'Private stone terrace overlooking the Neretva arch with breakfast.',
    240.00,
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png',
    4,
    '68 m² Riverfront Loggia,Direct Stari Most Arch View,Artisan Bosnian Breakfast,Private Hammam Steam Bath',
    '["https://raft-blast-61784561.figma.site/_assets/v11/c6a6d8ef49bca43f708aa852692942c45ec950d4.png","https://raft-blast-61784561.figma.site/_assets/v11/ba75252bab2b1c510987b74837770f7bc8a6b2d4.png"]',
    1,
    1
  ),
  (
    'kujundziluk',
    'Bazaar Wing · €185/nt',
    'Kujundziluk Loft',
    'Artisanal timber loft above the historic copper bazaar lane.',
    185.00,
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230442_140bc25b-b165-4249-904a-f708bff6970e.png',
    3,
    '54 m² Timber Duplex,Old Bazaar Cobblestone View,Handcrafted Copper Coffee Bar,Soundproofed Heritage Shutters',
    '["https://raft-blast-61784561.figma.site/_assets/v11/864afe00e41e2fa20a5aa546e15cb807e0f81384.png","https://raft-blast-61784561.figma.site/_assets/v11/7536d7b60a1fce482cf6edf3f0bffd3bad5d0f8a.png"]',
    1,
    1
  ),
  (
    'koski-suite',
    'Penthouse · €310/nt',
    'Koski Panorama Suite',
    'Top-floor sanctuary with minaret and emerald river views.',
    310.00,
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230448_825949c9-ccdb-4857-b4a6-e349eccc9010.png',
    4,
    '86 m² Rooftop Sanctuary,360° Emerald Neretva Panorama,Private Minaret Viewing Deck,Dedicated Heritage Concierge',
    '["https://raft-blast-61784561.figma.site/_assets/v11/8a7f8af50e0ce92ec2e228e7b0b4112178c51cf1.png","https://raft-blast-61784561.figma.site/_assets/v11/392db6a6a6b98e868bd7f8d3f55bb719d51e5028.png"]',
    1,
    1
  ),
  (
    'kajtaz-villa',
    'Ottoman Villa · €275/nt',
    'Kajtaz Courtyard',
    'Preserved 16th-century residence with walled courtyard garden.',
    275.00,
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png',
    6,
    '115 m² Walled Estate,Secluded Stone Fountain Garden,Authentic Ottoman Divan Salon,Private Family Dining Loggia',
    '["https://raft-blast-61784561.figma.site/_assets/v11/ba75252bab2b1c510987b74837770f7bc8a6b2d4.png","https://raft-blast-61784561.figma.site/_assets/v11/864afe00e41e2fa20a5aa546e15cb807e0f81384.png"]',
    1,
    1
  ),
  (
    'neretva-studio',
    'Riverfront · €150/nt',
    'Neretva Cliff Studio',
    'Quiet cliffside studio cantilevered above the emerald water.',
    150.00,
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230442_140bc25b-b165-4249-904a-f708bff6970e.png',
    2,
    '42 m² Cliffside Studio,Cantilevered River Balcony,Direct Emerald Water Steps,Artisan Pomegranate & Wine Tray',
    '["https://raft-blast-61784561.figma.site/_assets/v11/16b5007d9c93971e26ffe4e0e3e37946f6bd538c.png","https://raft-blast-61784561.figma.site/_assets/v11/c6a6d8ef49bca43f708aa852692942c45ec950d4.png"]',
    1,
    1
  )
ON DUPLICATE KEY UPDATE
  `kicker` = VALUES(`kicker`),
  `name` = VALUES(`name`),
  `description` = VALUES(`description`),
  `nightly_rate` = VALUES(`nightly_rate`),
  `pin_icon_url` = VALUES(`pin_icon_url`),
  `max_guests` = VALUES(`max_guests`),
  `amenities` = VALUES(`amenities`),
  `gallery_json` = VALUES(`gallery_json`),
  `is_active` = VALUES(`is_active`),
  `is_available` = VALUES(`is_available`);

INSERT INTO `admin_users` (`username`, `password_hash`, `full_name`, `role`) VALUES
  ('admin', '$2y$12$dc.LgVRqfAkeJN0Cl.L7bOTMrAYPQSzvUgntNBFozlxxhfhw5ilde', 'Dale Pana', 'Operations Director')
ON DUPLICATE KEY UPDATE
  `password_hash` = VALUES(`password_hash`),
  `full_name` = VALUES(`full_name`),
  `role` = VALUES(`role`);
