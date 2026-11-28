const express = require('express');
const { createHash, randomBytes } = require('crypto');
const conexion = require('../db');
const requireAuth = require('../middleware/require-auth');

const router = express.Router();

// <<<<<<<< INICIO DE SESIÓN: POST /api/login
router.post('/', (req, res) => {
  const { nombre_usuario, contrasena } = req.body || {};

  if (
    typeof nombre_usuario !== 'string' ||
    !nombre_usuario.trim() ||
    typeof contrasena !== 'string' ||
    !contrasena
  ) {
    return res.status(400).json({ error: 'Nombre de usuario y contraseña son obligatorios' });
  }

  const sql = 'SELECT id, nombre_usuario, contrasena FROM usuario WHERE nombre_usuario = ? AND contrasena = ?';

  conexion.query(sql, [nombre_usuario.trim(), contrasena], (err, resultados) => {
    if (err) {
      console.error('Error en MySQL al iniciar sesión:', err);
      return res.status(500).json({ error: 'Error en la base de datos' });
    }

    if (resultados.length === 0) {
      return res.status(401).json({ error: 'Nombre de usuario o contraseña incorrectos' });
    }

    const usuario = { ...resultados[0] };
    delete usuario.contrasena;
    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');

    conexion.query(
      `INSERT INTO sesion_usuario (usuario_id, token_hash, fecha_expiracion)
       VALUES (?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 DAY))`,
      [usuario.id, tokenHash],
      (errorSesion) => {
        if (errorSesion) {
          console.error('Error al crear la sesión del usuario:', errorSesion);
          return res.status(500).json({ error: 'No se pudo iniciar una sesión segura' });
        }

        return res.json({
          mensaje: 'Login exitoso',
          usuario,
          token,
        });
      }
    );
  });
});

router.delete('/sesion', requireAuth, (req, res) => {
  conexion.query(
    'DELETE FROM sesion_usuario WHERE token_hash = ? AND usuario_id = ?',
    [req.authTokenHash, req.authUserId],
    (error, resultado) => {
      if (error) {
        console.error('Error al cerrar la sesión del usuario:', error);
        return res.status(500).json({ error: 'No se pudo cerrar la sesión segura' });
      }
      return res.json({ cerrada: resultado.affectedRows > 0 });
    }
  );
});
// >>>>>>>> FIN DE INICIO DE SESIÓN: POST /api/login

module.exports = router;

