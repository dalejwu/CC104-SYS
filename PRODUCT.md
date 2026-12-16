# PRODUCT.md — Noche Viva · Havana Residences Booking & Operations System

## 1. Product Overview & Domain Context
**Noche Viva** manages five restored colonial and Art Deco boutique residences across Old Havana and the Malecón waterfront in Havana, Cuba. The system provides:
1. **Guest Residences Portal (`index.html` + `api.php`)**: Nocturnal Havana scrollytelling showcase, live suite catalog, interactive multi-suite occupancy calendar, self-service booking management, and printable confirmation folios (`NV-XXXX`).
2. **Staff Operations Portal (`login.html` + `admin.html` + `admin-api.php`)**: Authenticated front-desk console for managing arrivals, departures, walk-in reservations, suite nightly rates, maintenance availability, guest history, and audit logs.

## 2. Five Signature Suites
1. **Malecón Terrace Suite** (`malecon-terrace`) — Oceanfront Wing · €240/nt · Max 4 guests
2. **Habana Vieja Loft** (`habana-vieja`) — Old Quarter · €185/nt · Max 3 guests
3. **Capitolio Rooftop Penthouse** (`capitolio-penthouse`) — Skyline Wing · €310/nt · Max 4 guests
4. **Paseo del Prado Courtyard** (`prado-courtyard`) — Colonial Villa · €275/nt · Max 6 guests
5. **Vedado Velvet Studio** (`vedado-studio`) — Art Deco Wing · €150/nt · Max 2 guests

## 3. Core Data Architecture (3NF MySQL `hotelbookingsystem`)
- `suites`, `suite_amenities`, `suite_images`: Normalized catalog (1NF repeating attributes separated)
- `guests`: Deduplicated guest entity (3NF)
- `bookings` + `booking_items`: Multi-suite M:N transaction ledger with `SELECT ... FOR UPDATE` double-booking lock and `ON UPDATE CASCADE` suite code integrity
- `admin_users` + `booking_logs`: Bcrypt-hashed staff accounts and complete operational audit trail
