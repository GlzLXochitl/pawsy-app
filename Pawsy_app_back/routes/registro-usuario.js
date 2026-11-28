const express = require('express');
const conexion = require('../db');
const requireAuth = require('../middleware/require-auth');

const router = express.Router();

// <<<<<<<< REGISTRO DE USUARIO: POST /api/usuarios
router.post('/', (req, res) => {
  const { nombre_usuario, nombre, apellidos, email, contrasena, celular, ciudad, colonia, calle } = req.body || {};

  if (!nombre_usuario || !nombre || !email || !contrasena) {
    return res.status(400).json({ error: 'Faltan campos obligatorios' });
  }

  const sql = 'INSERT INTO usuario (nombre_usuario, nombre, apellidos, email, contrasena, celular, ciudad, colonia, calle) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)';

  conexion.query(
    sql,
    [nombre_usuario.trim(), nombre.trim(), apellidos.trim(), email.trim(), contrasena, celular ? celular.trim() : null, ciudad ? ciudad.trim() : null, colonia ? colonia.trim() : null, calle ? calle.trim() : null],
    (err, resultados) => {
      if (err) {
        console.error('Error en MySQL al registrar usuario:', err);
        return res.status(500).json({ error: 'Error en la base de datos al registrar' });
      }

      res.json({
        mensaje: '¡Usuario registrado con éxito!',
        id: resultados.insertId,
      });
    }
  );
});

router.get('/solicitudes-contacto/pendientes', requireAuth, (req, res) => {
  conexion.query(
    `SELECT s.id, s.solicitante_id, s.fecha_solicitud,
            u.nombre_usuario, u.nombre, u.apellidos, u.foto_perfil
     FROM solicitud_contacto s
     JOIN usuario u ON u.id = s.solicitante_id
     WHERE s.destinatario_id = ? AND s.estado = 'pendiente'
     ORDER BY s.fecha_solicitud DESC, s.id DESC`,
    [req.authUserId],
    (error, solicitudes) => {
      if (error) {
        console.error('Error al obtener solicitudes de contacto:', error);
        return res.status(500).json({ error: 'No se pudieron cargar las solicitudes de contacto' });
      }
      return res.json(solicitudes);
    }
  );
});

router.post('/solicitudes-contacto/:id/respuesta', requireAuth, (req, res) => {
  const solicitudId = Number(req.params.id);
  const decision = req.body?.decision;
  if (!Number.isInteger(solicitudId) || solicitudId <= 0 ||
      (decision !== 'aceptar' && decision !== 'rechazar')) {
    return res.status(400).json({ error: 'La respuesta a la solicitud no es válida' });
  }

  const estado = decision === 'aceptar' ? 'aceptada' : 'rechazada';
  conexion.query(
    `UPDATE solicitud_contacto
     SET estado = ?, fecha_respuesta = CURRENT_TIMESTAMP
     WHERE id = ? AND destinatario_id = ? AND estado = 'pendiente'`,
    [estado, solicitudId, req.authUserId],
    (error, resultado) => {
      if (error) {
        console.error('Error al responder solicitud de contacto:', error);
        return res.status(500).json({ error: 'No se pudo responder la solicitud de contacto' });
      }
      if (resultado.affectedRows === 0) {
        return res.status(404).json({ error: 'La solicitud ya no está disponible' });
      }
      return res.json({ estado });
    }
  );
});


