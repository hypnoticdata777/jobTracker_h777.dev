-- No fusionar ni eliminar identidades: cualquier colisión revierte la transacción.
BEGIN;
LOCK TABLE "User" IN SHARE ROW EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "User"
    GROUP BY lower(btrim(email))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Existen correos equivalentes; revisar las cuentas antes de normalizar';
  END IF;
END $$;
UPDATE "User" SET email = lower(btrim(email))
WHERE email <> lower(btrim(email));
COMMIT;
