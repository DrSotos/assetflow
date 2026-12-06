-- Reference Seed Data: Roles, Permissions, Role-Permissions, and Asset Categories

INSERT INTO roles (name, description) VALUES
    ('SUPER_ADMIN',   'Full system access including user/role management and audit logs'),
    ('IT_ADMIN',      'Manage IT assets, assignments, maintenance, software licenses, and employees'),
    ('IT_TECHNICIAN', 'Manage maintenance tasks, repair logs, and view related assets'),
    ('HR_MANAGER',    'Manage employee records and view employee assignments/licenses'),
    ('EMPLOYEE',      'View own profile, assigned assets, assignment history, and software licenses')
ON CONFLICT (name) DO NOTHING;

INSERT INTO permissions (code, description) VALUES
    ('DASHBOARD_READ',   'View operational dashboard metrics'),
    ('ASSET_READ',       'View IT assets and equipment'),
    ('ASSET_WRITE',      'Create, update, and retire IT assets'),
    ('ASSET_DELETE',     'Delete unreferenced IT assets'),
    ('ASSET_EXPORT',     'Export asset inventory to CSV'),
    ('EMPLOYEE_READ',    'View employee directory and profiles'),
    ('EMPLOYEE_WRITE',   'Create, update, and deactivate employees'),
    ('ASSIGNMENT_READ',  'View active and historical asset assignments'),
    ('ASSIGNMENT_WRITE', 'Assign, return, and transfer assets'),
    ('MAINTENANCE_READ', 'View maintenance and repair records'),
    ('MAINTENANCE_WRITE','Create, update, and complete maintenance tasks'),
    ('LICENSE_READ',     'View software licenses and seat availability'),
    ('LICENSE_WRITE',    'Manage software licenses and seat allocations'),
    ('LICENSE_VIEW_KEY', 'Reveal decrypted software license keys'),
    ('DEPARTMENT_READ',  'View departments'),
    ('DEPARTMENT_WRITE', 'Manage departments'),
    ('LOCATION_READ',    'View physical locations'),
    ('LOCATION_WRITE',   'Manage physical locations'),
    ('REPORT_READ',      'Access analytics and export reports'),
    ('AUDIT_READ',       'View immutable system audit logs'),
    ('USER_MANAGE',      'Manage application user accounts and roles')
ON CONFLICT (code) DO NOTHING;

-- SUPER_ADMIN gets all permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'SUPER_ADMIN'
ON CONFLICT DO NOTHING;

-- IT_ADMIN
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
    'DASHBOARD_READ', 'ASSET_READ', 'ASSET_WRITE', 'ASSET_DELETE', 'ASSET_EXPORT',
    'EMPLOYEE_READ', 'EMPLOYEE_WRITE', 'ASSIGNMENT_READ', 'ASSIGNMENT_WRITE',
    'MAINTENANCE_READ', 'MAINTENANCE_WRITE', 'LICENSE_READ', 'LICENSE_WRITE', 'LICENSE_VIEW_KEY',
    'DEPARTMENT_READ', 'DEPARTMENT_WRITE', 'LOCATION_READ', 'LOCATION_WRITE', 'REPORT_READ'
)
WHERE r.name = 'IT_ADMIN'
ON CONFLICT DO NOTHING;

-- IT_TECHNICIAN
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
    'DASHBOARD_READ', 'ASSET_READ', 'EMPLOYEE_READ', 'ASSIGNMENT_READ',
    'MAINTENANCE_READ', 'MAINTENANCE_WRITE', 'DEPARTMENT_READ', 'LOCATION_READ'
)
WHERE r.name = 'IT_TECHNICIAN'
ON CONFLICT DO NOTHING;

-- HR_MANAGER
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
    'DASHBOARD_READ', 'ASSET_READ', 'EMPLOYEE_READ', 'EMPLOYEE_WRITE',
    'ASSIGNMENT_READ', 'LICENSE_READ', 'DEPARTMENT_READ', 'DEPARTMENT_WRITE',
    'LOCATION_READ', 'REPORT_READ'
)
WHERE r.name = 'HR_MANAGER'
ON CONFLICT DO NOTHING;

-- EMPLOYEE (self-service enforcement applied at service layer)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
    'DEPARTMENT_READ', 'LOCATION_READ'
)
WHERE r.name = 'EMPLOYEE'
ON CONFLICT DO NOTHING;

-- Standard IT Asset Categories
INSERT INTO asset_categories (code, name, description) VALUES
    ('LAPTOP',     'Laptops',               'Portable notebook and laptop computers'),
    ('DESKTOP',    'Desktop Computers',     'Workstations and desktop PCs'),
    ('MONITOR',    'Monitors',              'External displays and monitors'),
    ('KEYBOARD',   'Keyboards',             'Wired and wireless keyboards'),
    ('MOUSE',      'Mice',                  'Computer mice and pointing devices'),
    ('SMARTPHONE', 'Smartphones',           'Company-issued mobile phones'),
    ('TABLET',     'Tablets',               'iPads and enterprise tablets'),
    ('PRINTER',    'Printers',              'Office printers and multifunction scanners'),
    ('SERVER',     'Servers',               'Rack, tower, and edge servers'),
    ('NETWORKING', 'Networking Equipment',  'Switches, routers, firewalls, and access points'),
    ('ACCESSORY',  'Accessories',           'Docking stations, headsets, webcams, and adapters'),
    ('OTHER',      'Other IT Equipment',    'Miscellaneous IT hardware assets')
ON CONFLICT (code) DO NOTHING;
