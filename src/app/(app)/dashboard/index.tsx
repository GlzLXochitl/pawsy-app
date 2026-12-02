import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Modal,
  Alert,
  Share,
} from 'react-native';
import { useAuth } from '../../../context/auth-context';
import { useProfile } from '../../../context/ProfileContext';
import { API_BASE_URL as API_URL } from '../../../config/api';
import { formatPublicationAddress, getCurrentDeviceLocation, PawsyLocation } from '../../../config/location';
import { PublicationImageGallery } from '../../../components/publication-image-gallery';
import { MapLocationPicker } from '../../../components/map-location-picker';

type Publicacion = {
  id: number;
  usuario_id: number;
  titulo?: string;
  descripcion?: string | null;
  imagen?: string | null;
  imagenes?: string[];
  nombre_usuario?: string;
  nombre?: string;
  apellidos?: string;
  foto_perfil?: string | null;
  estado?: string;
  fecha_creacion?: string;
  ciudad?: string | null;
  colonia?: string | null;
  calle?: string | null;
  ubicacion_error?: boolean;
  likes_count?: number;
  comentarios_count?: number;
};

const MAX_PUBLICATION_IMAGES = 5;
const MAX_PUBLICATION_IMAGE_SIZE = 5 * 1024 * 1024;

type Comentario = {
  id: number;
  usuario_id: number;
  nombre_usuario?: string;
  foto_perfil?: string | null;
  descripcion: string;
  fecha_creacion?: string;
};

function getProfileImageUrl(fotoPerfil?: string | null): string {
  if (!fotoPerfil) return `${API_URL}/profile-images/default_avatar.png`;
  if (fotoPerfil.startsWith('http')) return fotoPerfil;
  if (fotoPerfil.startsWith('/profile-images/')) return `${API_URL}${fotoPerfil}`;
  return `${API_URL}/profile-images/${encodeURIComponent(fotoPerfil)}`;
}

