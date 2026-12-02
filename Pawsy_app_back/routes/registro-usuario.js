const express = require('express');
const conexion = require('../db');
const requireAuth = require('../middleware/require-auth');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const router = express.Router();
const profileImagesDirectory = path.join(__dirname, '..', '..', 'server', 'resources', 'profile-images');
const profileImageExtensions = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};
const MAX_PROFILE_IMAGE_SIZE = 5 * 1024 * 1024;

fs.mkdirSync(profileImagesDirectory, { recursive: true });

const profileImageUpload = multer({
  storage: multer.diskStorage({
    destination: profileImagesDirectory,
    filename: (req, file, callback) => {
      callback(null, `usuario_${Number(req.params.id)}_${crypto.randomBytes(16).toString('hex')}${profileImageExtensions[file.mimetype]}`);
    },
  }),
  limits: { fileSize: MAX_PROFILE_IMAGE_SIZE, files: 1 },
  fileFilter: (req, file, callback) => {
    if (!profileImageExtensions[file.mimetype]) {
      const error = new Error('Solo se permiten imágenes JPEG, PNG o WebP');
      error.code = 'UNSUPPORTED_IMAGE_TYPE';
      callback(error);
      return;
    }

    if (file.mimetype === 'image/jpg') file.mimetype = 'image/jpeg';
    callback(null, true);
  },
});

function eliminarFotoSubida(file) {
  if (!file?.path) return;
  fs.unlink(file.path, (error) => {
    if (error && error.code !== 'ENOENT') {
      console.error('Error al limpiar una foto de perfil subida:', error);
    }
  });
}

function validarPropietarioPerfil(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }
  if (id !== req.authUserId) {
    return res.status(403).json({ error: 'Solo puedes actualizar tus propios datos' });
  }
  return next();
}

function subirFotoPerfil(req, res, next) {
  profileImageUpload.single('foto_perfil')(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? 'La foto de perfil debe pesar 5 MB o menos'
        : `No se pudo subir la foto de perfil: ${error.message}`;
      return res.status(status).json({ error: message });
    }
    if (error?.code === 'UNSUPPORTED_IMAGE_TYPE') {
      return res.status(400).json({ error: error.message });
    }
    if (error) return next(error);
    if (req.is('multipart/form-data') && !req.file) {
      return res.status(400).json({ error: 'No se recibió la foto de perfil seleccionada' });
    }
    return next();
  });
}

function eliminarFotoPerfilAnterior(photoPath, id) {
  if (typeof photoPath !== 'string' || !photoPath.startsWith('/profile-images/')) return;
  const filename = path.basename(photoPath);
  if (!new RegExp(`^usuario_${id}_[a-f0-9]{32}\\.(jpg|png|webp)$`).test(filename)) return;

  fs.unlink(path.join(profileImagesDirectory, filename), (error) => {
    if (error && error.code !== 'ENOENT') {
      console.error('Error al eliminar la foto de perfil anterior:', error);
    }
  });
}

// <<<<<<<< REGISTRO DE USUARIO: POST /api/usuarios
router.post('/', (req, res) => {
  const { nombre_usuario, nombre, apellidos, email, contrasena, ciudad } = req.body || {};

  if (!nombre_usuario || !nombre || !email || !contrasena) {
    return res.status(400).json({ error: 'Faltan campos obligatorios' });
  }

  const sql = 'INSERT INTO usuario (nombre_usuario, nombre, apellidos, email, contrasena, ciudad) VALUES (?, ?, ?, ?, ?, ?)';

  conexion.query(
    sql,
    [nombre_usuario.trim(), nombre.trim(), apellidos.trim(), email.trim(), contrasena, typeof ciudad === 'string' ? ciudad.trim() || null : null],
    (err, resultados) => {
      if (err) {
        console.error('Error en MySQL al registrar usuario:', err);
        if (err.code === 'ER_DUP_ENTRY') {
          return res.status(409).json({ error: 'El nombre de usuario o correo ya está en uso' });
        }
        return res.status(500).json({ error: 'Error en la base de datos al registrar' });
      }

      res.json({
        mensaje: '¡Usuario registrado con éxito!',
        id: resultados.insertId,
      });
    }
  );
});

router.get('/:id/publico', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }

  conexion.query(
    `SELECT id, nombre_usuario, foto_perfil, nombre, apellidos, ciudad
     FROM usuario
     WHERE id = ?`,
    [id],
    (err, rows) => {
      if (err) {
        console.error('Error en MySQL al obtener el perfil público:', err);
        return res.status(500).json({ error: 'Error al obtener el perfil público' });
      }
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Usuario no encontrado' });
      }
      return res.json(rows[0]);
    }
  );
});

// <<<<<<<< OBTENER PERFIL: GET /api/usuarios/:id
router.get('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }
  if (id !== req.authUserId) {
    return res.status(403).json({ error: 'Solo puedes consultar tus propios datos' });
  }

  const sql = `
    SELECT id, nombre_usuario, foto_perfil, nombre, apellidos, email, ciudad
    FROM usuario
    WHERE id = ?
  `;

  conexion.query(sql, [id], (err, rows) => {
    if (err) {
      console.error('Error en MySQL al obtener usuario:', err);
      return res.status(500).json({ error: 'Error en la base de datos al obtener el perfil' });
    }

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    res.json(rows[0]);
  });
});
// >>>>>>>> FIN OBTENER PERFIL

