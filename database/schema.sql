-- MySQL Workbench Forward Engineering

SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0;
SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0;
SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';

-- -----------------------------------------------------
-- Schema pawsy_db
-- -----------------------------------------------------

-- -----------------------------------------------------
-- Schema pawsy_db
-- -----------------------------------------------------
CREATE SCHEMA IF NOT EXISTS `pawsy_db` DEFAULT CHARACTER SET utf8 ;
USE `pawsy_db` ;

-- -----------------------------------------------------
-- Table `pawsy_db`.`usuario`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `pawsy_db`.`usuario` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre_usuario` VARCHAR(30) NOT NULL,
  `foto_perfil` VARCHAR(255) NULL DEFAULT 'default_avatar.png',
  `nombre` VARCHAR(30) NOT NULL,
  `apellidos` VARCHAR(50) NOT NULL,
  `email` VARCHAR(100) NOT NULL,
  `contrasena` VARCHAR(25) NOT NULL,
  `celular` VARCHAR(45) NULL DEFAULT NULL,
  `ciudad` VARCHAR(100) NOT NULL,
  `colonia` VARCHAR(100) NOT NULL,
  `calle` VARCHAR(100) NULL DEFAULT NULL,
  `ultimo_login` DATETIME NULL,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_actualizacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `email_UNIQUE` (`email` ASC) VISIBLE,
  UNIQUE INDEX `id_UNIQUE` (`id` ASC) VISIBLE,
  UNIQUE INDEX `nombre_usuario_UNIQUE` (`nombre_usuario` ASC) VISIBLE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `pawsy_db`.`solicitud_contacto`
-- -----------------------------------------------------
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


-- -----------------------------------------------------
-- Table `pawsy_db`.`sesion_usuario`
-- -----------------------------------------------------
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
    ON UPDATE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `pawsy_db`.`mensaje_privado`
-- -----------------------------------------------------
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
    ON UPDATE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `pawsy_db`.`roles`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `pawsy_db`.`roles` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `rol` VARCHAR(15) NOT NULL,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_actualizacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `id_UNIQUE` (`id` ASC) VISIBLE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `pawsy_db`.`mascota`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `pawsy_db`.`mascota` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id` INT UNSIGNED NOT NULL,
  `nombre` VARCHAR(30) NOT NULL,
  `especie` VARCHAR(20) NOT NULL,
  `raza` VARCHAR(30) NOT NULL,
  `edad` VARCHAR(20) NULL DEFAULT NULL,
  `sexo` ENUM('Macho', 'Hembra', 'Desconocido') NOT NULL,
  `tamanio` ENUM('Grande', 'Mediano', 'Chico') NOT NULL,
  `color` VARCHAR(50) NOT NULL,
  `descripcion` VARCHAR(255) NOT NULL,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_actualizacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `fk_mascota_usuario_idx` (`usuario_id` ASC) VISIBLE,
  UNIQUE INDEX `id_UNIQUE` (`id` ASC) VISIBLE,
  CONSTRAINT `usuario_mascota_fk`
    FOREIGN KEY (`usuario_id`)
    REFERENCES `pawsy_db`.`usuario` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `pawsy_db`.`publicacion`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `pawsy_db`.`publicacion` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id` INT UNSIGNED NOT NULL,
  `mascota_id` INT UNSIGNED NULL DEFAULT NULL,
  `titulo` VARCHAR(100) NOT NULL,
  `descripcion` VARCHAR(255) NULL DEFAULT NULL,
  `imagen` VARCHAR(255) NULL DEFAULT NULL,
  `estado` ENUM('En Adopción', 'Adoptado', 'En búsqueda', 'Encontrado', 'Cancelado') NOT NULL,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_actualizacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `fk_publicacion_usuario_idx` (`usuario_id` ASC) VISIBLE,
  INDEX `fk_publicacion_mascota_idx` (`mascota_id` ASC) VISIBLE,
  UNIQUE INDEX `id_UNIQUE` (`id` ASC) VISIBLE,
  CONSTRAINT `usuario_publicasion_fk`
    FOREIGN KEY (`usuario_id`)
    REFERENCES `pawsy_db`.`usuario` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `mascota_publicasion_fk`
    FOREIGN KEY (`mascota_id`)
    REFERENCES `pawsy_db`.`mascota` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `pawsy_db`.`publicacion_imagen`
-- -----------------------------------------------------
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


-- -----------------------------------------------------
-- Table `pawsy_db`.`historial_ubicacion`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `pawsy_db`.`historial_ubicacion` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `publicacion_id` INT UNSIGNED NOT NULL,
  `ciudad` VARCHAR(100) NOT NULL,
  `colonia` VARCHAR(100) NOT NULL,
  `calle` VARCHAR(100) NULL DEFAULT NULL,
  `referencias` VARCHAR(255) NOT NULL,
  `latitud` DECIMAL(10,8) NULL DEFAULT NULL,
  `longitud` DECIMAL(11,8) NULL DEFAULT NULL,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_actualizacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `fk_historial_ubicacion_publicacion_idx` (`publicacion_id` ASC) VISIBLE,
  UNIQUE INDEX `id_historial_ubicacion_UNIQUE` (`id` ASC) VISIBLE,
  CONSTRAINT `publicasion_historial_ubicasion_fk`
    FOREIGN KEY (`publicacion_id`)
    REFERENCES `pawsy_db`.`publicacion` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `pawsy_db`.`comentarios`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `pawsy_db`.`comentarios` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id` INT UNSIGNED NOT NULL,
  `publicacion_id` INT UNSIGNED NOT NULL,
  `descripcion` VARCHAR(255) NOT NULL,
  `imagen` VARCHAR(255) NULL DEFAULT NULL,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_actualizacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `fk_comentarios_publicacion_idx` (`publicacion_id` ASC) VISIBLE,
  INDEX `fk_comentarios_usuario_idx` (`usuario_id` ASC) VISIBLE,
  UNIQUE INDEX `id_UNIQUE` (`id` ASC) VISIBLE,
  CONSTRAINT `usuario_comentarios_fk`
    FOREIGN KEY (`usuario_id`)
    REFERENCES `pawsy_db`.`usuario` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `publicasion_comentarios_fk`
    FOREIGN KEY (`publicacion_id`)
    REFERENCES `pawsy_db`.`publicacion` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `pawsy_db`.`usuario_rol`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `pawsy_db`.`usuario_rol` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `roles_id` INT UNSIGNED NOT NULL,
  `usuario_id` INT UNSIGNED NOT NULL,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_actualizacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `id_UNIQUE` (`id` ASC) VISIBLE,
  INDEX `usuario_usuario_rol_id_fk_idx` (`usuario_id` ASC) VISIBLE,
  INDEX `roles_usuario_rol_id_fk_idx` (`roles_id` ASC) VISIBLE,
  CONSTRAINT `roles_usuario_rol_fk`
    FOREIGN KEY (`roles_id`)
    REFERENCES `pawsy_db`.`roles` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `usuario_usuario_rol_fk`
    FOREIGN KEY (`usuario_id`)
    REFERENCES `pawsy_db`.`usuario` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE)
