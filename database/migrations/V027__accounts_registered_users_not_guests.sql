INSERT INTO accounts.user_roles (user_id, role)
SELECT id, 'USER' FROM accounts.users
ON CONFLICT DO NOTHING;

DELETE FROM accounts.user_roles WHERE role = 'GUEST';

ALTER TABLE accounts.user_roles
  ADD CONSTRAINT user_roles_not_guest CHECK (role <> 'GUEST');
