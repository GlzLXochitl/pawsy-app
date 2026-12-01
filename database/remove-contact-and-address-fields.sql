ALTER TABLE `pawsy_db`.`usuario`
  DROP COLUMN `celular`,
  DROP COLUMN `colonia`,
  DROP COLUMN `calle`,
  MODIFY COLUMN `ciudad` VARCHAR(100) NULL DEFAULT NULL;

ALTER TABLE `pawsy_db`.`historial_ubicacion`
  DROP COLUMN `colonia`,
  DROP COLUMN `calle`,
  DROP COLUMN `referencias`,
  MODIFY COLUMN `ciudad` VARCHAR(100) NULL DEFAULT NULL;
