CREATE TABLE IF NOT EXISTS `pawsy_db`.`solicitud_contacto` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `solicitante_id` INT UNSIGNED NOT NULL,
  `destinatario_id` INT UNSIGNED NOT NULL,
  `estado` ENUM('pendiente', 'aceptada', 'rechazada') NOT NULL DEFAULT 'pendiente',
  `fecha_solicitud` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_respuesta` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `uq_solicitud_contacto_par` (`solicitante_id`, `destinatario_id`),
  INDEX `idx_solicitud_contacto_destinatario_estado` (`destinatario_id`, `estado`),
  CONSTRAINT `solicitud_contacto_solicitante_fk`
    FOREIGN KEY (`solicitante_id`)
    REFERENCES `pawsy_db`.`usuario` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `solicitud_contacto_destinatario_fk`
    FOREIGN KEY (`destinatario_id`)
    REFERENCES `pawsy_db`.`usuario` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE = InnoDB;
