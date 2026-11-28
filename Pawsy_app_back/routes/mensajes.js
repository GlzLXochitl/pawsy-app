const express = require('express');
const conexion = require('../db');
const requireAuth = require('../middleware/require-auth');

const router = express.Router();

router.use(requireAuth);

router.get('/', (req, res) => {
  const usuarioId = req.authUserId;

  conexion.query(
    `SELECT u.id, u.nombre_usuario, u.nombre, u.apellidos, u.foto_perfil,
            m.contenido AS ultimo_mensaje, m.remitente_id, m.fecha_creacion,
            (SELECT COUNT(*)
             FROM mensaje_privado no_leidos
             WHERE no_leidos.remitente_id = u.id
               AND no_leidos.destinatario_id = ?
               AND no_leidos.leido = 0) AS mensajes_no_leidos
     FROM (
       SELECT otro_usuario_id, MAX(id) AS ultimo_mensaje_id
       FROM (
         SELECT id,
                CASE WHEN remitente_id = ? THEN destinatario_id ELSE remitente_id END AS otro_usuario_id
         FROM mensaje_privado
         WHERE remitente_id = ? OR destinatario_id = ?
       ) AS mensajes_usuario
       GROUP BY otro_usuario_id
     ) AS conversaciones
     JOIN mensaje_privado m ON m.id = conversaciones.ultimo_mensaje_id
     JOIN usuario u ON u.id = conversaciones.otro_usuario_id
     ORDER BY m.id DESC`,
    [usuarioId, usuarioId, usuarioId, usuarioId],
    (error, conversaciones) => {
      if (error) {
        console.error('Error al obtener la lista de conversaciones:', error);
        return res.status(500).json({ error: 'No se pudieron cargar los chats' });
      }
      return res.json(conversaciones);
    }
  );
});

router.get('/:otroUsuarioId', (req, res) => {
  const otroUsuarioId = Number(req.params.otroUsuarioId);
  const usuarioId = req.authUserId;
  if (!Number.isInteger(otroUsuarioId) || otroUsuarioId <= 0 || otroUsuarioId === usuarioId) {
    return res.status(400).json({ error: 'El usuario de la conversación no es válido' });
  }

  conexion.query('SELECT id FROM usuario WHERE id = ?', [otroUsuarioId], (errorUsuario, usuarios) => {
    if (errorUsuario) {
      console.error('Error al validar el usuario de la conversación:', errorUsuario);
      return res.status(500).json({ error: 'No se pudo cargar la conversación' });
    }
    if (usuarios.length === 0) {
      return res.status(404).json({ error: 'No se encontró el usuario' });
    }

    conexion.query(
      `UPDATE mensaje_privado
       SET leido = 1
       WHERE remitente_id = ? AND destinatario_id = ? AND leido = 0`,
      [otroUsuarioId, usuarioId],
      (errorLectura) => {
        if (errorLectura) {
          console.error('Error al marcar mensajes como leídos:', errorLectura);
          return res.status(500).json({ error: 'No se pudo actualizar la conversación' });
        }

        conexion.query(
          `SELECT conversacion.*
           FROM (
             SELECT m.id, m.remitente_id, m.destinatario_id, m.contenido, m.fecha_creacion,
                    remitente.nombre_usuario AS remitente_nombre,
                    remitente.foto_perfil AS remitente_foto
             FROM mensaje_privado m
             JOIN usuario remitente ON remitente.id = m.remitente_id
             WHERE (m.remitente_id = ? AND m.destinatario_id = ?)
                OR (m.remitente_id = ? AND m.destinatario_id = ?)
             ORDER BY m.id DESC
             LIMIT 500
           ) AS conversacion
           ORDER BY conversacion.id ASC`,
          [usuarioId, otroUsuarioId, otroUsuarioId, usuarioId],
          (errorMensajes, mensajes) => {
            if (errorMensajes) {
              console.error('Error al obtener mensajes privados:', errorMensajes);
              return res.status(500).json({ error: 'No se pudieron cargar los mensajes' });
            }
            return res.json(mensajes);
          }
        );
      }
    );
  });
});

router.post('/', (req, res) => {
  const usuarioId = req.authUserId;
  const destinatarioId = Number(req.body?.destinatario_id);
  const contenido = typeof req.body?.contenido === 'string' ? req.body.contenido.trim() : '';

  if (!Number.isInteger(destinatarioId) || destinatarioId <= 0 || destinatarioId === usuarioId) {
    return res.status(400).json({ error: 'El destinatario no es válido' });
  }
  if (!contenido || contenido.length > 2000) {
    return res.status(400).json({ error: 'El mensaje debe tener entre 1 y 2000 caracteres' });
  }

  conexion.query('SELECT id FROM usuario WHERE id = ?', [destinatarioId], (errorUsuario, usuarios) => {
    if (errorUsuario) {
      console.error('Error al validar al destinatario del mensaje:', errorUsuario);
      return res.status(500).json({ error: 'No se pudo validar al destinatario' });
    }
    if (usuarios.length === 0) {
      return res.status(404).json({ error: 'No se encontró al destinatario' });
    }

    conexion.query(
      'INSERT INTO mensaje_privado (remitente_id, destinatario_id, contenido) VALUES (?, ?, ?)',
      [usuarioId, destinatarioId, contenido],
      (errorInsert, resultado) => {
        if (errorInsert) {
          console.error('Error al guardar el mensaje privado:', errorInsert);
          return res.status(500).json({ error: 'No se pudo enviar el mensaje' });
        }

        conexion.query(
          `SELECT m.id, m.remitente_id, m.destinatario_id, m.contenido, m.fecha_creacion,
                  u.nombre_usuario AS remitente_nombre, u.foto_perfil AS remitente_foto
           FROM mensaje_privado m
           JOIN usuario u ON u.id = m.remitente_id
           WHERE m.id = ?`,
          [resultado.insertId],
          (errorConsulta, mensajes) => {
            if (errorConsulta) {
              console.error('Error al consultar el mensaje enviado:', errorConsulta);
              return res.status(500).json({ error: 'El mensaje se envió, pero no se pudo cargar' });
            }
            return res.status(201).json(mensajes[0]);
          }
        );
      }
    );
  });
});

module.exports = router;
