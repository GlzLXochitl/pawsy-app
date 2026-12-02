const express = require('express');
const router = express.Router();
const conexion = require('../db');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const {
  getCoordinates,
  isNominatimConfigured,
  isCoordinateAddress,
  reverseGeocodeCoordinates,
} = require('../location-geocoder');

const MAX_PUBLICATION_IMAGES = 5;
const PUBLICATION_IMAGE_SIZE_LIMIT = 5 * 1024 * 1024;
const publicationImagesDirectory = path.join(__dirname, '..', '..', 'server', 'resources', 'publication-images');
const imageExtensions = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

fs.mkdirSync(publicationImagesDirectory, { recursive: true });

const publicationImageUpload = multer({
  storage: multer.diskStorage({
    destination: publicationImagesDirectory,
    filename: (req, file, callback) => {
      callback(null, `${crypto.randomBytes(16).toString('hex')}${imageExtensions[file.mimetype]}`);
    },
  }),
  limits: {
    fileSize: PUBLICATION_IMAGE_SIZE_LIMIT,
    files: MAX_PUBLICATION_IMAGES,
    fields: 10,
    parts: MAX_PUBLICATION_IMAGES + 10,
  },
  fileFilter: (req, file, callback) => {
    if (!imageExtensions[file.mimetype]) {
      const error = new Error('Solo se permiten imágenes JPEG, PNG o WebP');
      error.code = 'UNSUPPORTED_IMAGE_TYPE';
      callback(error);
      return;
    }

    callback(null, true);
  },
});

const subirImagenesPublicacion = (req, res, next) => {
  publicationImageUpload.array('imagenes', MAX_PUBLICATION_IMAGES)(req, res, (error) => {
    if (error) {
      eliminarArchivosSubidos(req.files);

      if (error instanceof multer.MulterError) {
        const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        const message = error.code === 'LIMIT_FILE_SIZE'
          ? 'Cada imagen debe pesar 5 MB o menos'
          : `No se pudieron subir las imágenes: ${error.message}`;
        return res.status(status).json({ error: message });
      }

      if (error.code === 'UNSUPPORTED_IMAGE_TYPE') {
        return res.status(400).json({ error: error.message });
      }

      return next(error);
    }

    return next();
  });
};

function eliminarArchivosSubidos(files) {
  for (const file of files || []) {
    fs.unlink(file.path, (error) => {
      if (error && error.code !== 'ENOENT') {
        console.error('Error al limpiar una imagen de publicación:', error);
      }
    });
  }
}

function eliminarImagenesDePublicacion(imagePaths) {
  for (const imagePath of new Set(imagePaths || [])) {
    if (typeof imagePath !== 'string' || !imagePath.startsWith('/publication-images/')) continue;

    const filename = path.basename(imagePath);
    if (!filename) continue;

    fs.unlink(path.join(publicationImagesDirectory, filename), (error) => {
      if (error && error.code !== 'ENOENT') {
        console.error('Error al eliminar una imagen de publicación:', error);
      }
    });
  }
}

function agregarImagenesPublicacion(rows, callback) {
  if (rows.length === 0) {
    callback(null, rows);
    return;
  }

  const publicationIds = rows.map((row) => Number(row.id));
  const placeholders = publicationIds.map(() => '?').join(', ');
  conexion.query(
    `SELECT publicacion_id, imagen
     FROM publicacion_imagen
     WHERE publicacion_id IN (${placeholders})
     ORDER BY orden, id`,
    publicationIds,
    (error, imageRows) => {
      if (error) {
        callback(error);
        return;
      }

      const imagesByPublication = new Map();
      for (const imageRow of imageRows) {
        const publicationId = Number(imageRow.publicacion_id);
        const images = imagesByPublication.get(publicationId) || [];
        images.push(imageRow.imagen);
        imagesByPublication.set(publicationId, images);
      }

      callback(null, rows.map((row) => {
        const images = imagesByPublication.get(Number(row.id)) || [];
        if (images.length === 0 && row.imagen) images.push(row.imagen);
        return { ...row, imagenes: images };
      }));
    }
  );
}

// Normaliza cadenas opcionales.
const limpiarTextoOpcional = (valor) => {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  return limpio.length > 0 ? limpio : null;
};

