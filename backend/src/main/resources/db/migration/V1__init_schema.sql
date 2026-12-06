-- AssetFlow Initial PostgreSQL Schema
-- All monetary amounts use NUMERIC(12,2); timestamps use TIMESTAMPTZ (UTC).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Security: Roles & Permissions
CREATE TABLE roles (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(50)  NOT NULL,
    description VARCHAR(255),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_roles_name UNIQUE (name)
);

CREATE TABLE permissions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(100) NOT NULL,
    description VARCHAR(255),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_permissions_code UNIQUE (code)
);

CREATE TABLE role_permissions (
    role_id       UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

-- 2. Organization: Departments & Locations
CREATE TABLE departments (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(30)  NOT NULL,
    name        VARCHAR(120) NOT NULL,
    description TEXT,
    manager_id  UUID,
    version     BIGINT       NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_departments_code UNIQUE (code),
    CONSTRAINT uq_departments_name UNIQUE (name)
);

CREATE TABLE locations (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name           VARCHAR(150) NOT NULL,
    building       VARCHAR(100),
    floor          VARCHAR(50),
    office_address VARCHAR(255),
    description    TEXT,
    version        BIGINT       NOT NULL DEFAULT 0,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_locations_name UNIQUE (name)
);

-- 3. Employees
CREATE TABLE employees (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_code      VARCHAR(50)  NOT NULL,
    first_name         VARCHAR(100) NOT NULL,
    last_name          VARCHAR(100) NOT NULL,
    work_email         VARCHAR(255) NOT NULL,
    phone_number       VARCHAR(40),
    job_title          VARCHAR(120) NOT NULL,
    department_id      UUID         NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    office_location_id UUID         REFERENCES locations(id) ON DELETE SET NULL,
    employment_status  VARCHAR(30)  NOT NULL,
    hire_date          DATE         NOT NULL,
    terminated_at      DATE,
    version            BIGINT       NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_employees_code UNIQUE (employee_code),
    CONSTRAINT uq_employees_email UNIQUE (work_email),
    CONSTRAINT chk_employees_status CHECK (employment_status IN ('ACTIVE', 'INACTIVE', 'ON_LEAVE'))
);

ALTER TABLE departments
    ADD CONSTRAINT fk_departments_manager
    FOREIGN KEY (manager_id) REFERENCES employees(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX uq_employees_email_ci ON employees (LOWER(work_email));
CREATE INDEX idx_employees_department ON employees (department_id);
CREATE INDEX idx_employees_status ON employees (employment_status);
CREATE INDEX idx_employees_name ON employees (last_name, first_name);

-- 4. Users & Refresh Tokens
CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username      VARCHAR(100) NOT NULL,
    email         VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    employee_id   UUID         REFERENCES employees(id) ON DELETE SET NULL,
    enabled       BOOLEAN      NOT NULL DEFAULT TRUE,
    locked        BOOLEAN      NOT NULL DEFAULT FALSE,
    last_login_at TIMESTAMPTZ,
    version       BIGINT       NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_users_username UNIQUE (username),
    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT uq_users_employee UNIQUE (employee_id)
);

CREATE UNIQUE INDEX uq_users_username_ci ON users (LOWER(username));
CREATE UNIQUE INDEX uq_users_email_ci ON users (LOWER(email));

CREATE TABLE user_roles (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE refresh_tokens (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(128) NOT NULL,
    expires_at TIMESTAMPTZ  NOT NULL,
    revoked    BOOLEAN      NOT NULL DEFAULT FALSE,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_refresh_tokens_hash UNIQUE (token_hash)
);

CREATE INDEX idx_refresh_tokens_user_active ON refresh_tokens (user_id, revoked);

-- 5. Asset Categories & Assets
CREATE TABLE asset_categories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(50)  NOT NULL,
    name        VARCHAR(100) NOT NULL,
    description TEXT,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_asset_categories_code UNIQUE (code),
    CONSTRAINT uq_asset_categories_name UNIQUE (name)
);

CREATE TABLE assets (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_tag                VARCHAR(64)    NOT NULL,
    name                     VARCHAR(150)   NOT NULL,
    category_id              UUID           NOT NULL REFERENCES asset_categories(id) ON DELETE RESTRICT,
    manufacturer             VARCHAR(100)   NOT NULL,
    model                    VARCHAR(120)   NOT NULL,
    serial_number            VARCHAR(120),
    purchase_date            DATE,
    purchase_price           NUMERIC(12, 2),
    warranty_expiration_date DATE,
    supplier                 VARCHAR(150),
    condition                VARCHAR(30)    NOT NULL,
    status                   VARCHAR(30)    NOT NULL,
    location_id              UUID           REFERENCES locations(id) ON DELETE SET NULL,
    current_employee_id      UUID           REFERENCES employees(id) ON DELETE RESTRICT,
    notes                    TEXT,
    retired_at               TIMESTAMPTZ,
    version                  BIGINT         NOT NULL DEFAULT 0,
    created_at               TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at               TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_assets_asset_tag UNIQUE (asset_tag),
    CONSTRAINT chk_assets_price CHECK (purchase_price IS NULL OR purchase_price >= 0),
    CONSTRAINT chk_assets_condition CHECK (condition IN ('NEW', 'EXCELLENT', 'GOOD', 'FAIR', 'DAMAGED')),
    CONSTRAINT chk_assets_status CHECK (status IN ('AVAILABLE', 'ASSIGNED', 'IN_REPAIR', 'RETIRED', 'LOST'))
);

CREATE UNIQUE INDEX uq_assets_asset_tag_ci ON assets (LOWER(asset_tag));
CREATE UNIQUE INDEX uq_assets_serial_number ON assets (LOWER(serial_number)) WHERE serial_number IS NOT NULL;
CREATE INDEX idx_assets_status ON assets (status);
CREATE INDEX idx_assets_category ON assets (category_id);
CREATE INDEX idx_assets_location ON assets (location_id);
CREATE INDEX idx_assets_current_employee ON assets (current_employee_id);
CREATE INDEX idx_assets_warranty_expiration ON assets (warranty_expiration_date);

-- 6. Asset Assignments (Immutable History + Partial Unique Index for Active Assignment)
CREATE TABLE asset_assignments (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id             UUID        NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
    employee_id          UUID        NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    assigned_by_user_id  UUID        NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    returned_by_user_id  UUID        REFERENCES users(id) ON DELETE RESTRICT,
    assignment_date      DATE        NOT NULL,
    expected_return_date DATE,
    actual_return_date   DATE,
    status               VARCHAR(30) NOT NULL,
    assignment_notes     TEXT,
    return_condition     VARCHAR(30),
    return_notes         TEXT,
    version              BIGINT      NOT NULL DEFAULT 0,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_assignment_status CHECK (status IN ('ACTIVE', 'RETURNED', 'CANCELLED')),
    CONSTRAINT chk_assignment_return_condition CHECK (
        return_condition IS NULL OR return_condition IN ('NEW', 'EXCELLENT', 'GOOD', 'FAIR', 'DAMAGED')
    )
);

CREATE UNIQUE INDEX uq_active_assignment_per_asset
    ON asset_assignments (asset_id)
    WHERE status = 'ACTIVE';

CREATE INDEX idx_assignments_employee_status ON asset_assignments (employee_id, status);
CREATE INDEX idx_assignments_asset_history ON asset_assignments (asset_id, created_at DESC);
CREATE INDEX idx_assignments_status ON asset_assignments (status);

-- 7. Maintenance & Repair Records
CREATE TABLE maintenance_records (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id               UUID         NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
    issue_title            VARCHAR(200) NOT NULL,
    issue_description      TEXT         NOT NULL,
    reported_by_user_id    UUID         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    assigned_technician_id UUID         REFERENCES users(id) ON DELETE SET NULL,
    reported_date          DATE         NOT NULL,
    start_date             DATE,
    completion_date        DATE,
    status                 VARCHAR(30)  NOT NULL,
    priority               VARCHAR(20)  NOT NULL,
    repair_cost            NUMERIC(12, 2),
    repair_provider        VARCHAR(150),
    resolution_notes       TEXT,
    post_repair_condition  VARCHAR(30),
    version                BIGINT       NOT NULL DEFAULT 0,
    created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_maintenance_status CHECK (status IN ('REPORTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT chk_maintenance_priority CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    CONSTRAINT chk_maintenance_cost CHECK (repair_cost IS NULL OR repair_cost >= 0),
    CONSTRAINT chk_maintenance_post_condition CHECK (
        post_repair_condition IS NULL OR post_repair_condition IN ('NEW', 'EXCELLENT', 'GOOD', 'FAIR', 'DAMAGED')
    )
);

CREATE INDEX idx_maintenance_asset_status ON maintenance_records (asset_id, status);
CREATE INDEX idx_maintenance_status_priority ON maintenance_records (status, priority);
CREATE INDEX idx_maintenance_technician ON maintenance_records (assigned_technician_id);

-- 8. Software Licenses & Allocations
CREATE TABLE software_licenses (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    software_name         VARCHAR(150) NOT NULL,
    software_vendor       VARCHAR(150) NOT NULL,
    encrypted_license_key TEXT,
    license_key_last4     VARCHAR(8),
    license_type          VARCHAR(30)  NOT NULL,
    total_purchased_seats INTEGER      NOT NULL,
    allocated_seats       INTEGER      NOT NULL DEFAULT 0,
    purchase_date         DATE         NOT NULL,
    expiration_date       DATE,
    renewal_cost          NUMERIC(12, 2),
    status                VARCHAR(30)  NOT NULL,
    notes                 TEXT,
    version               BIGINT       NOT NULL DEFAULT 0,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_license_type CHECK (license_type IN ('SUBSCRIPTION', 'PERPETUAL', 'ENTERPRISE', 'NAMED_USER', 'DEVICE_BASED')),
    CONSTRAINT chk_license_status CHECK (status IN ('ACTIVE', 'EXPIRED', 'SUSPENDED', 'CANCELLED')),
    CONSTRAINT chk_license_total_seats CHECK (total_purchased_seats > 0),
    CONSTRAINT chk_license_seats_bounds CHECK (allocated_seats >= 0 AND allocated_seats <= total_purchased_seats),
    CONSTRAINT chk_license_renewal_cost CHECK (renewal_cost IS NULL OR renewal_cost >= 0)
);

CREATE INDEX idx_licenses_status ON software_licenses (status);
CREATE INDEX idx_licenses_expiration ON software_licenses (expiration_date);
CREATE INDEX idx_licenses_name ON software_licenses (software_name);

CREATE TABLE license_assignments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    license_id          UUID        NOT NULL REFERENCES software_licenses(id) ON DELETE RESTRICT,
    employee_id         UUID        NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    assigned_by_user_id UUID        NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    revoked_by_user_id  UUID        REFERENCES users(id) ON DELETE RESTRICT,
    assigned_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at          TIMESTAMPTZ,
    status              VARCHAR(20) NOT NULL,
    notes               TEXT,
    version             BIGINT      NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_license_assignment_status CHECK (status IN ('ACTIVE', 'REVOKED'))
);

CREATE UNIQUE INDEX uq_active_license_per_employee
    ON license_assignments (license_id, employee_id)
    WHERE status = 'ACTIVE';

CREATE INDEX idx_license_assignments_employee ON license_assignments (employee_id, status);
CREATE INDEX idx_license_assignments_license ON license_assignments (license_id, status);

-- 9. Audit Logs (Immutable Append-Only)
CREATE TABLE audit_logs (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id  UUID         REFERENCES users(id) ON DELETE SET NULL,
    actor_username VARCHAR(100) NOT NULL,
    action_type    VARCHAR(60)  NOT NULL,
    entity_type    VARCHAR(60)  NOT NULL,
    entity_id      UUID,
    description    TEXT         NOT NULL,
    old_values     JSONB,
    new_values     JSONB,
    ip_address     VARCHAR(45),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id);
CREATE INDEX idx_audit_logs_actor ON audit_logs (actor_user_id);
CREATE INDEX idx_audit_logs_action ON audit_logs (action_type);
CREATE INDEX idx_audit_logs_created ON audit_logs (created_at DESC);

-- 10. Notifications
CREATE TABLE notifications (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_user_id   UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title               VARCHAR(200) NOT NULL,
    message             TEXT         NOT NULL,
    type                VARCHAR(50)  NOT NULL,
    related_entity_type VARCHAR(60),
    related_entity_id   UUID,
    dedup_key           VARCHAR(160),
    is_read             BOOLEAN      NOT NULL DEFAULT FALSE,
    read_at             TIMESTAMPTZ,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX uq_notification_dedup
    ON notifications (recipient_user_id, dedup_key)
    WHERE dedup_key IS NOT NULL;

CREATE INDEX idx_notifications_recipient_unread
    ON notifications (recipient_user_id, is_read, created_at DESC);