function formatCommentDate(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function DashboardScreen() {
  const { user } = useAuth();
  const { profile, refreshProfile } = useProfile();
  const { createPost } = useLocalSearchParams<{ createPost?: string }>();
  const [publicaciones, setPublicaciones] = useState<Publicacion[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<Record<number, boolean>>({});
  const [comments, setComments] = useState<Record<number, Comentario[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postDescription, setPostDescription] = useState('');
  const [postAddress, setPostAddress] = useState('');
  const [postImages, setPostImages] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [postStatus, setPostStatus] = useState('En búsqueda');
  const [postLocation, setPostLocation] = useState<PawsyLocation | null>(null);
  const [postLocationSource, setPostLocationSource] = useState<'actual' | 'mapa' | null>(null);
  const [resolvingPostLocation, setResolvingPostLocation] = useState(false);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [openComments, setOpenComments] = useState<Record<number, boolean>>({});
  const [replyTargets, setReplyTargets] = useState<Record<number, Comentario | null>>({});
  const [commentsCounts, setCommentsCounts] = useState<Record<number, number>>({});
  const [openPostMenu, setOpenPostMenu] = useState<number | null>(null);

  const seleccionarImagenesPublicacion = async () => {
    const remainingImages = MAX_PUBLICATION_IMAGES - postImages.length;
    if (remainingImages <= 0) {
      Alert.alert('Límite alcanzado', 'Puedes agregar hasta 5 fotos por publicación.');
      return;
    }

    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Permiso necesario', 'Permite el acceso a tus fotos para agregarlas a una publicación.');
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: remainingImages,
        quality: 0.8,
      });

      if (result.canceled) return;

      const oversizedImage = result.assets.find(
        (asset) => asset.fileSize !== undefined && asset.fileSize > MAX_PUBLICATION_IMAGE_SIZE,
      );
      if (oversizedImage) {
        Alert.alert('Imagen demasiado grande', 'Cada foto debe pesar 5 MB o menos.');
        return;
      }

      setPostImages((current) => [...current, ...result.assets].slice(0, MAX_PUBLICATION_IMAGES));
    } catch (error) {
      Alert.alert(
        'No se pudieron elegir las fotos',
        error instanceof Error ? error.message : 'Revisa el acceso a tu galería e inténtalo de nuevo.',
      );
    }
  };

  const cargarComentarios = useCallback(async (posts: Publicacion[]) => {
    await Promise.all(posts.map(async (post) => {
      try {
        const response = await fetch(`${API_URL}/api/publicaciones/${post.id}/comentarios`);
        if (!response.ok) return;
        const data = await response.json();
        const loadedComments = Array.isArray(data) ? data : [];
        setComments((prev) => ({ ...prev, [post.id]: loadedComments }));
        setCommentsCounts((prev) => ({ ...prev, [post.id]: loadedComments.length }));
      } catch {
        // Los comentarios no impiden mostrar la publicación.
      }
    }));
  }, []);

  const cargarPublicaciones = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const endpoint = `${API_URL}/api/publicaciones`;
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error(`Error ${response.status} al cargar publicaciones`);
      const data = await response.json();
      const posts = Array.isArray(data) ? data : [];
      setPublicaciones(posts);
      await cargarComentarios(posts);
    } catch (err: any) {
      setError(err?.message || 'No se pudieron cargar las publicaciones');
    } finally {
      setLoading(false);
    }
  }, [cargarComentarios]);

  useEffect(() => {
    if (createPost) {
      setCreateOpen(true);
      router.setParams({ createPost: undefined });
    }
  }, [createPost]);

  useFocusEffect(useCallback(() => {
    refreshProfile();
    cargarPublicaciones();
  }, [refreshProfile, cargarPublicaciones]));

  const refreshDashboard = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshProfile(), cargarPublicaciones()]);
    } finally {
      setRefreshing(false);
    }
  };

  const toggleLike = async (postId: number) => {
    if (!user?.id) return;
    const previous = !!likedIds[postId];
    setLikedIds((prev) => ({ ...prev, [postId]: !previous }));
    try {
      const response = await fetch(`${API_URL}/api/publicaciones/${postId}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario_id: user.id }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'No se pudo registrar la reacción.');
      }
      setLikedIds((prev) => ({ ...prev, [postId]: !!result.liked }));
    } catch (likeError) {
      setLikedIds((prev) => ({ ...prev, [postId]: previous }));
      Alert.alert(
        'No se pudo actualizar',
        likeError instanceof Error ? likeError.message : 'Intenta dar like nuevamente.',
      );
    }
  };

  const enviarComentario = async (postId: number) => {
    const texto = (commentDrafts[postId] || '').trim();
    const parentComment = replyTargets[postId];
    if (!texto || !user?.id) return;
    const mention = parentComment ? `@${parentComment.nombre_usuario || 'usuario'}` : '';
    const descripcion = mention && !texto.toLowerCase().startsWith(mention.toLowerCase())
      ? `${mention} ${texto}`
      : texto;

    try {
      const response = await fetch(`${API_URL}/api/publicaciones/${postId}/comentarios`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario_id: user.id, descripcion }),
      });
      const created = await response.json();
      if (!response.ok) {
        throw new Error(created.error || 'No se pudo guardar el comentario.');
      }
      const commentsResponse = await fetch(`${API_URL}/api/publicaciones/${postId}/comentarios`);
      if (!commentsResponse.ok) throw new Error('El comentario se guardó, pero no se pudo actualizar la lista.');
      const loadedComments = await commentsResponse.json();
      setComments((prev) => ({ ...prev, [postId]: Array.isArray(loadedComments) ? loadedComments : [] }));
      setCommentsCounts((prev) => ({
        ...prev,
        [postId]: (prev[postId] ?? comments[postId]?.length ?? 0) + 1,
      }));
      setOpenComments((prev) => ({ ...prev, [postId]: true }));
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      setReplyTargets((prev) => ({ ...prev, [postId]: null }));
    } catch (commentError) {
      Alert.alert(
        'No se pudo enviar',
        commentError instanceof Error ? commentError.message : 'Intenta publicar tu comentario nuevamente.',
      );
    }
  };

  useEffect(() => {
    if (createOpen) {
      setPostLocation(null);
      setPostLocationSource(null);
      setPostAddress('');
    }
  }, [createOpen]);

  const seleccionarUbicacionActual = async () => {
    setResolvingPostLocation(true);
    setPostLocation(null);
    setPostLocationSource(null);
    try {
      const location = await getCurrentDeviceLocation();
      setPostLocation(location);
      setPostLocationSource('actual');
      setPostAddress(location.calle || '');
    } catch (locationError) {
      Alert.alert(
        'No se pudo obtener la ubicación',
        locationError instanceof Error ? locationError.message : 'Revisa el permiso de ubicación e inténtalo nuevamente.',
      );
    } finally {
      setResolvingPostLocation(false);
    }
  };

  const crearPublicacion = async () => {
    if (!user?.id || (!postTitle.trim() && !postDescription.trim())) return;
    if (!postLocation || !postLocationSource) {
      Alert.alert('Elige una ubicación', 'Usa tu ubicación actual o selecciona un punto en el mapa.');
      return;
    }
    setCreating(true);
    try {
      const formData = new FormData();
      formData.append('usuario_id', String(user.id));
      formData.append('titulo', postTitle.trim() || 'Publicación');
      formData.append('descripcion', postDescription.trim());
      formData.append('estado', postStatus);
      formData.append('ubicacion', JSON.stringify({
        tipo: postLocationSource,
        ciudad: postLocation.ciudad,
        colonia: postLocation.colonia,
        calle: postAddress.trim() || postLocation.calle,
        latitud: postLocation.latitude,
        longitud: postLocation.longitude,
      }));

      for (const [index, asset] of postImages.entries()) {
        const mimeType = asset.mimeType || 'image/jpeg';
        const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
        const fileName = asset.fileName || `foto-${index + 1}.${extension}`;

        if (asset.file) {
          formData.append('imagenes', asset.file, fileName);
        } else if (Platform.OS === 'web') {
          const imageResponse = await fetch(asset.uri);
          if (!imageResponse.ok) throw new Error('No se pudo leer una de las fotos seleccionadas');
          const imageBlob = await imageResponse.blob();
          formData.append('imagenes', imageBlob, fileName);
        } else {
          formData.append('imagenes', new File(asset.uri));
        }
      }

      const response = await fetch(`${API_URL}/api/publicaciones`, {
        method: 'POST',
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Error ${response.status} al publicar`);
      setCreateOpen(false);
      setPostTitle('');
      setPostDescription('');
      setPostAddress('');
      setPostImages([]);
      setPostStatus('En búsqueda');
      setPostLocation(null);
      setPostLocationSource(null);
      await cargarPublicaciones();
    } catch (error) {
      Alert.alert(
        'No se pudo publicar',
        error instanceof Error ? error.message : 'Revisa tu conexión e inténtalo de nuevo.',
      );
    } finally {
      setCreating(false);
    }
  };

  const eliminarPublicacion = async (postId: number) => {
    if (!user?.id) return;
    Alert.alert(
      'Eliminar publicación',
      '¿Quieres eliminar esta publicación?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            await fetch(`${API_URL}/api/publicaciones/${postId}`, {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ usuario_id: user.id }),
            });
            setOpenPostMenu(null);
            await cargarPublicaciones();
          },
        },
      ]
    );
  };

  const compartirPublicacion = async (post: Publicacion) => {
    const autor = [post.nombre, post.apellidos]
      .filter((parte): parte is string => typeof parte === 'string' && parte.trim().length > 0)
      .join(' ')
      || (post.nombre_usuario ? `@${post.nombre_usuario}` : 'Usuario de Pawsy');
    const ubicacion = post.ubicacion_error
      ? 'No se pudo obtener la dirección'
      : formatPublicationAddress([post.calle, post.colonia, post.ciudad], 'No especificada');
    const fecha = post.fecha_creacion
      ? new Date(post.fecha_creacion).toLocaleString('es-MX', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'No disponible';
    const titulo = post.titulo?.trim() || 'Mascota reportada';
    const descripcion = post.descripcion?.trim() || 'Sin descripción adicional.';

    await Share.share({
      title: `${post.estado || 'Aviso'}: ${titulo} | Pawsy App`,
      message: [
        '🐾 Publicación de Pawsy App',
        '',
        `${post.estado || 'Aviso de mascota'}: ${titulo}`,
        '',
        descripcion,
        '',
        `Publicado por: ${autor}`,
        `Fecha: ${fecha}`,
        `Ubicación: ${ubicacion}`,
        '',
        '¿Tienes información sobre esta mascota? Contacta a quien publicó y ayúdanos a reunirla con su familia.',
      ].join('\n'),
    });
    setOpenPostMenu(null);
  };

  const toggleComments = async (postId: number) => {
    const isOpen = !!openComments[postId];
    setOpenComments((prev) => ({ ...prev, [postId]: !isOpen }));

    try {
      const response = await fetch(`${API_URL}/api/publicaciones/${postId}/comentarios`);
      if (!response.ok) return;
      const data = await response.json();
      const loadedComments = Array.isArray(data) ? data : [];
      setComments((prev) => ({ ...prev, [postId]: loadedComments }));
      setCommentsCounts((prev) => ({ ...prev, [postId]: loadedComments.length }));
    } catch {
      // Conserva el contador y los comentarios que ya estén cargados.
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#f4f7f5' }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refreshDashboard()}
            tintColor="#319d88"
          />
        }
      >
        {loading && (
          <View style={{ height: 120, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator color="#4badd1" />
          </View>
        )}
        {error && <Text style={{ color: '#c0392b', textAlign: 'center', marginBottom: 10 }}>{error}</Text>}

        {!loading && !error && publicaciones.length === 0 && (
          <View style={{ backgroundColor: '#fff', margin: 14, padding: 24, alignItems: 'center' }}>
            <Ionicons name="paw-outline" size={32} color="#8fb5a7" />
            <Text style={{ color: '#61736b', fontSize: 13, textAlign: 'center', marginTop: 8 }}>
              Aún no hay publicaciones. ¡Comparte el primer aviso!
            </Text>
          </View>
        )}

        {publicaciones.map((post) => {
          const isLiked = !!likedIds[post.id];
          const totalLikes = (post.likes_count || 0) + (isLiked ? 1 : 0);
          const postComments = comments[post.id] || [];
          const commentCount =
            commentsCounts[post.id] ??
            (postComments.length > 0
              ? postComments.length
              : post.comentarios_count ?? 0);
          const author = post.nombre_usuario || profile.usuario || 'Carlos Ramirez';
          const isOwnPost = post.usuario_id === user?.id;
          const location = post.ubicacion_error
            ? 'No se pudo obtener la dirección'
            : formatPublicationAddress([post.calle, post.colonia, post.ciudad]);
          const status = post.estado || 'En búsqueda';
          const statusStyle =
            status === 'Encontrado'
              ? { backgroundColor: '#51b7a3', color: '#fff' }
              : status === 'En Adopción'
                ? { backgroundColor: '#4faed1', color: '#fff' }
                : { backgroundColor: '#f1a44b', color: '#fff' };
          const imageUrls = post.imagenes?.length
            ? post.imagenes
            : post.imagen
              ? [post.imagen]
              : [];
          const resolvedImageUrls = imageUrls.map((image) =>
            image.startsWith('http') ? image : `${API_URL}${image}`,
          );
          const renderComment = (comment: Comentario) => (
            <View
              key={comment.id}
              style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 }}
            >
              <Image
                source={{ uri: getProfileImageUrl(comment.foto_perfil) }}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: '#e6f1ec',
                  marginRight: 8,
                }}
              />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                  <TouchableOpacity
                    onPress={() => router.push({ pathname: '/(app)/profile', params: { userId: String(comment.usuario_id) } } as any)}
                    accessibilityRole="link"
                    accessibilityLabel={`Ver el perfil de ${comment.nombre_usuario || 'Usuario'}`}
                  >
                    <Text style={{ color: '#354b42', fontSize: 13, fontWeight: '800' }}>
                      {comment.nombre_usuario || 'Usuario'}
                    </Text>
                  </TouchableOpacity>
                  {comment.fecha_creacion ? (
                    <Text style={{ color: '#8a9690', fontSize: 11, marginLeft: 7 }}>
                      {formatCommentDate(comment.fecha_creacion)}
                    </Text>
                  ) : null}
                </View>
                <Text style={{ color: '#48564f', fontSize: 13, lineHeight: 18, marginTop: 2 }}>
                  {comment.descripcion}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setReplyTargets((prev) => ({ ...prev, [post.id]: comment }));
                    setCommentDrafts((prev) => {
                      const body = (prev[post.id] || '').trim().replace(/^@\S+\s*/, '');
                      return { ...prev, [post.id]: `@${comment.nombre_usuario || 'usuario'} ${body}` };
                    });
                  }}
                  accessibilityRole="button"
                  style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
                >
                  <Text style={{ color: '#71827a', fontSize: 11, fontWeight: '700' }}>Responder</Text>
                </TouchableOpacity>
              </View>
            </View>
          );

          return (
            <View
              key={post.id}
              style={{
                backgroundColor: '#fff',
                marginBottom: 8,
                overflow: 'hidden',
                position: 'relative',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12 }}>
                <View style={{
                  width: 42,
                  height: 42,
                  borderRadius: 21,
                  backgroundColor: '#d9ecf0',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 9,
                  overflow: 'hidden',
                }}>
                  <Image
                    source={{
                      uri: getProfileImageUrl(
                        isOwnPost ? profile.foto_perfil : post.foto_perfil,
                      ),
                    }}
                    style={{ width: 42, height: 42 }}
                  />
                </View>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <TouchableOpacity
                    onPress={() => router.push({ pathname: '/(app)/profile', params: { userId: String(post.usuario_id) } } as any)}
                    accessibilityRole="link"
                    accessibilityLabel={`Ver el perfil de ${author}`}
                  >
                    <Text style={{ color: '#202020', fontSize: 15, fontWeight: '800' }} numberOfLines={1}>{author}</Text>
                  </TouchableOpacity>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{
                    borderRadius: 13,
                    paddingHorizontal: 9,
                    paddingVertical: 6,
                    marginRight: 2,
                    ...statusStyle,
                  }}>
                    <Text style={{ color: statusStyle.color, fontSize: 11, fontWeight: '800' }}>
                      {status}
                    </Text>
                  </View>
                  <TouchableOpacity
                    accessibilityLabel="Opciones de publicación"
                    onPress={() => setOpenPostMenu(openPostMenu === post.id ? null : post.id)}
                    hitSlop={8}
                    style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Ionicons name="ellipsis-horizontal" size={21} color="#666" />
                  </TouchableOpacity>
                </View>
              </View>

              {openPostMenu === post.id && (
                <View style={{
                  position: 'absolute',
                  top: 38,
                  right: 8,
                  width: 150,
                  backgroundColor: '#fff',
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: '#e2e8e5',
                  zIndex: 20,
                  elevation: 8,
                  paddingVertical: 4,
                }}>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 9 }}
                    onPress={() => compartirPublicacion(post)}
                  >
                    <Ionicons name="share-social-outline" size={16} color="#555" />
                    <Text style={{ color: '#555', fontSize: 11, marginLeft: 8 }}>Compartir</Text>
                  </TouchableOpacity>
                  {isOwnPost && (
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 9 }}
                      onPress={() => eliminarPublicacion(post.id)}
                    >
                      <Ionicons name="trash-outline" size={16} color="#c94d4d" />
                      <Text style={{ color: '#c94d4d', fontSize: 11, marginLeft: 8 }}>Eliminar</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 14, marginBottom: 8 }}>
                <Ionicons name="location-outline" size={15} color="#777" style={{ marginTop: 2 }} />
                <Text style={{ flex: 1, color: '#777', fontSize: 12, lineHeight: 18, marginLeft: 5 }}>
                  {location}
                </Text>
              </View>

              <Text style={{ paddingHorizontal: 14, color: '#263b33', fontSize: 17, fontWeight: '800', lineHeight: 22, marginBottom: 5 }}>
                {post.titulo?.trim() || 'Mascota reportada'}
              </Text>
              <Text style={{ paddingHorizontal: 14, color: '#3f4b46', fontSize: 14, lineHeight: 20, marginBottom: 12 }}>
                {post.descripcion?.trim() || 'Sin descripción'}
              </Text>

              <PublicationImageGallery
                images={resolvedImageUrls}
                accessibilityLabel={`Fotos de ${post.titulo || 'la publicación'}`}
              />

              <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 9 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
                    onPress={() => toggleLike(post.id)}
                  >
                    <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={23} color={isLiked ? '#e84e66' : '#d9507d'} />
                    <Text style={{ color: '#555', fontSize: 13 }}>{totalLikes}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
                    onPress={() => toggleComments(post.id)}
                  >
                    <Ionicons name="chatbubble-outline" size={21} color="#64766f" />
                    <Text style={{ color: '#64766f', fontSize: 13 }}>
                      {commentCount} {commentCount === 1 ? 'comentario' : 'comentarios'}
                    </Text>
                    <Ionicons
                      name={openComments[post.id] ? 'chevron-up' : 'chevron-down'}
                      size={12}
                      color="#777"
                    />
                  </TouchableOpacity>
                </View>

                {openComments[post.id] && (
                  <View style={{ borderTopWidth: 1, borderTopColor: '#ececec', marginTop: 8, paddingTop: 6 }}>
                    <View style={{ marginBottom: 8 }}>
                      {postComments.length === 0 ? (
                        <Text style={{ color: '#888', fontSize: 12, marginBottom: 7 }}>
                          Sé el primero en comentar.
                        </Text>
                      ) : postComments.map(renderComment)}
                    </View>
                    {replyTargets[post.id] ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                        <Text style={{ flex: 1, color: '#71827a', fontSize: 12 }}>
                          Respondiendo a @{replyTargets[post.id]?.nombre_usuario || 'Usuario'}
                        </Text>
                        <TouchableOpacity
                          onPress={() => {
                            setReplyTargets((prev) => ({ ...prev, [post.id]: null }));
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [post.id]: (prev[post.id] || '').replace(/^@\S+\s*/, ''),
                            }));
                          }}
                        >
                          <Text style={{ color: '#4b9d88', fontSize: 12, fontWeight: '700' }}>Cancelar</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#bac7bd', marginRight: 8 }}>
                        <Image
                          source={{ uri: getProfileImageUrl(profile.foto_perfil) }}
                          style={{ width: 32, height: 32, borderRadius: 16 }}
                        />
                      </View>
                      <TextInput
                        value={commentDrafts[post.id] || ''}
                        onChangeText={(text) => setCommentDrafts((prev) => ({ ...prev, [post.id]: text }))}
                        placeholder={replyTargets[post.id] ? 'Escribe tu respuesta...' : 'Escribe un comentario...'}
                        placeholderTextColor="#999"
                        style={{
                          flex: 1,
                          height: 36,
                          borderRadius: 16,
                          backgroundColor: '#f1f1f1',
                          paddingHorizontal: 12,
                          fontSize: 13,
                        }}
                      />
                      <TouchableOpacity
                        onPress={() => enviarComentario(post.id)}
                        style={{
                          marginLeft: 7,
                          height: 32,
                          borderRadius: 16,
                          backgroundColor: '#47a9d1',
                          paddingHorizontal: 12,
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>Enviar</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>

      <Modal
        visible={createOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateOpen(false)}
      >
        <View style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.45)',
          justifyContent: 'center',
          padding: 20,
        }}>
          <ScrollView
            style={{ maxHeight: '92%', backgroundColor: '#fff', borderRadius: 16 }}
            contentContainerStyle={{ padding: 18 }}
            keyboardShouldPersistTaps="handled"
          >
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: '#333' }}>
                Nueva publicación
              </Text>
              <TouchableOpacity onPress={() => setCreateOpen(false)}>
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <TextInput
              value={postTitle}
              onChangeText={setPostTitle}
              placeholder="Título"
              style={{ borderWidth: 1, borderColor: '#ddd', borderRadius: 10, padding: 12, marginBottom: 10 }}
            />
            <TextInput
              value={postDescription}
              onChangeText={setPostDescription}
              placeholder="Describe al perro perdido o encontrado"
              multiline
              style={{
                borderWidth: 1,
                borderColor: '#ddd',
                borderRadius: 10,
                padding: 12,
                height: 90,
                textAlignVertical: 'top',
                marginBottom: 10,
              }}
            />
            <View style={{ marginBottom: 12 }}>
              <TouchableOpacity
                onPress={seleccionarImagenesPublicacion}
                disabled={creating || postImages.length >= MAX_PUBLICATION_IMAGES}
                style={{
                  minHeight: 44,
                  borderWidth: 1,
                  borderColor: '#cbd9d1',
                  borderStyle: 'dashed',
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: postImages.length >= MAX_PUBLICATION_IMAGES ? 0.6 : 1,
                }}
              >
                <Ionicons name="images-outline" size={19} color="#38554a" />
                <Text style={{ color: '#38554a', fontWeight: '700', marginLeft: 7 }}>
                  {postImages.length >= MAX_PUBLICATION_IMAGES ? 'Máximo de 5 fotos' : 'Elegir fotos de la galería'}
                </Text>
              </TouchableOpacity>
              <Text style={{ color: '#718078', fontSize: 11, marginTop: 5 }}>
                Opcional · {postImages.length}/5 fotos · Máximo 5 MB por foto
              </Text>
              {postImages.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                  {postImages.map((image, index) => (
                    <View key={`${image.uri}-${index}`} style={{ marginRight: 8 }}>
                      <Image
                        source={{ uri: image.uri }}
                        style={{ width: 76, height: 76, borderRadius: 9, backgroundColor: '#e7ede9' }}
                      />
                      <TouchableOpacity
                        onPress={() => setPostImages((current) => current.filter((_, imageIndex) => imageIndex !== index))}
                        accessibilityRole="button"
                        accessibilityLabel={`Quitar foto ${index + 1}`}
                        style={{
                          position: 'absolute',
                          top: 3,
                          right: 3,
                          width: 24,
                          height: 24,
                          borderRadius: 12,
                          backgroundColor: 'rgba(0,0,0,0.65)',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons name="close" size={16} color="#fff" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>
            <Text style={{ color: '#38554a', fontSize: 12, fontWeight: '800', marginBottom: 7 }}>
              Ubicación del aviso
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 9 }}>
              <TouchableOpacity
                onPress={seleccionarUbicacionActual}
                disabled={resolvingPostLocation}
                style={{
                  flex: 1,
                  height: 40,
                  borderRadius: 9,
                  backgroundColor: '#edf7f4',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: resolvingPostLocation ? 0.6 : 1,
                }}
              >
                <Ionicons name="locate-outline" size={16} color="#319d88" />
                <Text style={{ color: '#319d88', fontSize: 11, fontWeight: '800', marginLeft: 6 }}>
                  Ubicación actual
                </Text>
              </TouchableOpacity>
              {Platform.OS !== 'web' && (
                <TouchableOpacity
                  onPress={() => setMapPickerOpen(true)}
                  disabled={resolvingPostLocation || creating}
                  style={{
                    flex: 1,
                    height: 40,
                    borderRadius: 9,
                    backgroundColor: '#edf7f4',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="map-outline" size={16} color="#319d88" />
                  <Text style={{ color: '#319d88', fontSize: 11, fontWeight: '800', marginLeft: 6 }}>
                    Elegir en mapa
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              marginBottom: 11,
              backgroundColor: '#edf7f4',
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 9,
            }}>
              <Ionicons name="location-outline" size={16} color="#4a9aa1" />
              <Text style={{ color: '#5c7771', fontSize: 10, marginLeft: 5, flex: 1 }} numberOfLines={3}>
                {resolvingPostLocation
                  ? 'Buscando la ubicación...'
                  : postLocation
                    ? `${postLocationSource === 'mapa' ? 'Punto del mapa' : 'Ubicación actual'}: ${postLocation.label}`
                    : 'La publicación usará la ciudad, colonia y calle detectadas desde tu dispositivo.'}
              </Text>
              {resolvingPostLocation ? <ActivityIndicator size="small" color="#4a9aa1" /> : null}
            </View>
            <TextInput
              value={postAddress}
              onChangeText={setPostAddress}
              placeholder="Calle o referencia (opcional)"
              maxLength={100}
              style={{
                borderWidth: 1,
                borderColor: '#dce7e1',
                borderRadius: 9,
                paddingHorizontal: 11,
                height: 42,
                color: '#344a40',
                fontSize: 12,
                marginBottom: 10,
              }}
            />
            {!postLocation ? (
              <Text style={{ color: '#87958e', fontSize: 10, marginBottom: 10 }}>
                Selecciona la ubicación del aviso. Si no se detecta la dirección, puedes escribir una referencia.
              </Text>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
              {['En búsqueda', 'Encontrado', 'En Adopción'].map((status) => (
                <TouchableOpacity
                  key={status}
                  onPress={() => setPostStatus(status)}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    paddingVertical: 8,
                    borderRadius: 8,
                    backgroundColor: postStatus === status ? '#47a9d1' : '#edf2f0',
                  }}
                >
                  <Text style={{ fontSize: 10, color: postStatus === status ? '#fff' : '#555' }}>
                    {status}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              onPress={crearPublicacion}
              disabled={creating || resolvingPostLocation || !postLocation || !postLocationSource}
              style={{
                backgroundColor: creating || resolvingPostLocation || !postLocation || !postLocationSource ? '#8bbeca' : '#47a9d1',
                borderRadius: 10,
                alignItems: 'center',
                paddingVertical: 13,
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '800' }}>
                {creating ? 'Publicando...' : 'Publicar'}
              </Text>
            </TouchableOpacity>
          </View>
          </ScrollView>
        </View>
      </Modal>

      <MapLocationPicker
        visible={mapPickerOpen}
        onClose={() => setMapPickerOpen(false)}
        initialLocation={postLocation}
        onSelect={(location) => {
          setPostLocation(location);
          setPostLocationSource('mapa');
          setPostAddress(location.calle || '');
        }}
      />
    </View>
  );
}