function resolverDireccionesAntiguas(publicaciones, callback) {
  const resolver = async () => {
    const resultados = [];
    for (const publicacion of publicaciones) {
      const tieneCoordenadasComoDireccion = isCoordinateAddress([
        publicacion.calle,
        publicacion.colonia,
        publicacion.ciudad,
      ]);
      const {
        ubicacion_historial_id: historialId,
        ubicacion_latitud: latitud,
        ubicacion_longitud: longitud,
        ...datosPublicacion
      } = publicacion;

      if (!tieneCoordenadasComoDireccion) {
        resultados.push(datosPublicacion);
        continue;
      }

      const coordenadas = getCoordinates({
        ...publicacion,
        ubicacion_latitud: latitud,
        ubicacion_longitud: longitud,
      });
      if (!coordenadas || !historialId) {
        resultados.push({
          ...datosPublicacion,
          ciudad: null,
          colonia: null,
          calle: null,
          ubicacion_error: true,
        });
        continue;
      }

      if (!isNominatimConfigured()) {
        resultados.push({
          ...datosPublicacion,
          ciudad: null,
          colonia: null,
          calle: null,
          ubicacion_error: true,
        });
        continue;
      }

      let direccion;
      try {
        direccion = await reverseGeocodeCoordinates(coordenadas.latitude, coordenadas.longitude);
      } catch (error) {
        console.error('Error al resolver una dirección guardada como coordenadas:', error);
        resultados.push({
          ...datosPublicacion,
          ciudad: null,
          colonia: null,
          calle: null,
          ubicacion_error: true,
        });
        continue;
      }

      await new Promise((resolve, reject) => {
        conexion.query(
          `UPDATE historial_ubicacion
           SET ciudad = ?, colonia = ?, calle = ?, fecha_actualizacion = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [direccion.ciudad, direccion.colonia, direccion.calle, historialId],
          (error) => error ? reject(error) : resolve(),
        );
      });
      resultados.push({ ...datosPublicacion, ...direccion });
    }

    return resultados;
  };

  resolver().then(
    (resultados) => callback(null, resultados),
    callback,
  );
}

// Ruta para crear una nueva publicación
router.post('/publicaciones', subirImagenesPublicacion, async (req, res) => {
  const { usuario_id, mascota_id, titulo, descripcion, imagen, estado } = req.body || {};
  let ubicacion = req.body?.ubicacion;
  if (typeof ubicacion === 'string') {
    try {
      ubicacion = JSON.parse(ubicacion);
    } catch {
      eliminarArchivosSubidos(req.files);
      return res.status(400).json({ error: 'La ubicación de la publicación no es válida' });
    }
  }
  const usuarioIdFinal = Number(usuario_id);
  const mascotaIdFinal = mascota_id ? Number(mascota_id) : null;
  const tituloFinal = limpiarTextoOpcional(titulo) || 'Publicación';
  const descripcionFinal = typeof descripcion === 'string' ? descripcion.trim() : '';
  const uploadedFiles = Array.isArray(req.files) ? req.files : [];
  const imagePaths = uploadedFiles.map((file) => `/publication-images/${file.filename}`);
  const imagenFinal = imagePaths[0] || limpiarTextoOpcional(imagen);
  const estadoFinal = limpiarTextoOpcional(estado) || 'En búsqueda';
  const latitud = Number(ubicacion?.latitud);
  const longitud = Number(ubicacion?.longitud);
  let ciudad = limpiarTextoOpcional(ubicacion?.ciudad);
  let colonia = limpiarTextoOpcional(ubicacion?.colonia);
  let calle = limpiarTextoOpcional(ubicacion?.calle);

  if (!usuarioIdFinal) {
    eliminarArchivosSubidos(uploadedFiles);
    return res.status(400).json({ error: 'El usuario de la publicación no es válido' });
  }

  if (!['actual', 'mapa'].includes(ubicacion?.tipo)) {
    eliminarArchivosSubidos(uploadedFiles);
    return res.status(400).json({ error: 'La publicación debe usar la ubicación actual o un punto seleccionado en el mapa' });
  }
  if (
    !ubicacion ||
    ubicacion.latitud === null ||
    ubicacion.latitud === undefined ||
    ubicacion.longitud === null ||
    ubicacion.longitud === undefined ||
    !Number.isFinite(latitud) ||
    latitud < -90 ||
    latitud > 90 ||
    !Number.isFinite(longitud) ||
    longitud < -180 ||
    longitud > 180
  ) {
    eliminarArchivosSubidos(uploadedFiles);
    return res.status(400).json({ error: 'La ubicación seleccionada no tiene coordenadas válidas' });
  }
  if (!ciudad || !calle || isCoordinateAddress([ciudad, colonia, calle])) {
    if (isNominatimConfigured()) {
      try {
        const direccion = await reverseGeocodeCoordinates(latitud, longitud);
        ciudad = direccion.ciudad;
        colonia = direccion.colonia;
        calle = direccion.calle;
      } catch (error) {
        console.error('Error al obtener la dirección para una nueva publicación:', error);
        eliminarArchivosSubidos(uploadedFiles);
        return res.status(502).json({
          error: 'No se pudo convertir la ubicación en una dirección. Verifica la geocodificación del servidor.',
        });
      }
    }
  }
  if (isCoordinateAddress([ciudad, colonia, calle])) {
    if (isCoordinateAddress([ciudad])) ciudad = null;
    if (isCoordinateAddress([colonia])) colonia = null;
    if (isCoordinateAddress([calle])) calle = null;
  }
  if (
    (ciudad && ciudad.length > 100) ||
    (colonia && colonia.length > 100) ||
    (calle && calle.length > 100)
  ) {
    eliminarArchivosSubidos(uploadedFiles);
    return res.status(400).json({ error: 'La dirección o referencia no puede superar 100 caracteres' });
  }

  if (!['En Adopción', 'Adoptado', 'En búsqueda', 'Encontrado', 'Cancelado'].includes(estadoFinal)) {
    eliminarArchivosSubidos(uploadedFiles);
    return res.status(400).json({ error: 'El estado de la publicación no es válido' });
  }

  const consulta = `
    INSERT INTO publicacion (usuario_id, mascota_id, titulo, descripcion, imagen, estado)
    VALUES (?, ?, ?, ?, ?, ?)
  `;

  const values = [
    usuarioIdFinal,
    mascotaIdFinal,
    tituloFinal,
    descripcionFinal,
    imagenFinal,
    estadoFinal
  ];

  conexion.query(consulta, values, (error, resultados) => {
    if (error) {
      console.error('Error al crear la publicación:', error);
      eliminarArchivosSubidos(uploadedFiles);
      return res.status(500).json({
        error: error.sqlMessage || 'Error al crear la publicación en el servidor'
      });
    }

    const publicacionId = resultados.insertId;
    const cancelarPublicacion = (mensaje) => {
      conexion.query('DELETE FROM publicacion WHERE id = ?', [publicacionId], (errorLimpieza) => {
        if (errorLimpieza) {
          console.error('Error al cancelar la publicación incompleta:', errorLimpieza);
        }
        eliminarArchivosSubidos(uploadedFiles);
        return res.status(500).json({ error: mensaje });
      });
    };

    const guardarUbicacion = `
      INSERT INTO historial_ubicacion
        (publicacion_id, ciudad, colonia, calle, latitud, longitud)
      VALUES (?, ?, ?, ?, ?, ?)
    `;

    const guardarPublicacion = () => {
      conexion.query(guardarUbicacion, [publicacionId, ciudad, colonia, calle, latitud, longitud], (errorUbicacion) => {
        if (errorUbicacion) {
          console.error('Error al guardar la ubicación de la publicación:', errorUbicacion);
          return cancelarPublicacion('No se pudo guardar la ubicación de la publicación');
        }

        const mensajeNotificacion = `Tu publicación "${tituloFinal}" se publicó correctamente.`;
        conexion.query(
          `INSERT INTO notificacion (usuario_id, tipo, publicacion_id, mensaje)
           VALUES (?, 'publicacion_publicada', ?, ?)`,
          [usuarioIdFinal, publicacionId, mensajeNotificacion],
          (errorNotificacion) => {
            if (errorNotificacion) {
              console.error('Error al guardar la notificación de publicación:', errorNotificacion);
              return cancelarPublicacion('No se pudo guardar la confirmación de publicación');
            }

            return res.status(201).json({
              mensaje: '¡Publicación creada con éxito!',
              id: publicacionId,
              imagen: imagenFinal,
              imagenes: imagePaths,
            });
          }
        );
      });
    };

    if (imagePaths.length === 0) {
      return guardarPublicacion();
    }

    const imageValues = imagePaths.map((imagePath, index) => [publicacionId, imagePath, index]);
    conexion.query(
      'INSERT INTO publicacion_imagen (publicacion_id, imagen, orden) VALUES ?',
      [imageValues],
      (errorImagenes) => {
        if (errorImagenes) {
          console.error('Error al guardar las imágenes de la publicación:', errorImagenes);
          return cancelarPublicacion('No se pudieron guardar las imágenes de la publicación');
        }

        return guardarPublicacion();
      }
    );
  });
});

// Ruta para obtener todas las publicaciones con el nombre de usuario (JOIN)
router.get('/publicaciones', (req, res) => {
  const consulta = `
    SELECT p.*, u.nombre_usuario, u.nombre, u.apellidos, u.foto_perfil,
      h.id AS ubicacion_historial_id,
      h.latitud AS ubicacion_latitud,
      h.longitud AS ubicacion_longitud,
      h.ciudad AS ciudad,
      h.colonia AS colonia,
      h.calle AS calle,
      (SELECT COUNT(*) FROM publicacion_likes pl WHERE pl.publicacion_id = p.id) AS likes_count,
      (SELECT COUNT(*) FROM comentarios c WHERE c.publicacion_id = p.id) AS comentarios_count
    FROM publicacion p
    JOIN usuario u ON p.usuario_id = u.id
    LEFT JOIN historial_ubicacion h ON h.id = (
      SELECT h2.id
      FROM historial_ubicacion h2
      WHERE h2.publicacion_id = p.id
      ORDER BY h2.fecha_creacion DESC, h2.id DESC
      LIMIT 1
    )
    ORDER BY p.fecha_creacion DESC, p.id DESC
  `;

  conexion.query(consulta, (error, resultados) => {
    if (error) {
      console.error('Error al obtener las publicaciones:', error);
      return res.status(500).json({ error: 'Error al obtener las publicaciones' });
    }

    return resolverDireccionesAntiguas(resultados, (errorUbicaciones, publicacionesConUbicacion) => {
      if (errorUbicaciones) {
        console.error('Error al actualizar una dirección de publicación:', errorUbicaciones);
        return res.status(500).json({ error: 'Error al obtener las publicaciones' });
      }
      return agregarImagenesPublicacion(publicacionesConUbicacion, (errorImagenes, publicaciones) => {
        if (errorImagenes) {
          console.error('Error al obtener las imágenes de publicaciones:', errorImagenes);
          return res.status(500).json({ error: 'Error al obtener las publicaciones' });
        }
        return res.json(publicaciones);
      });
    });
  });
});

router.get('/publicaciones/cercanas', (req, res) => {
  const latitud = Number(req.query.latitud);
  const longitud = Number(req.query.longitud);
  const radioKm = Number(req.query.radioKm);

  if (
    !Number.isFinite(latitud) ||
    latitud < -90 ||
    latitud > 90 ||
    !Number.isFinite(longitud) ||
    longitud < -180 ||
    longitud > 180 ||
    !Number.isFinite(radioKm) ||
    radioKm <= 0 ||
    radioKm > 500
  ) {
    return res.status(400).json({ error: 'Las coordenadas o el radio de búsqueda no son válidos' });
  }

  const consulta = `
    SELECT p.*, u.nombre_usuario, u.nombre, u.apellidos, u.foto_perfil,
      h.id AS ubicacion_historial_id,
      h.latitud AS ubicacion_latitud,
      h.longitud AS ubicacion_longitud,
      h.ciudad AS ciudad,
      h.colonia AS colonia,
      h.calle AS calle,
      (6371 * ACOS(LEAST(1, GREATEST(-1,
        SIN(RADIANS(?)) * SIN(RADIANS(h.latitud)) +
        COS(RADIANS(?)) * COS(RADIANS(h.latitud)) *
        COS(RADIANS(h.longitud) - RADIANS(?))
      )))) AS distancia_km,
      (SELECT COUNT(*) FROM publicacion_likes pl WHERE pl.publicacion_id = p.id) AS likes_count,
      (SELECT COUNT(*) FROM comentarios c WHERE c.publicacion_id = p.id) AS comentarios_count
    FROM publicacion p
    JOIN usuario u ON p.usuario_id = u.id
    JOIN historial_ubicacion h ON h.id = (
      SELECT h2.id
      FROM historial_ubicacion h2
      WHERE h2.publicacion_id = p.id
        AND h2.latitud IS NOT NULL
        AND h2.longitud IS NOT NULL
      ORDER BY h2.fecha_creacion DESC, h2.id DESC
      LIMIT 1
    )
    WHERE p.estado IN ('En búsqueda', 'Encontrado', 'En Adopción')
    HAVING distancia_km <= ?
    ORDER BY distancia_km ASC, p.fecha_creacion DESC, p.id DESC
  `;

  conexion.query(consulta, [latitud, latitud, longitud, radioKm], (error, resultados) => {
    if (error) {
      console.error('Error al buscar publicaciones cercanas:', error);
      return res.status(500).json({ error: 'No se pudieron buscar avisos cercanos' });
    }
    return resolverDireccionesAntiguas(resultados, (errorUbicaciones, publicacionesConUbicacion) => {
      if (errorUbicaciones) {
        console.error('Error al actualizar una dirección de aviso cercano:', errorUbicaciones);
        return res.status(500).json({ error: 'No se pudieron buscar avisos cercanos' });
      }
      return agregarImagenesPublicacion(publicacionesConUbicacion, (errorImagenes, publicaciones) => {
        if (errorImagenes) {
          console.error('Error al obtener imágenes de avisos cercanos:', errorImagenes);
          return res.status(500).json({ error: 'No se pudieron buscar avisos cercanos' });
        }
        return res.json(publicaciones);
      });
    });
  });
});

// ==========================================
// Ruta para Dar / Quitar Like (Toggle)
// ==========================================
router.post('/publicaciones/:id/like', (req, res) => {
  const publicacion_id = Number(req.params.id);
  const usuario_id = Number(req.body?.usuario_id);

  if (!publicacion_id || !usuario_id) {
    return res.status(400).json({ error: 'Faltan publicacion_id o usuario_id válidos' });
  }

  const queryCheck = 'SELECT id FROM publicacion_likes WHERE publicacion_id = ? AND usuario_id = ?';

  conexion.query(queryCheck, [publicacion_id, usuario_id], (error, existing) => {
    if (error) {
      console.error('Error al verificar el like:', error);
      return res.status(500).json({ error: 'Error en el servidor' });
    }

    if (existing.length > 0) {
      const queryDelete = 'DELETE FROM publicacion_likes WHERE publicacion_id = ? AND usuario_id = ?';
      conexion.query(queryDelete, [publicacion_id, usuario_id], (err) => {
        if (err) {
          console.error('Error al quitar like:', err);
          return res.status(500).json({ error: 'Error al quitar like' });
        }
        return res.json({ liked: false, message: 'Like eliminado' });
      });
    } else {
      const queryInsert = 'INSERT INTO publicacion_likes (publicacion_id, usuario_id) VALUES (?, ?)';
      conexion.query(queryInsert, [publicacion_id, usuario_id], (err) => {
        if (err) {
          console.error('Error al registrar like:', err);
          return res.status(500).json({ error: 'Error al registrar like' });
        }

        conexion.query(
          'SELECT usuario_id, titulo FROM publicacion WHERE id = ?',
          [publicacion_id],
          (errorPublicacion, publicaciones) => {
            if (errorPublicacion) {
              console.error('Error al consultar la publicación del like:', errorPublicacion);
              return res.status(500).json({ error: 'Error al registrar like' });
            }
            if (publicaciones.length === 0 || Number(publicaciones[0].usuario_id) === usuario_id) {
              return res.json({ liked: true, message: 'Like registrado' });
            }

            const tituloNotificacion = String(publicaciones[0].titulo).slice(0, 100);
            const mensajeNotificacion = `Le gustó tu publicación "${tituloNotificacion}".`;
            conexion.query(
              `INSERT INTO notificacion
                (usuario_id, actor_usuario_id, tipo, publicacion_id, mensaje)
               VALUES (?, ?, 'like_publicacion', ?, ?)`,
              [publicaciones[0].usuario_id, usuario_id, publicacion_id, mensajeNotificacion],
              (errorNotificacion) => {
                if (errorNotificacion) {
                  console.error('Error al guardar la notificación de like:', errorNotificacion);
                  return conexion.query(
                    'DELETE FROM publicacion_likes WHERE publicacion_id = ? AND usuario_id = ?',
                    [publicacion_id, usuario_id],
                    (errorLimpieza) => {
                      if (errorLimpieza) {
                        console.error('Error al cancelar el like incompleto:', errorLimpieza);
                      }
                      return res.status(500).json({ error: 'No se pudo guardar la notificación del like' });
                    }
                  );
                }

                return res.json({ liked: true, message: 'Like registrado' });
              }
            );
          }
        );
      });
    }
  });
});

// ==========================================
// Ruta para Crear Comentario
// ==========================================
router.post('/publicaciones/:id/comentarios', (req, res) => {
  const publicacion_id = Number(req.params.id);
  const { usuario_id, descripcion, imagen } = req.body || {};
  const usuarioIdFinal = Number(usuario_id);

  if (!publicacion_id || !usuarioIdFinal) {
    return res.status(400).json({ error: 'Faltan publicacion_id o usuario_id válidos' });
  }

  if (typeof descripcion !== 'string' || descripcion.trim() === '') {
    return res.status(400).json({ error: 'El comentario no puede estar vacío' });
  }

  const descripcionFinal = descripcion.trim();
  const imagenFinal = limpiarTextoOpcional(imagen);

  conexion.query(
    'SELECT usuario_id, titulo FROM publicacion WHERE id = ?',
    [publicacion_id],
    (errorPublicacion, publicaciones) => {
      if (errorPublicacion) {
        console.error('Error al consultar la publicación del comentario:', errorPublicacion);
        return res.status(500).json({ error: 'Error al guardar el comentario' });
      }
      if (publicaciones.length === 0) {
        return res.status(404).json({ error: 'La publicación no existe' });
      }

      const publicacion = publicaciones[0];
      const responderComentario = (comentarioId) => {
        conexion.query(
          `SELECT c.id, c.usuario_id, c.publicacion_id, c.descripcion,
                  c.fecha_creacion, u.nombre_usuario, u.foto_perfil
           FROM comentarios c
           JOIN usuario u ON u.id = c.usuario_id
           WHERE c.id = ?`,
          [comentarioId],
          (errorRespuesta, comentarios) => {
            if (errorRespuesta) {
              console.error('Error al consultar el comentario guardado:', errorRespuesta);
              return res.status(500).json({ error: 'El comentario se guardó, pero no se pudo cargar su información' });
            }
            return res.status(201).json({
              ...comentarios[0],
              mensaje: 'Comentario guardado con éxito'
            });
          }
        );
      };

      const crearComentario = () => conexion.query(
        'INSERT INTO comentarios (usuario_id, publicacion_id, descripcion, imagen) VALUES (?, ?, ?, ?)',
        [usuarioIdFinal, publicacion_id, descripcionFinal, imagenFinal],
        (errorComentario, resultado) => {
          if (errorComentario) {
            console.error('Error al guardar el comentario:', errorComentario);
            return res.status(500).json({ error: 'Error al guardar el comentario' });
          }

          const tituloNotificacion = String(publicacion.titulo).slice(0, 90);
          const textoNotificacion = descripcionFinal.slice(0, 125);
          const notificarDestinatarios = (usuariosMencionados) => {
            const destinatarios = new Map();
            if (Number(publicacion.usuario_id) !== usuarioIdFinal) {
              destinatarios.set(Number(publicacion.usuario_id), `Nuevo comentario en "${tituloNotificacion}": ${textoNotificacion}`);
            }
            usuariosMencionados.forEach((usuarioMencionado) => {
              if (Number(usuarioMencionado.id) !== usuarioIdFinal) {
                destinatarios.set(
                  Number(usuarioMencionado.id),
                  `Te mencionaron en "${tituloNotificacion}": ${textoNotificacion}`,
                );
              }
            });

            const filasNotificacion = Array.from(destinatarios.entries()).map(([destinatarioId, mensaje]) => [
              destinatarioId,
              usuarioIdFinal,
              'comentario_publicacion',
              publicacion_id,
              mensaje,
            ]);

            if (filasNotificacion.length === 0) {
              return responderComentario(resultado.insertId);
            }

            conexion.query(
              `INSERT INTO notificacion
                (usuario_id, actor_usuario_id, tipo, publicacion_id, mensaje)
               VALUES ?`,
              [filasNotificacion],
              (errorNotificacion) => {
                if (errorNotificacion) {
                  console.error('Error al guardar la notificación de comentario:', errorNotificacion);
                  return conexion.query(
                    'DELETE FROM comentarios WHERE id = ?',
                    [resultado.insertId],
                    (errorLimpieza) => {
                      if (errorLimpieza) {
                        console.error('Error al cancelar el comentario incompleto:', errorLimpieza);
                      }
                      return res.status(500).json({ error: 'No se pudo guardar la notificación del comentario' });
                    }
                  );
                }

                return responderComentario(resultado.insertId);
              },
            );
          };

          const handlesMencionados = Array.from(
            new Set(
              [...descripcionFinal.matchAll(/(?:^|\s|[([{,;.!?])@([^\s@]+)/g)]
                .map(([, handle]) => handle.replace(/[.,!?;:)\]}]+$/g, '').trim())
                .filter(Boolean),
            ),
          );
          if (handlesMencionados.length === 0) {
            return notificarDestinatarios([]);
          }

          conexion.query(
            'SELECT id, nombre_usuario FROM usuario WHERE nombre_usuario IN (?)',
            [handlesMencionados],
            (errorMenciones, usuariosMencionados) => {
              if (errorMenciones) {
                console.error('Error al consultar usuarios mencionados:', errorMenciones);
                return conexion.query(
                  'DELETE FROM comentarios WHERE id = ?',
                  [resultado.insertId],
                  (errorLimpieza) => {
                    if (errorLimpieza) {
                      console.error('Error al cancelar el comentario incompleto:', errorLimpieza);
                    }
                    return res.status(500).json({ error: 'No se pudieron procesar las menciones del comentario' });
                  },
                );
              }
              return notificarDestinatarios(usuariosMencionados);
            },
          );
        }
      );

      return crearComentario();
    });
});

router.get('/notificaciones/resumen', (req, res) => {
  const usuarioId = Number(req.query.usuario_id);
  if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }

  conexion.query(
    'SELECT COUNT(*) AS no_leidas FROM notificacion WHERE usuario_id = ? AND leida = 0',
    [usuarioId],
    (error, filas) => {
      if (error) {
        console.error('Error al contar notificaciones:', error);
        return res.status(500).json({ error: 'No se pudieron cargar las notificaciones' });
      }
      return res.json({ noLeidas: Number(filas[0].no_leidas) });
    }
  );
});

router.get('/notificaciones', (req, res) => {
  const usuarioId = Number(req.query.usuario_id);
  if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }

  conexion.query(
    `SELECT n.id, n.tipo, n.publicacion_id, n.mensaje, n.leida, n.fecha_creacion,
            actor.nombre_usuario AS actor_nombre
     FROM notificacion n
     LEFT JOIN usuario actor ON actor.id = n.actor_usuario_id
     WHERE n.usuario_id = ?
     ORDER BY n.fecha_creacion DESC, n.id DESC
     LIMIT 100`,
    [usuarioId],
    (error, filas) => {
      if (error) {
        console.error('Error al obtener notificaciones:', error);
        return res.status(500).json({ error: 'No se pudieron cargar las notificaciones' });
      }
      return res.json(filas);
    }
  );
});

router.put('/notificaciones/leidas', (req, res) => {
  const usuarioId = Number(req.body?.usuario_id);
  if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }

  conexion.query(
    'UPDATE notificacion SET leida = 1 WHERE usuario_id = ? AND leida = 0',
    [usuarioId],
    (error, resultado) => {
      if (error) {
        console.error('Error al marcar notificaciones como leídas:', error);
        return res.status(500).json({ error: 'No se pudieron actualizar las notificaciones' });
      }
      return res.json({ actualizadas: resultado.affectedRows });
    }
  );
});

router.put('/notificaciones/:id/leida', (req, res) => {
  const notificacionId = Number(req.params.id);
  const usuarioId = Number(req.body?.usuario_id);
  if (!Number.isInteger(notificacionId) || notificacionId <= 0 || !Number.isInteger(usuarioId) || usuarioId <= 0) {
    return res.status(400).json({ error: 'Los datos de la notificación no son válidos' });
  }

  conexion.query(
    'UPDATE notificacion SET leida = 1 WHERE id = ? AND usuario_id = ?',
    [notificacionId, usuarioId],
    (error, resultado) => {
      if (error) {
        console.error('Error al marcar notificación como leída:', error);
        return res.status(500).json({ error: 'No se pudo actualizar la notificación' });
      }
      if (resultado.affectedRows === 0) {
        return conexion.query(
          'SELECT id FROM notificacion WHERE id = ? AND usuario_id = ?',
          [notificacionId, usuarioId],
          (errorConsulta, filas) => {
            if (errorConsulta) {
              console.error('Error al verificar la notificación:', errorConsulta);
              return res.status(500).json({ error: 'No se pudo actualizar la notificación' });
            }
            if (filas.length === 0) {
              return res.status(404).json({ error: 'No se encontró la notificación' });
            }
            return res.json({ leida: true });
          }
        );
      }
      return res.json({ leida: true });
    }
  );
});

// Obtener comentarios de una publicación
router.get('/publicaciones/:id/comentarios', (req, res) => {
  const publicacionId = Number(req.params.id);
  if (!publicacionId) {
    return res.status(400).json({ error: 'El id de publicación no es válido' });
  }

  const consulta = `
    SELECT c.id, c.usuario_id, c.descripcion, c.fecha_creacion,
           u.nombre_usuario, u.foto_perfil
    FROM comentarios c
    JOIN usuario u ON c.usuario_id = u.id
    WHERE c.publicacion_id = ?
    ORDER BY c.fecha_creacion ASC, c.id ASC
  `;

  conexion.query(consulta, [publicacionId], (error, filas) => {
    if (error) {
      console.error('Error al obtener comentarios:', error);
      return res.status(500).json({ error: 'Error al obtener comentarios' });
    }
    return res.json(filas);
  });
});

router.put('/publicaciones/:id', (req, res) => {
  const publicacionId = Number(req.params.id);
  const usuarioId = Number(req.body?.usuario_id);
  const { titulo, descripcion, imagen, estado } = req.body || {};

  if (!publicacionId || !usuarioId) {
    return res.status(400).json({ error: 'Datos de publicación inválidos' });
  }

  const consulta = `
    UPDATE publicacion
    SET titulo = COALESCE(?, titulo),
        descripcion = COALESCE(?, descripcion),
        imagen = COALESCE(?, imagen),
        estado = COALESCE(?, estado),
        fecha_actualizacion = CURRENT_TIMESTAMP
    WHERE id = ? AND usuario_id = ?
  `;

  conexion.query(
    consulta,
    [
      limpiarTextoOpcional(titulo),
      limpiarTextoOpcional(descripcion),
      limpiarTextoOpcional(imagen),
      limpiarTextoOpcional(estado),
      publicacionId,
      usuarioId,
    ],
    (error, result) => {
      if (error) {
        console.error('Error al actualizar publicación:', error);
        return res.status(500).json({ error: 'Error al actualizar la publicación' });
      }
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Publicación no encontrada' });
      }
      return res.json({ mensaje: 'Publicación actualizada' });
    }
  );
});

router.delete('/publicaciones/:id', (req, res) => {
  const publicacionId = Number(req.params.id);
  const usuarioId = Number(req.body?.usuario_id);

  if (!publicacionId || !usuarioId) {
    return res.status(400).json({ error: 'Datos de publicación inválidos' });
  }

  conexion.query(
    `SELECT p.imagen, pi.imagen AS imagen_galeria
     FROM publicacion p
     LEFT JOIN publicacion_imagen pi ON pi.publicacion_id = p.id
     WHERE p.id = ? AND p.usuario_id = ?`,
    [publicacionId, usuarioId],
    (error, rows) => {
      if (error) {
        console.error('Error al consultar imágenes de publicación:', error);
        return res.status(500).json({ error: 'Error al eliminar la publicación' });
      }
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Publicación no encontrada' });
      }

      const imagePaths = rows.flatMap((row) => [row.imagen, row.imagen_galeria]).filter(Boolean);
      conexion.query(
        'DELETE FROM publicacion WHERE id = ? AND usuario_id = ?',
        [publicacionId, usuarioId],
        (deleteError, result) => {
          if (deleteError) {
            console.error('Error al eliminar publicación:', deleteError);
            return res.status(500).json({ error: 'Error al eliminar la publicación' });
          }
          if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Publicación no encontrada' });
          }
          eliminarImagenesDePublicacion(imagePaths);
          return res.json({ mensaje: 'Publicación eliminada' });
        }
      );
    }
  );
});

// Obtener publicaciones de un usuario: GET /api/usuarios/:id/publicaciones
router.get('/usuarios/:id/publicaciones', (req, res) => {
  const usuarioId = Number(req.params.id);
  const viewerId = Number(req.query.viewer_id) || 0;
  if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
    return res.status(400).json({ error: 'El id de usuario no es válido' });
  }

  const sql = `
    SELECT p.id, p.usuario_id, p.mascota_id, p.titulo, p.descripcion, p.imagen,
           u.foto_perfil,
           p.estado, p.fecha_creacion, p.fecha_actualizacion,
           h.id AS ubicacion_historial_id,
           h.latitud AS ubicacion_latitud,
           h.longitud AS ubicacion_longitud,
           h.ciudad AS ciudad,
           h.colonia AS colonia,
           h.calle AS calle,
           (SELECT COUNT(*) FROM publicacion_likes pl WHERE pl.publicacion_id = p.id) AS likes_count,
           EXISTS (
             SELECT 1 FROM publicacion_likes pl
             WHERE pl.publicacion_id = p.id AND pl.usuario_id = ?
           ) AS liked_by_user,
           (SELECT COUNT(*) FROM comentarios c WHERE c.publicacion_id = p.id) AS comentarios_count
    FROM publicacion p
    JOIN usuario u ON p.usuario_id = u.id
    LEFT JOIN historial_ubicacion h ON h.id = (
      SELECT h2.id
      FROM historial_ubicacion h2
      WHERE h2.publicacion_id = p.id
      ORDER BY h2.fecha_creacion DESC, h2.id DESC
      LIMIT 1
    )
    WHERE p.usuario_id = ?
    ORDER BY p.fecha_creacion DESC, p.id DESC
  `;

  conexion.query(sql, [viewerId, usuarioId], (err, rows) => {
    if (err) {
      console.error('Error en MySQL al obtener publicaciones del usuario:', err);
      return res.status(500).json({ error: 'Error en la base de datos al obtener publicaciones' });
    }

    resolverDireccionesAntiguas(rows, (locationError, publicationsWithLocation) => {
      if (locationError) {
        console.error('Error al actualizar una dirección de publicación del usuario:', locationError);
        return res.status(500).json({ error: 'Error al obtener publicaciones del usuario' });
      }
      agregarImagenesPublicacion(publicationsWithLocation, (imageError, publications) => {
        if (imageError) {
          console.error('Error al obtener imágenes de publicaciones del usuario:', imageError);
          return res.status(500).json({ error: 'Error al obtener publicaciones del usuario' });
        }
        return res.json(publications);
      });
    });
  });
});

module.exports = router;