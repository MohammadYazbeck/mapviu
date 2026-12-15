-- Better Auth creates the nullable loginPhone field before app migrations.
CREATE UNIQUE INDEX user_login_phone_unique ON user(loginPhone) WHERE loginPhone IS NOT NULL;
