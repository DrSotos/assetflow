CREATE TABLE it_requests (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES employees(id),
    kind VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    asset_id UUID REFERENCES assets(id),
    maintenance_id UUID UNIQUE REFERENCES maintenance_records(id),
    decision_reason VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT chk_it_request_kind CHECK (kind = 'PROBLEM' AND asset_id IS NOT NULL),
    CONSTRAINT chk_it_request_status CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED')),
    CONSTRAINT chk_it_request_maintenance CHECK ((status = 'ACCEPTED') = (maintenance_id IS NOT NULL))
);

CREATE INDEX idx_it_requests_employee ON it_requests (employee_id, created_at DESC);
CREATE INDEX idx_it_requests_queue ON it_requests (status, created_at DESC);

INSERT INTO permissions (code, description) VALUES
    ('REQUEST_READ', 'View your IT requests or the IT queue when authorized to triage'),
    ('REQUEST_SUBMIT', 'Submit requests about your assigned equipment'),
    ('REQUEST_TRIAGE', 'Review and decide employee IT requests');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r CROSS JOIN permissions p
WHERE (r.name IN ('SUPER_ADMIN', 'IT_ADMIN') AND p.code IN ('REQUEST_READ', 'REQUEST_TRIAGE'))
   OR (r.name = 'EMPLOYEE' AND p.code IN ('REQUEST_READ', 'REQUEST_SUBMIT'));

UPDATE roles SET description = 'View your own profile, equipment, history, licenses and IT requests' WHERE name = 'EMPLOYEE';
