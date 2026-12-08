CREATE TABLE employee_offboardings (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES employees(id),
    departure_date DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    cutoff_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_offboarding_uncancelled ON employee_offboardings (employee_id)
    WHERE cancelled_at IS NULL;
CREATE INDEX idx_offboarding_work ON employee_offboardings (departure_date)
    WHERE cancelled_at IS NULL AND completed_at IS NULL;

INSERT INTO permissions (code, description) VALUES
    ('EMPLOYEE_EDIT', 'Edit employee profile details'),
    ('EMPLOYEE_LEAVE', 'Change employee leave status'),
    ('OFFBOARDING_MANAGE', 'Schedule and cancel employee offboarding'),
    ('OFFBOARDING_QUEUE', 'Review and resolve IT offboarding obligations'),
    ('EQUIPMENT_ASSIGN', 'Assign, return and transfer equipment'),
    ('LICENSE_ALLOCATE', 'Allocate and revoke software seats'),
    ('MAINTENANCE_ASSIGN', 'Edit maintenance details and assign technicians'),
    ('MAINTENANCE_PROGRESS', 'Update maintenance progress and outcomes'),
    ('MAINTENANCE_READ_ALL', 'View all maintenance records');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r CROSS JOIN permissions p
WHERE (r.name = 'SUPER_ADMIN' AND p.code IN (
    'EMPLOYEE_EDIT', 'EMPLOYEE_LEAVE', 'OFFBOARDING_MANAGE', 'OFFBOARDING_QUEUE',
    'EQUIPMENT_ASSIGN', 'LICENSE_ALLOCATE', 'MAINTENANCE_ASSIGN', 'MAINTENANCE_PROGRESS', 'MAINTENANCE_READ_ALL'))
   OR (r.name = 'IT_ADMIN' AND p.code IN (
    'EMPLOYEE_EDIT', 'OFFBOARDING_QUEUE', 'EQUIPMENT_ASSIGN', 'LICENSE_ALLOCATE',
    'MAINTENANCE_ASSIGN', 'MAINTENANCE_PROGRESS', 'MAINTENANCE_READ_ALL'))
   OR (r.name = 'HR_MANAGER' AND p.code IN ('EMPLOYEE_EDIT', 'EMPLOYEE_LEAVE', 'OFFBOARDING_MANAGE'))
   OR (r.name = 'IT_TECHNICIAN' AND p.code = 'MAINTENANCE_PROGRESS');

UPDATE permissions SET description = 'Create employee records' WHERE code = 'EMPLOYEE_WRITE';
UPDATE permissions SET description = 'Manage software license records' WHERE code = 'LICENSE_WRITE';
UPDATE permissions SET description = 'View maintenance records within your assignment scope' WHERE code = 'MAINTENANCE_READ';
UPDATE permissions SET description = 'Report maintenance issues' WHERE code = 'MAINTENANCE_WRITE';
DELETE FROM role_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE code = 'ASSIGNMENT_WRITE');
