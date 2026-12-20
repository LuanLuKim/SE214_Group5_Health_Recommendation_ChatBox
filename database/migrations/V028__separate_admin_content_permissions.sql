-- Staff with both roles retain authoring through CONTENT_EXPERT.
DELETE FROM accounts.role_permissions
WHERE role_key = 'ADMIN' AND permission_key = 'CONTENT_MANAGE';
