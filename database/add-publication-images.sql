CREATE TABLE IF NOT EXISTS `pawsy_db`.`publicacion_imagen` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `publicacion_id` INT UNSIGNED NOT NULL,
  `imagen` VARCHAR(255) NOT NULL,
  `orden` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `fk_publicacion_imagen_publicacion_idx` (`publicacion_id` ASC),
  CONSTRAINT `publicacion_imagen_publicacion_fk`
    FOREIGN KEY (`publicacion_id`)
    REFERENCES `pawsy_db`.`publicacion` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE)
ENGINE = InnoDB;
