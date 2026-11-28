const { createHash } = require('crypto');
const conexion = require('../db');

module.exports = (req, res, next) => {
  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer ([a-f0-9]{64})$/i);
  if (!match) {
    return res.status(401).json({ error: 'Se requiere una sesión válida' });
  }

  const tokenHash = createHash('sha256').update(match[1]).digest('hex');
  conexion.query(
    `SELECT usuario_id
     FROM sesion_usuario
     WHERE token_hash = ? AND fecha_expiracion > CURRENT_TIMESTAMP`,
    [tokenHash],
    (error, sesiones) => {
      if (error) {
        console.error('Error al validar la sesión del usuario:', error);
        return res.status(500).json({ error: 'No se pudo validar la sesión' });
      }
      if (sesiones.length === 0) {
        return res.status(401).json({ error: 'La sesión expiró o ya no es válida' });
      }

      req.authUserId = Number(sesiones[0].usuario_id);
      req.authTokenHash = tokenHash;
      return next();
    }
  );
};
