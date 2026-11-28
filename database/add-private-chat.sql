CREATE TABLE IF NOT EXISTS `pawsy_db`.`sesion_usuario` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id` INT UNSIGNED NOT NULL,
  `token_hash` CHAR(64) NOT NULL,
  `fecha_expiracion` DATETIME NOT NULL,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `token_hash_UNIQUE` (`token_hash` ASC),
  INDEX `idx_sesion_usuario_expiracion` (`usuario_id`, `fecha_expiracion`),
  CONSTRAINT `sesion_usuario_fk`
    FOREIGN KEY (`usuario_id`)
    REFERENCES `pawsy_db`.`usuario` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS `pawsy_db`.`mensaje_privado` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `remitente_id` INT UNSIGNED NOT NULL,
  `destinatario_id` INT UNSIGNED NOT NULL,
  `contenido` VARCHAR(2000) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `leido` TINYINT(1) NOT NULL DEFAULT 0,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_mensaje_conversacion_remitente` (`remitente_id`, `destinatario_id`, `id`),
  INDEX `idx_mensaje_conversacion_destinatario` (`destinatario_id`, `remitente_id`, `id`),
  INDEX `idx_mensaje_destinatario_leido` (`destinatario_id`, `leido`),
  CONSTRAINT `mensaje_remitente_fk`
    FOREIGN KEY (`remitente_id`)
    REFERENCES `pawsy_db`.`usuario` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `mensaje_destinatario_fk`
    FOREIGN KEY (`destinatario_id`)
    REFERENCES `pawsy_db`.`usuario` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE = InnoDB;
