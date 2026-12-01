const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const conexion = require('./db');
const { isNominatimConfigured } = require('./location-geocoder');
const pool = conexion.promise();

const app = express();

if (!isNominatimConfigured()) {
  console.warn('Geocodificación desactivada: configura NOMINATIM_BASE_URL en Pawsy_app_back/.env.');
}

// Middlewares
app.use(cors());
app.use(express.json());
app.use('/profile-images', express.static(path.join(__dirname, '..', 'server', 'resources', 'profile-images')));
app.use('/comment-images', express.static(path.join(__dirname, '..', 'server', 'resources', 'comment-images')));
app.use('/publication-images', express.static(path.join(__dirname, '..', 'server', 'resources', 'publication-images')));

// IMPORTACIÓN DE RUTAS MODULARIZADAS
const inicioSesionRoutes = require('./routes/inicio-sesion');
const registroUsuarioRoutes = require('./routes/registro-usuario');
const mensajesRoutes = require('./routes/mensajes');
const dashboardPublicacionRoutes = require('./routes/dashboard-publicacion');

// Montaje de las rutas en el prefijo /api
app.use('/api/login', inicioSesionRoutes);
app.use('/api/usuarios', registroUsuarioRoutes);
app.use('/api/mensajes', mensajesRoutes);
app.use('/api', dashboardPublicacionRoutes);

// 1. MANEJO DE LIKES (Dar / Quitar Like)
app.post('/api/publicaciones/:id/like', async (req, res) => {
  const publicacion_id = req.params.id;
  const { usuario_id } = req.body;

  try {
    const [existing] = await pool.query(
      'SELECT * FROM publicacion_likes WHERE publicacion_id = ? AND usuario_id = ?',
      [publicacion_id, usuario_id]
    );

    if (existing.length > 0) {
      await pool.query(
        'DELETE FROM publicacion_likes WHERE publicacion_id = ? AND usuario_id = ?',
        [publicacion_id, usuario_id]
      );
      return res.json({ liked: false, message: 'Like eliminado' });
    } else {
      await pool.query(
        'INSERT INTO publicacion_likes (publicacion_id, usuario_id) VALUES (?, ?)',
        [publicacion_id, usuario_id]
      );
      return res.json({ liked: true, message: 'Like registrado' });
    }
  } catch (error) {
    console.error('Error al procesar el like:', error);
    res.status(500).json({ error: 'Error en el servidor al procesar el like' });
  }
});

// 2. CREAR COMENTARIO
app.post('/api/publicaciones/:id/comentarios', async (req, res) => {
  const publicacion_id = Number(req.params.id);
  const { usuario_id, descripcion, imagen } = req.body;
  const usuarioId = Number(usuario_id);

  if (!Number.isInteger(publicacion_id) || publicacion_id <= 0 ||
      !Number.isInteger(usuarioId) || usuarioId <= 0) {
    return res.status(400).json({ error: 'La publicación o el usuario no son válidos' });
  }
  if (!descripcion || typeof descripcion !== 'string' || descripcion.trim() === '') {
    return res.status(400).json({ error: 'El comentario no puede estar vacío' });
  }
  const insertar = () => conexion.query(
    'INSERT INTO comentarios (usuario_id, publicacion_id, descripcion, imagen) VALUES (?, ?, ?, ?)',
    [usuarioId, publicacion_id, descripcion.trim(), imagen || null],
    (error, result) => {
      if (error) {
        console.error('Error al guardar el comentario:', error);
        return res.status(500).json({ error: 'Error en el servidor al guardar el comentario' });
      }
      return res.status(201).json({
        id: result.insertId,
        usuario_id: usuarioId,
        publicacion_id,
        descripcion: descripcion.trim(),
        imagen: imagen || null,
        mensaje: 'Comentario guardado con éxito',
      });
    }
  );

  return insertar();
});

// INICIO DEL SERVIDOR (Siempre al final)
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
});