ENGINE = InnoDB;


-- -----------------------------------------------------
-- Table `pawsy_db`.`publicacion_likes`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `pawsy_db`.`publicacion_likes` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id` INT UNSIGNED NOT NULL,
  `publicacion_id` INT UNSIGNED NOT NULL,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_actualizacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `fk_publicacion_likes_usuario_idx` (`usuario_id` ASC) VISIBLE,
  INDEX `fk_publicacion_likes_publicacion_idx` (`publicacion_id` ASC) VISIBLE,
  UNIQUE INDEX `id_UNIQUE` (`id` ASC) VISIBLE,
  CONSTRAINT `usuario_publicasion_likes_fk`
    FOREIGN KEY (`usuario_id`)
    REFERENCES `pawsy_db`.`usuario` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `publicasion_publicasion_likes_fk`
    FOREIGN KEY (`publicacion_id`)
    REFERENCES `pawsy_db`.`publicacion` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE)
ENGINE = InnoDB;

-- -----------------------------------------------------
-- Table `pawsy_db`.`notificacion`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `pawsy_db`.`notificacion` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id` INT UNSIGNED NOT NULL,
  `actor_usuario_id` INT UNSIGNED NULL DEFAULT NULL,
  `tipo` ENUM('comentario_publicacion', 'publicacion_publicada', 'like_publicacion') NOT NULL,
  `publicacion_id` INT UNSIGNED NOT NULL,
  `mensaje` VARCHAR(255) NOT NULL,
  `leida` TINYINT(1) NOT NULL DEFAULT 0,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_notificacion_usuario_fecha` (`usuario_id`, `fecha_creacion`),
  INDEX `idx_notificacion_usuario_leida` (`usuario_id`, `leida`),
  CONSTRAINT `notificacion_usuario_fk`
    FOREIGN KEY (`usuario_id`)
    REFERENCES `pawsy_db`.`usuario` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `notificacion_actor_usuario_fk`
    FOREIGN KEY (`actor_usuario_id`)
    REFERENCES `pawsy_db`.`usuario` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE,
  CONSTRAINT `notificacion_publicacion_fk`
    FOREIGN KEY (`publicacion_id`)
    REFERENCES `pawsy_db`.`publicacion` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE)
ENGINE = InnoDB;


SET SQL_MODE=@OLD_SQL_MODE;
SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS;
SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS;

SELECT * FROM publicacion;