router.get('/:id/publico', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }

  conexion.query(
    `SELECT id, nombre_usuario, foto_perfil, nombre, apellidos, ciudad, colonia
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

router.get('/:id/solicitud-contacto', requireAuth, (req, res) => {
  const destinatarioId = Number(req.params.id);
  if (!Number.isInteger(destinatarioId) || destinatarioId <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }

  conexion.query(
    `SELECT estado
     FROM solicitud_contacto
     WHERE solicitante_id = ? AND destinatario_id = ?`,
    [req.authUserId, destinatarioId],
    (error, solicitudes) => {
      if (error) {
        console.error('Error al consultar el estado de solicitud de contacto:', error);
        return res.status(500).json({ error: 'No se pudo consultar la solicitud de contacto' });
      }
      return res.json({ estado: solicitudes[0]?.estado || 'ninguna' });
    }
  );
});

router.post('/:id/solicitud-contacto', requireAuth, (req, res) => {
  const destinatarioId = Number(req.params.id);
  const solicitanteId = req.authUserId;
  if (!Number.isInteger(destinatarioId) || destinatarioId <= 0 || destinatarioId === solicitanteId) {
    return res.status(400).json({ error: 'El destinatario de la solicitud no es válido' });
  }

  conexion.query('SELECT id FROM usuario WHERE id = ?', [destinatarioId], (errorUsuario, usuarios) => {
    if (errorUsuario) {
      console.error('Error al validar destinatario de solicitud de contacto:', errorUsuario);
      return res.status(500).json({ error: 'No se pudo validar al usuario' });
    }
    if (usuarios.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    conexion.query(
      `INSERT INTO solicitud_contacto (solicitante_id, destinatario_id, estado)
       VALUES (?, ?, 'pendiente')
       ON DUPLICATE KEY UPDATE
         fecha_solicitud = IF(estado = 'rechazada', CURRENT_TIMESTAMP, fecha_solicitud),
         fecha_respuesta = IF(estado = 'rechazada', NULL, fecha_respuesta),
         estado = IF(estado = 'rechazada', 'pendiente', estado)`,
      [solicitanteId, destinatarioId],
      (errorSolicitud) => {
        if (errorSolicitud) {
          console.error('Error al crear solicitud de contacto:', errorSolicitud);
          return res.status(500).json({ error: 'No se pudo enviar la solicitud de contacto' });
        }

        conexion.query(
          `SELECT estado
           FROM solicitud_contacto
           WHERE solicitante_id = ? AND destinatario_id = ?`,
          [solicitanteId, destinatarioId],
          (errorEstado, solicitudes) => {
            if (errorEstado) {
              console.error('Error al consultar solicitud de contacto creada:', errorEstado);
              return res.status(500).json({ error: 'La solicitud se envió, pero no se pudo consultar su estado' });
            }
            return res.json({ estado: solicitudes[0].estado });
          }
        );
      }
    );
  });
});

router.get('/:id/contacto', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }

  conexion.query(
    `SELECT u.email, u.celular
     FROM usuario u
     WHERE u.id = ?
       AND (
         u.id = ?
         OR EXISTS (
           SELECT 1
           FROM solicitud_contacto s
           WHERE s.solicitante_id = ?
             AND s.destinatario_id = u.id
             AND s.estado = 'aceptada'
         )
       )`,
    [id, req.authUserId, req.authUserId],
    (err, rows) => {
      if (err) {
        console.error('Error en MySQL al obtener los datos de contacto:', err);
        return res.status(500).json({ error: 'Error al obtener los datos de contacto' });
      }
      if (rows.length === 0) {
        return res.status(403).json({ error: 'Necesitas una solicitud aceptada para ver estos datos de contacto' });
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
    SELECT id, nombre_usuario, foto_perfil, nombre, apellidos, email, celular, ciudad, colonia, calle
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
router.put('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }
  if (id !== req.authUserId) {
    return res.status(403).json({ error: 'Solo puedes actualizar tus propios datos' });
  }
  const cuerpo = req.body || {};
  const columnas = {
    nombre_usuario: 'nombre_usuario',
    foto_perfil: 'foto_perfil',
    nombre: 'nombre',
    apellidos: 'apellidos',
    email: 'email',
    celular: 'celular',
    ciudad: 'ciudad',
    colonia: 'colonia',
    calle: 'calle',
  };
  const opcionales = new Set(['foto_perfil', 'celular', 'calle']);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }

  const cambios = Object.entries(columnas)
    .filter(([campo]) => cuerpo[campo] !== undefined)
    .map(([campo, columna]) => {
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
    return res.status(400).json({ error: errorValidacion.error });
  }
  if (cambios.length === 0) {
    return res.status(400).json({ error: 'No se recibieron cambios para actualizar' });
  }

  const sqlUpdate = `
    UPDATE usuario
    SET ${cambios.map((cambio) => `${cambio.columna} = ?`).join(', ')},
        fecha_actualizacion = CURRENT_TIMESTAMP
    WHERE id = ?
  `;
  const valores = [...cambios.map((cambio) => cambio.valor), id];

  conexion.query(sqlUpdate, valores, (err) => {
    if (err) {
      console.error('Error en MySQL al actualizar usuario:', err);
      if (err.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ error: 'El nombre de usuario o correo ya está en uso' });
      }
      return res.status(500).json({ error: 'Error en la base de datos al actualizar el perfil' });
    }

    const sqlSelect = `
      SELECT id, nombre_usuario, foto_perfil, nombre, apellidos, email, celular,
             ciudad, colonia, calle, fecha_actualizacion
      FROM usuario
      WHERE id = ?
    `;

    conexion.query(sqlSelect, [id], (errSelect, rowsActualizados) => {
      if (errSelect) {
        console.error('Error al consultar usuario actualizado:', errSelect);
        return res.status(500).json({ error: 'Perfil actualizado, pero error al consultar los datos' });
      }
      if (rowsActualizados.length === 0) {
        return res.status(404).json({ error: 'Usuario no encontrado' });
      }

      res.json({
        mensaje: '¡Perfil actualizado con éxito!',
        usuario: rowsActualizados[0],
      });
    });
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
  if (typeof contrasenaNueva !== 'string' || contrasenaNueva.length < 8 || contrasenaNueva.length > 25) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener entre 8 y 25 caracteres' });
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