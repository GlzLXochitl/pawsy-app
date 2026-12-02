ALTER TABLE `pawsy_db`.`historial_ubicacion`
  ADD COLUMN `colonia` VARCHAR(100) NULL DEFAULT NULL AFTER `ciudad`,
  ADD COLUMN `calle` VARCHAR(100) NULL DEFAULT NULL AFTER `colonia`;
