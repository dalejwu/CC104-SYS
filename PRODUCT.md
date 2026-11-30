# PRODUCT.md — Mostar City Heritage Hotel Booking & Admin Operations System

## 1. Product Overview & Domain Context
Mostar City Heritage Hotel Booking System manages five restored riverfront sanctuaries overlooking the Stari Most arch and Neretva River in Mostar, Bosnia and Herzegovina. The system provides:
1. **Guest Sanctuary Portal (`index.html` + `api.php`)**: Scrollytelling showcase and self-service room reservation portal.
2. **Admin Operations Portal (`admin.html` + `admin-api.php`)**: Sidebar-driven hotel operations workspace for front-desk staff and management to oversee arrivals, departures, reservations, suite nightly rates, maintenance availability, guest history, and audit logs.

## 2. Target Audience & Visitor Mode
- **Primary Users**: Hotel General Manager, Front-Desk Concierge, and Revenue Operations Staff.
- **Visitor Mode**: `Operate` — high scanability, 1-click check-in/check-out actions, debounced search, instant rate adjustments, and complete auditability.

## 3. P0 Feature Matrix (Admin Operations Portal)
- **Sidebar Shell & Navigation**:
  - 260px fixed/collapsible `.admin-sidebar` with mobile drawer (`< 1024px`), brand header with live status dot, 5 view routes (`#dashboard`, `#reservations`, `#suites`, `#guests`, `#logs`), and footer with authenticated admin identity, role badge, and logout trigger.
- **View 1: Dashboard (`#dashboard`)**:
  - 4-card KPI strip: Gross Revenue (`€`), Active Bookings, Occupancy Rate (out of 5 suites), and Pending Requests.
  - Today's Arrivals and Today's Departures panels with 1-click Check-In and Check-Out actions.
- **View 2: Reservations (`#reservations`)**:
  - Sortable datagrid with debounced search (`MST-XXXX`, guest name, email, suite).
  - Status filter bar (`All`, `Confirmed`, `Checked-In`, `Checked-Out`, `Pending`, `Cancelled`).
  - "New Walk-In Reservation" modal, "Edit Reservation" slide-over drawer, and "Export CSV" download.
- **View 3: Suites & Rates (`#suites`)**:
  - Operational cards for all 5 heritage suites (`stari-most`, `kujundziluk`, `koski-suite`, `kajtaz-villa`, `neretva-studio`) with inline nightly rate editing and maintenance availability switches.
- **View 4: Guests Directory (`#guests`)**:
  - Aggregated guest profiles with stay count, cumulative spend (`€`), latest suite, and 1-click repeat booking trigger.
- **View 5: Audit Logs (`#logs`)**:
  - Chronological ledger of booking creations, status transitions, reservation edits, and suite rate/availability changes stored in `booking_logs`.

## 4. Data Entities & Security Architecture
- **Database (`hotelbookingsystem`)**:
  - `suites`: 5 heritage suites with `nightly_rate` and `is_available` flag.
  - `bookings`: Guest stays with `MST-XXXX` reference codes, dates (`check_in`, `check_out`, 1–90 nights), and 5 lifecycle statuses.
  - `admin_users`: Authenticated staff accounts with bcrypt `password_hash` and role metadata.
  - `booking_logs`: Immutable operational audit trail (`booking_ref`, `action`, `details`, `created_at`).
- **Security Controls**:
  - Server-side session authentication via `$_SESSION['admin_id']`.
  - Synchronizer CSRF token validation (`hash_equals`) on every `POST` mutation.
  - 100% PDO prepared statements (`PDO::ATTR_EMULATE_PREPARES => false`) and explicit database transactions.