// <<<<<<<< ACTUALIZAR PERFIL: PUT /api/usuarios/:id
router.put('/:id', requireAuth, validarPropietarioPerfil, subirFotoPerfil, (req, res) => {
  const id = Number(req.params.id);
  const cuerpo = req.body || {};
  const columnas = {
    nombre_usuario: 'nombre_usuario',
    foto_perfil: 'foto_perfil',
    nombre: 'nombre',
    apellidos: 'apellidos',
    email: 'email',
    ciudad: 'ciudad',
  };
  const opcionales = new Set(['foto_perfil', 'ciudad']);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }

  const cambios = Object.entries(columnas)
    .filter(([campo]) => campo === 'foto_perfil' ? !!req.file : cuerpo[campo] !== undefined)
    .map(([campo, columna]) => {
      if (campo === 'foto_perfil') {
        return { columna, valor: `/profile-images/${req.file.filename}` };
      }
      const valor = cuerpo[campo];
      if (valor === null && opcionales.has(campo)) {
        return { columna, valor: null };
      }
      if (typeof valor !== 'string') {
        return { error: `${campo} debe ser texto` };
      }
      const limpio = valor.trim();
      if (!limpio && !opcionales.has(campo)) {
        return { error: `${campo} no puede estar vacío` };
      }
      return { columna, valor: limpio || null };
    });

  const errorValidacion = cambios.find((cambio) => cambio.error);
  if (errorValidacion) {
    eliminarFotoSubida(req.file);
    return res.status(400).json({ error: errorValidacion.error });
  }
  if (cambios.length === 0) {
    eliminarFotoSubida(req.file);
    return res.status(400).json({ error: 'No se recibieron cambios para actualizar' });
  }

  const sqlUpdate = `
    UPDATE usuario
    SET ${cambios.map((cambio) => `${cambio.columna} = ?`).join(', ')},
        fecha_actualizacion = CURRENT_TIMESTAMP
    WHERE id = ?
  `;
  const valores = [...cambios.map((cambio) => cambio.valor), id];

  const actualizar = (fotoAnterior) => {
    conexion.query(sqlUpdate, valores, (err) => {
      if (err) {
        console.error('Error en MySQL al actualizar usuario:', err);
        eliminarFotoSubida(req.file);
        if (err.code === 'ER_DUP_ENTRY') {
          return res.status(409).json({ error: 'El nombre de usuario o correo ya está en uso' });
        }
        return res.status(500).json({ error: 'Error en la base de datos al actualizar el perfil' });
      }

      if (req.file) eliminarFotoPerfilAnterior(fotoAnterior, id);

      const sqlSelect = `
        SELECT id, nombre_usuario, foto_perfil, nombre, apellidos, email,
               ciudad, fecha_actualizacion
        FROM usuario
        WHERE id = ?
      `;

      conexion.query(sqlSelect, [id], (errSelect, rowsActualizados) => {
        if (errSelect) {
          console.error('Error al consultar usuario actualizado:', errSelect);
          return res.status(500).json({ error: 'Perfil actualizado, pero error al consultar los datos' });
        }
        if (rowsActualizados.length === 0) {
          eliminarFotoSubida(req.file);
          return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        res.json({
          mensaje: '¡Perfil actualizado con éxito!',
          usuario: rowsActualizados[0],
        });
      });
    });
  };

  if (!req.file) {
    return actualizar(null);
  }

  conexion.query('SELECT foto_perfil FROM usuario WHERE id = ?', [id], (error, rows) => {
    if (error) {
      console.error('Error al consultar la foto de perfil anterior:', error);
      eliminarFotoSubida(req.file);
      return res.status(500).json({ error: 'No se pudo actualizar la foto de perfil' });
    }
    if (rows.length === 0) {
      eliminarFotoSubida(req.file);
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }
    return actualizar(rows[0].foto_perfil);
  });
});

router.put('/:id/contrasena', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const { contrasena_actual: contrasenaActual, contrasena_nueva: contrasenaNueva } = req.body || {};

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }
  if (id !== req.authUserId) {
    return res.status(403).json({ error: 'Solo puedes cambiar tu propia contraseña' });
  }
  if (typeof contrasenaActual !== 'string' || !contrasenaActual) {
    return res.status(400).json({ error: 'Escribe tu contraseña actual' });
  }
  if (typeof contrasenaNueva !== 'string' || contrasenaNueva.length === 0 || contrasenaNueva.length > 25) {
    return res.status(400).json({ error: 'La nueva contraseña debe contener entre 1 y 25 caracteres' });
  }
  if (contrasenaActual === contrasenaNueva) {
    return res.status(400).json({ error: 'La nueva contraseña debe ser diferente a la actual' });
  }

  const sql = `
    UPDATE usuario
    SET contrasena = ?, fecha_actualizacion = CURRENT_TIMESTAMP
    WHERE id = ? AND contrasena = ?
  `;

  conexion.query(sql, [contrasenaNueva, id, contrasenaActual], (err, resultado) => {
    if (err) {
      console.error('Error en MySQL al cambiar contraseña:', err);
      return res.status(500).json({ error: 'No se pudo actualizar la contraseña' });
    }
    if (resultado.affectedRows === 0) {
      return res.status(401).json({ error: 'La contraseña actual no es correcta' });
    }
    return res.json({ mensaje: 'La contraseña se actualizó correctamente' });
  });
});

module.exports = router;