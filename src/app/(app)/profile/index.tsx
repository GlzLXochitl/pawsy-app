import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Image,
  RefreshControl,
  Share,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { API_BASE_URL } from '../../../config/api';
import { useAuth } from '../../../context/auth-context';
import { ProfileData, useProfile } from '../../../context/ProfileContext';
import { PublicationImageGallery } from '../../../components/publication-image-gallery';

type UserPublication = {
  id: number;
  titulo: string;
  descripcion?: string | null;
  imagen?: string | null;
  imagenes?: string[];
  estado: string;
  fecha_creacion: string;
  likes_count?: number;
  comentarios_count?: number;
  ciudad?: string | null;
  colonia?: string | null;
  calle?: string | null;
  liked_by_user?: number | boolean;
};

type Comment = {
  id: number;
  usuario_id: number;
  nombre_usuario?: string;
  foto_perfil?: string | null;
  descripcion: string;
  fecha_creacion?: string;
};

type ContactRequestStatus = 'ninguna' | 'pendiente' | 'aceptada' | 'rechazada';

type IncomingContactRequest = {
  id: number;
  solicitante_id: number;
  nombre_usuario: string;
  nombre: string;
  apellidos?: string | null;
  foto_perfil?: string | null;
};

const EMPTY_PROFILE: ProfileData = { nombre: '', usuario: '', ubicacion: '' };

function getCommentAvatarUrl(fotoPerfil?: string | null): string {
  if (!fotoPerfil) return `${API_BASE_URL}/profile-images/default_avatar.png`;
  if (fotoPerfil.startsWith('http')) return fotoPerfil;
  if (fotoPerfil.startsWith('/profile-images/')) return `${API_BASE_URL}${fotoPerfil}`;
  return `${API_BASE_URL}/profile-images/${encodeURIComponent(fotoPerfil)}`;
}

function formatCommentDate(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Profile() {
  const {
    userId,
    profile: ownProfile,
    loading: ownProfileLoading,
    error: ownProfileError,
    refreshProfile,
  } = useProfile();
  const { accessToken } = useAuth();
  const { userId: requestedUserId } = useLocalSearchParams<{ userId?: string }>();
  const requestedId = requestedUserId ? Number(requestedUserId) : null;
  const profileId = requestedId && Number.isInteger(requestedId) && requestedId > 0 ? requestedId : userId;
  const isOwnProfile = profileId === userId;
  const [publicaciones, setPublicaciones] = useState<UserPublication[]>([]);
  const [publicProfile, setPublicProfile] = useState<ProfileData | null>(null);
  const [publicProfileLoading, setPublicProfileLoading] = useState(false);
  const [publicProfileError, setPublicProfileError] = useState<string | null>(null);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [postsError, setPostsError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [contactRequestStatus, setContactRequestStatus] = useState<ContactRequestStatus>('ninguna');
  const [sendingContactRequest, setSendingContactRequest] = useState(false);
  const [contactRequestError, setContactRequestError] = useState<string | null>(null);
  const [incomingContactRequests, setIncomingContactRequests] = useState<IncomingContactRequest[]>([]);
  const [loadingIncomingContactRequests, setLoadingIncomingContactRequests] = useState(false);
  const [incomingContactRequestsError, setIncomingContactRequestsError] = useState<string | null>(null);
  const [respondingContactRequestId, setRespondingContactRequestId] = useState<number | null>(null);
  const [likedIds, setLikedIds] = useState<Record<number, boolean>>({});
  const [comments, setComments] = useState<Record<number, Comment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});
  const [openComments, setOpenComments] = useState<Record<number, boolean>>({});
  const [replyTargets, setReplyTargets] = useState<Record<number, Comment | null>>({});
  const [commentsCounts, setCommentsCounts] = useState<Record<number, number>>({});
  const [openPostMenu, setOpenPostMenu] = useState<number | null>(null);
  const profile = isOwnProfile ? ownProfile : publicProfile ?? EMPTY_PROFILE;
  const profileLoading = isOwnProfile ? ownProfileLoading : publicProfileLoading;
  const profileError = isOwnProfile ? ownProfileError : publicProfileError;

  const loadPublicProfile = useCallback(async () => {
    if (isOwnProfile || !profileId) return;
    setPublicProfileLoading(true);
    setPublicProfileError(null);
    setPublicProfile(null);
    setContactRequestStatus('ninguna');
    setContactRequestError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/usuarios/${profileId}/publico`);
      if (!response.ok) throw new Error(`Error ${response.status} al cargar el perfil`);
      const data = await response.json();
      if (!accessToken) throw new Error('Inicia sesión nuevamente para ver los datos de contacto.');
      const authHeaders = { Authorization: `Bearer ${accessToken}` };
      const statusResponse = await fetch(`${API_BASE_URL}/api/usuarios/${profileId}/solicitud-contacto`, {
        headers: authHeaders,
      });
      if (!statusResponse.ok) {
        throw new Error(`Error ${statusResponse.status} al consultar la solicitud de contacto`);
      }
      const statusResult = await statusResponse.json();
      const status: ContactRequestStatus = statusResult.estado || 'ninguna';
      setContactRequestStatus(status);

      let contactData: { email?: string | null; celular?: string | null } = {};
      if (status === 'aceptada') {
        const contactResponse = await fetch(`${API_BASE_URL}/api/usuarios/${profileId}/contacto`, {
          headers: authHeaders,
        });
        if (!contactResponse.ok) {
          throw new Error(`Error ${contactResponse.status} al cargar los datos de contacto`);
        }
        contactData = await contactResponse.json();
      }

      const location = [data.colonia, data.ciudad].filter(Boolean).join(', ') || 'Sin ubicación';
      setPublicProfile({
        id: data.id,
        nombre: data.nombre || '',
        apellidos: data.apellidos || '',
        usuario: data.nombre_usuario || '',
        ubicacion: location,
        foto_perfil: data.foto_perfil || null,
        email: contactData.email || '',
        celular: contactData.celular || null,
      });
    } catch (error) {
      setPublicProfileError(error instanceof Error ? error.message : 'No se pudo cargar el perfil');
    } finally {
      setPublicProfileLoading(false);
    }
  }, [accessToken, isOwnProfile, profileId]);

  const loadIncomingContactRequests = useCallback(async () => {
    if (!isOwnProfile) return;
    if (!accessToken) {
      setIncomingContactRequestsError('Inicia sesión nuevamente para consultar solicitudes.');
      return;
    }

    setLoadingIncomingContactRequests(true);
    setIncomingContactRequestsError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/usuarios/solicitudes-contacto/pendientes`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'No se pudieron cargar las solicitudes de contacto.');
      }
      if (!Array.isArray(result)) throw new Error('La lista de solicitudes no es válida.');
      setIncomingContactRequests(result);
    } catch (error) {
      setIncomingContactRequestsError(
        error instanceof Error ? error.message : 'No se pudieron cargar las solicitudes de contacto.',
      );
    } finally {
      setLoadingIncomingContactRequests(false);
    }
  }, [accessToken, isOwnProfile]);

  const requestContactData = async () => {
    if (!profileId || !accessToken || sendingContactRequest) return;
    setSendingContactRequest(true);
    setContactRequestError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/usuarios/${profileId}/solicitud-contacto`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'No se pudo enviar la solicitud de contacto.');
      }
      const status: ContactRequestStatus = result.estado || 'pendiente';
      setContactRequestStatus(status);
      if (status === 'pendiente') {
        Alert.alert('Solicitud enviada', 'La otra persona podrá aceptar o rechazar tu solicitud.');
      } else if (status === 'aceptada') {
        await loadPublicProfile();
      }
    } catch (error) {
      setContactRequestError(
        error instanceof Error ? error.message : 'No se pudo enviar la solicitud de contacto.',
      );
    } finally {
      setSendingContactRequest(false);
    }
  };

  const respondToContactRequest = async (requestId: number, decision: 'aceptar' | 'rechazar') => {
    if (!accessToken || respondingContactRequestId !== null) return;
    setRespondingContactRequestId(requestId);
    setIncomingContactRequestsError(null);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/usuarios/solicitudes-contacto/${requestId}/respuesta`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ decision }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'No se pudo responder la solicitud de contacto.');
      }
      setIncomingContactRequests((current) => current.filter((request) => request.id !== requestId));
      Alert.alert(
        decision === 'aceptar' ? 'Solicitud aceptada' : 'Solicitud rechazada',
        decision === 'aceptar'
          ? 'Esta persona ya puede ver y copiar tus datos de contacto.'
          : 'Esta persona no podrá ver tus datos de contacto.',
      );
    } catch (error) {
      setIncomingContactRequestsError(
        error instanceof Error ? error.message : 'No se pudo responder la solicitud de contacto.',
      );
    } finally {
      setRespondingContactRequestId(null);
    }
  };

  const loadPublicaciones = useCallback(async () => {
    if (!profileId) {
      setPublicaciones([]);
      return;
    }

    setLoadingPosts(true);
    setPostsError(null);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/usuarios/${profileId}/publicaciones?viewer_id=${userId || 0}`,
      );
      if (!response.ok) {
        throw new Error(`Error ${response.status} al cargar tus publicaciones`);
      }
      const data = await response.json();
      const posts: UserPublication[] = Array.isArray(data) ? data : [];
      setPublicaciones(posts);
      setLikedIds(Object.fromEntries(posts.map((post) => [post.id, !!post.liked_by_user])));
    } catch (err) {
      setPostsError(err instanceof Error ? err.message : 'No se pudieron cargar tus publicaciones');
    } finally {
      setLoadingPosts(false);
    }
  }, [profileId, userId]);

  useFocusEffect(useCallback(() => {
    if (isOwnProfile) {
      void refreshProfile();
      void loadIncomingContactRequests();
    } else {
      void loadPublicProfile();
    }
    loadPublicaciones();
  }, [isOwnProfile, refreshProfile, loadIncomingContactRequests, loadPublicProfile, loadPublicaciones]));

  const refrescar = async () => {
    setRefreshing(true);
    await Promise.all([
      isOwnProfile ? refreshProfile() : loadPublicProfile(),
      isOwnProfile ? loadIncomingContactRequests() : Promise.resolve(),
      loadPublicaciones(),
    ]);
    setRefreshing(false);
  };

  const avatarPath = profile.foto_perfil || 'default_avatar.png';
  const avatarUri = avatarPath.startsWith('http')
    ? avatarPath
    : avatarPath.startsWith('/profile-images/')
      ? `${API_BASE_URL}${avatarPath}`
      : `${API_BASE_URL}/profile-images/${encodeURIComponent(avatarPath)}`;
  useEffect(() => {
    setAvatarError(false);
  }, [avatarUri]);
  const nombreCompleto = [profile.nombre, profile.apellidos]
    .filter((parte) => typeof parte === 'string' && parte.trim())
    .join(' ');
  const contacto = [
    profile.email ? `Correo: ${profile.email}` : null,
    profile.celular ? `Celular: ${profile.celular}` : null,
  ].filter((dato): dato is string => dato !== null).join('\n');

  const copiarContacto = async () => {
    try {
      await Clipboard.setStringAsync(contacto);
      Alert.alert('Copiado', 'La información de contacto se copió al portapapeles.');
    } catch {
      Alert.alert('No se pudo copiar', 'Intenta copiar la información de contacto nuevamente.');
    }
  };

  const toggleLike = async (postId: number) => {
    if (!userId) return;
    const wasLiked = !!likedIds[postId];
    setLikedIds((previous) => ({ ...previous, [postId]: !wasLiked }));
    try {
      const response = await fetch(`${API_BASE_URL}/api/publicaciones/${postId}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario_id: userId }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || `Error ${response.status}`);
      }
      setLikedIds((previous) => ({ ...previous, [postId]: !!result.liked }));
    } catch (likeError) {
      setLikedIds((previous) => ({ ...previous, [postId]: wasLiked }));
      Alert.alert(
        'No se pudo actualizar',
        likeError instanceof Error ? likeError.message : 'Intenta dar like nuevamente.',
      );
    }
  };

  const toggleComments = async (postId: number) => {
    if (openComments[postId]) {
      setOpenComments((previous) => ({ ...previous, [postId]: false }));
      return;
    }
    setOpenComments((previous) => ({ ...previous, [postId]: true }));
    try {
      const response = await fetch(`${API_BASE_URL}/api/publicaciones/${postId}/comentarios`);
      if (!response.ok) throw new Error(`Error ${response.status}`);
      const data = await response.json();
      const loaded = Array.isArray(data) ? data : [];
      setComments((previous) => ({ ...previous, [postId]: loaded }));
      setCommentsCounts((previous) => ({ ...previous, [postId]: loaded.length }));
    } catch {
      Alert.alert('No se pudieron cargar los comentarios', 'Intenta abrirlos nuevamente.');
    }
  };

  const enviarComentario = async (postId: number) => {
    const texto = (commentDrafts[postId] || '').trim();
    const parentComment = replyTargets[postId];
    if (!texto || !userId) return;
    const mention = parentComment ? `@${parentComment.nombre_usuario || 'usuario'}` : '';
    const descripcion = mention && !texto.toLowerCase().startsWith(mention.toLowerCase())
      ? `${mention} ${texto}`
      : texto;
    try {
      const response = await fetch(`${API_BASE_URL}/api/publicaciones/${postId}/comentarios`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario_id: userId, descripcion }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || `Error ${response.status}`);
      }
      const commentsResponse = await fetch(`${API_BASE_URL}/api/publicaciones/${postId}/comentarios`);
      if (!commentsResponse.ok) throw new Error('El comentario se guardó, pero no se pudo actualizar la lista.');
      const loadedComments = await commentsResponse.json();
      const postComments = Array.isArray(loadedComments) ? loadedComments : [];
      setComments((previous) => ({ ...previous, [postId]: postComments }));
      setCommentsCounts((previous) => ({
        ...previous,
        [postId]: postComments.length,
      }));
      setCommentDrafts((previous) => ({ ...previous, [postId]: '' }));
      setOpenComments((previous) => ({ ...previous, [postId]: true }));
      setReplyTargets((previous) => ({ ...previous, [postId]: null }));
    } catch (commentError) {
      Alert.alert(
        'No se pudo enviar',
        commentError instanceof Error ? commentError.message : 'Intenta publicar tu comentario nuevamente.',
      );
    }
  };

  const compartirPublicacion = async (publicacion: UserPublication) => {
    const ubicacion = [publicacion.calle, publicacion.colonia, publicacion.ciudad]
      .filter((parte): parte is string => typeof parte === 'string' && parte.trim().length > 0)
      .join(', ') || profile.ubicacion || 'No especificada';
    try {
      await Share.share({
        title: `${publicacion.estado}: ${publicacion.titulo} | Pawsy App`,
        message: [
          'Publicación de Pawsy App',
          '',
          `${publicacion.estado}: ${publicacion.titulo}`,
          publicacion.descripcion || '',
          '',
          `Publicado por: ${nombreCompleto || profile.usuario || 'Usuario de Pawsy'}`,
          `Fecha: ${formatDate(publicacion.fecha_creacion)}`,
          `Ubicación: ${ubicacion}`,
          '',
          '¿Tienes información sobre esta mascota? Contacta a quien publicó.',
        ].filter(Boolean).join('\n'),
      });
      setOpenPostMenu(null);
    } catch {
      Alert.alert('No se pudo compartir', 'Intenta compartir la publicación nuevamente.');
    }
  };

  const eliminarPublicacion = (publicacionId: number) => {
    if (!userId) return;
    Alert.alert('Eliminar publicación', '¿Quieres eliminar esta publicación?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            const response = await fetch(`${API_BASE_URL}/api/publicaciones/${publicacionId}`, {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ usuario_id: userId }),
            });
            if (!response.ok) throw new Error(`Error ${response.status}`);
            setOpenPostMenu(null);
            await loadPublicaciones();
          } catch {
            Alert.alert('No se pudo eliminar', 'Intenta eliminar la publicación nuevamente.');
          }
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#f1f8f4' }}>
      {!isOwnProfile ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 10 }}>
          <TouchableOpacity
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Volver"
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="arrow-back" size={23} color="#4d9f8b" />
          </TouchableOpacity>
          <Text style={{ color: '#354b42', fontSize: 18, fontWeight: '800', marginLeft: 8 }}>
            Perfil
          </Text>
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refrescar} tintColor="#319d88" />}
      >
        <View style={{
          backgroundColor: '#fff',
          borderRadius: 18,
          padding: 18,
          alignItems: 'center',
          borderWidth: 1,
          borderColor: '#e3ede7',
        }}>
          <View style={{
            width: 96,
            height: 96,
            borderRadius: 48,
            backgroundColor: '#e6f1ec',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}>
            {!avatarError ? (
              <Image
                source={{ uri: avatarUri }}
                onError={() => setAvatarError(true)}
                style={{ width: 96, height: 96 }}
              />
            ) : (
              <Ionicons name="person" size={44} color="#79a194" />
            )}
          </View>

          {profileLoading && !profile.nombre ? (
            <ActivityIndicator color="#319d88" style={{ marginTop: 14 }} />
          ) : (
            <>
              <Text style={{ color: '#263b33', fontSize: 22, fontWeight: '800', marginTop: 12, textAlign: 'center' }}>
                {nombreCompleto || 'Completa tu perfil'}
              </Text>
              <Text style={{ color: '#71827a', fontSize: 14, marginTop: 3 }}>
                @{profile.usuario || 'usuario'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
                <Ionicons name="location-outline" size={16} color="#559887" />
                <Text style={{ color: '#61736b', fontSize: 13, marginLeft: 4, textAlign: 'center' }}>
                  {profile.ubicacion || 'Sin ubicación'}
                </Text>
              </View>
            </>
          )}

          {isOwnProfile ? (
            <TouchableOpacity
              onPress={() => router.push('/(app)/profile/edit-profile' as any)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: '#f1f7f4',
                borderRadius: 16,
                paddingVertical: 7,
                paddingHorizontal: 11,
                marginTop: 13,
              }}
            >
              <Ionicons name="create-outline" size={15} color="#568f7f" />
              <Text style={{ color: '#568f7f', fontSize: 12, fontWeight: '600', marginLeft: 5 }}>
                Editar
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {isOwnProfile ? (
          <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 14, marginTop: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: '#354b42', fontSize: 14, fontWeight: '700' }}>
                Solicitudes de contacto
              </Text>
              {incomingContactRequests.length > 0 ? (
                <View style={{
                  minWidth: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: '#eaf5f0',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 6,
                }}>
                  <Text style={{ color: '#319d88', fontSize: 11, fontWeight: '800' }}>
                    {incomingContactRequests.length}
                  </Text>
                </View>
              ) : null}
            </View>

            {loadingIncomingContactRequests ? (
              <ActivityIndicator color="#319d88" style={{ marginTop: 12 }} />
            ) : incomingContactRequestsError ? (
              <View style={{ marginTop: 9 }}>
                <Text style={{ color: '#b04a4a', fontSize: 12 }}>
                  {incomingContactRequestsError}
                </Text>
                <TouchableOpacity onPress={() => void loadIncomingContactRequests()} style={{ marginTop: 6 }}>
                  <Text style={{ color: '#319d88', fontSize: 12, fontWeight: '700' }}>Intentar de nuevo</Text>
                </TouchableOpacity>
              </View>
            ) : incomingContactRequests.length === 0 ? (
              <Text style={{ color: '#71827a', fontSize: 12, marginTop: 9 }}>
                No tienes solicitudes pendientes.
              </Text>
            ) : (
              <View style={{ marginTop: 9 }}>
                {incomingContactRequests.map((request) => {
                  const requesterName = [request.nombre, request.apellidos].filter(Boolean).join(' ')
                    || `@${request.nombre_usuario}`;
                  const isResponding = respondingContactRequestId === request.id;

                  return (
                    <View
                      key={request.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingVertical: 9,
                        borderTopWidth: 1,
                        borderTopColor: '#edf2ef',
                      }}
                    >
                      <Image
                        source={{ uri: getCommentAvatarUrl(request.foto_perfil) }}
                        style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#e6f1ec' }}
                      />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={{ color: '#354b42', fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                          {requesterName}
                        </Text>
                        <Text style={{ color: '#71827a', fontSize: 11, marginTop: 2 }} numberOfLines={1}>
                          @{request.nombre_usuario} solicita tus datos
                        </Text>
                        <View style={{ flexDirection: 'row', marginTop: 7 }}>
                          <TouchableOpacity
                            onPress={() => void respondToContactRequest(request.id, 'aceptar')}
                            disabled={respondingContactRequestId !== null}
                            accessibilityRole="button"
                            accessibilityLabel={`Aceptar solicitud de ${request.nombre_usuario}`}
                            style={{
                              backgroundColor: '#319d88',
                              borderRadius: 8,
                              paddingVertical: 6,
                              paddingHorizontal: 12,
                              opacity: respondingContactRequestId !== null ? 0.6 : 1,
                            }}
                          >
                            <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>
                              {isResponding ? 'Procesando...' : 'Aceptar'}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => void respondToContactRequest(request.id, 'rechazar')}
                            disabled={respondingContactRequestId !== null}
                            accessibilityRole="button"
                            accessibilityLabel={`Rechazar solicitud de ${request.nombre_usuario}`}
                            style={{
                              backgroundColor: '#f5efed',
                              borderRadius: 8,
                              paddingVertical: 6,
                              paddingHorizontal: 12,
                              marginLeft: 7,
                              opacity: respondingContactRequestId !== null ? 0.6 : 1,
                            }}
                          >
                            <Text style={{ color: '#9b5b51', fontSize: 11, fontWeight: '800' }}>Rechazar</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}

        {!isOwnProfile && profileId && publicProfile ? (
          <TouchableOpacity
            onPress={() => router.push({
              pathname: '/(app)/chat/[userId]',
              params: { userId: String(profileId) },
            } as any)}
            accessibilityRole="button"
            accessibilityLabel={`Enviar mensaje privado a ${profile.usuario}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#4badd1',
              borderRadius: 14,
              paddingVertical: 13,
              marginTop: 12,
            }}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={19} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800', marginLeft: 8 }}>
              Enviar mensaje privado
            </Text>
          </TouchableOpacity>
        ) : null}

        {!isOwnProfile && profileId && publicProfile && contactRequestStatus !== 'aceptada' ? (
          <View style={{ marginTop: 10 }}>
            <TouchableOpacity
              onPress={() => void requestContactData()}
              disabled={sendingContactRequest || contactRequestStatus === 'pendiente'}
              accessibilityRole="button"
              accessibilityLabel={
                contactRequestStatus === 'pendiente'
                  ? 'Solicitud de contacto pendiente'
                  : 'Solicitar datos de contacto'
              }
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: contactRequestStatus === 'pendiente' ? '#e9f1ed' : '#319d88',
                borderRadius: 14,
                paddingVertical: 12,
                opacity: sendingContactRequest ? 0.7 : 1,
              }}
            >
              <Ionicons
                name={contactRequestStatus === 'pendiente' ? 'time-outline' : 'person-add-outline'}
                size={18}
                color={contactRequestStatus === 'pendiente' ? '#71827a' : '#fff'}
              />
              <Text style={{
                color: contactRequestStatus === 'pendiente' ? '#71827a' : '#fff',
                fontSize: 13,
                fontWeight: '800',
                marginLeft: 8,
              }}>
                {sendingContactRequest
                  ? 'Enviando solicitud...'
                  : contactRequestStatus === 'pendiente'
                    ? 'Solicitud pendiente'
                    : contactRequestStatus === 'rechazada'
                      ? 'Solicitar de nuevo'
                      : 'Solicitar datos de contacto'}
              </Text>
            </TouchableOpacity>
            {contactRequestError ? (
              <Text style={{ color: '#b04a4a', fontSize: 12, marginTop: 6 }}>
                {contactRequestError}
              </Text>
            ) : null}
          </View>
        ) : null}

        {(isOwnProfile || !!publicProfile) && (profile.email || profile.celular) && (
          <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 14, marginTop: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <TouchableOpacity
                onPress={() => setContactOpen((open) => !open)}
                accessibilityRole="button"
                accessibilityLabel={contactOpen ? 'Ocultar datos de contacto' : 'Mostrar datos de contacto'}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
              >
                <Text style={{ color: '#354b42', fontSize: 14, fontWeight: '700' }}>
                  Datos de contacto
                </Text>
                <Ionicons
                  name={contactOpen ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color="#71827a"
                  style={{ marginLeft: 6 }}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={copiarContacto}
                accessibilityRole="button"
                accessibilityLabel="Copiar información de contacto"
                style={{ flexDirection: 'row', alignItems: 'center', padding: 4 }}
              >
                <Ionicons name="copy-outline" size={14} color="#6e9285" />
                <Text style={{ color: '#6e9285', fontSize: 11, marginLeft: 4 }}>Copiar</Text>
              </TouchableOpacity>
            </View>
            {contactOpen && (
              <View style={{ marginTop: 12 }}>
                {profile.email ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: profile.celular ? 9 : 0 }}>
                    <Ionicons name="mail-outline" size={16} color="#579886" />
                    <Text style={{ color: '#687a72', fontSize: 13, marginLeft: 9 }}>{profile.email}</Text>
                  </View>
                ) : null}
                {profile.celular ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Ionicons name="call-outline" size={16} color="#579886" />
                    <Text style={{ color: '#687a72', fontSize: 13, marginLeft: 9 }}>{profile.celular}</Text>
                  </View>
                ) : null}
              </View>
            )}
          </View>
        )}

        {loadingPosts ? (
          <ActivityIndicator color="#319d88" style={{ marginTop: 18 }} />
        ) : postsError ? (
          <View style={{ backgroundColor: '#fff', borderRadius: 14, padding: 16, marginTop: 14 }}>
            <Text style={{ color: '#b04a4a', fontSize: 13 }}>{postsError}</Text>
            <TouchableOpacity onPress={loadPublicaciones} style={{ marginTop: 10 }}>
              <Text style={{ color: '#319d88', fontWeight: '700' }}>Intentar de nuevo</Text>
            </TouchableOpacity>
          </View>
        ) : publicaciones.length === 0 ? (
          <View style={{ backgroundColor: '#fff', borderRadius: 14, padding: 20, alignItems: 'center', marginTop: 14 }}>
            <Ionicons name="paw-outline" size={30} color="#8fb5a7" />
            <Text style={{ color: '#61736b', fontSize: 13, textAlign: 'center', marginTop: 8 }}>
              {isOwnProfile
                ? 'Aún no tienes publicaciones. Comparte un aviso para ayudar a una mascota.'
                : 'Este usuario aún no tiene publicaciones.'}
            </Text>
          </View>
        ) : (
          publicaciones.map((publicacion) => {
            const liked = !!likedIds[publicacion.id];
            const totalLikes = (publicacion.likes_count || 0)
              + (liked ? 1 : 0)
              - (publicacion.liked_by_user ? 1 : 0);
            const postComments = comments[publicacion.id] || [];
            const commentCount = commentsCounts[publicacion.id] ?? publicacion.comentarios_count ?? 0;
            const location = [publicacion.calle, publicacion.colonia, publicacion.ciudad]
              .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
              .join(', ') || profile.ubicacion || 'Sin ubicación';
            const imageUris = publicacion.imagenes?.length
              ? publicacion.imagenes
              : publicacion.imagen
                ? [publicacion.imagen]
                : [];
            const statusColor = publicacion.estado === 'Encontrado'
              ? '#51b7a3'
              : publicacion.estado === 'En Adopción'
                ? '#4faed1'
                : '#f1a44b';
            const renderComment = (comment: Comment) => (
              <View
                key={comment.id}
                style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 9 }}
              >
                <Image
                  source={{ uri: getCommentAvatarUrl(comment.foto_perfil) }}
                  style={{
                    width: 33,
                    height: 33,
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
                      <Text style={{ color: '#354b42', fontSize: 12, fontWeight: '800' }}>
                        {comment.nombre_usuario || 'Usuario'}
                      </Text>
                    </TouchableOpacity>
                    {comment.fecha_creacion ? (
                      <Text style={{ color: '#8a9690', fontSize: 10, marginLeft: 7 }}>
                        {formatCommentDate(comment.fecha_creacion)}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={{ color: '#48564f', fontSize: 12, lineHeight: 17, marginTop: 2 }}>
                    {comment.descripcion}
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setReplyTargets((previous) => ({ ...previous, [publicacion.id]: comment }));
                      setCommentDrafts((previous) => {
                        const body = (previous[publicacion.id] || '').trim().replace(/^@\S+\s*/, '');
                        return { ...previous, [publicacion.id]: `@${comment.nombre_usuario || 'usuario'} ${body}` };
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
              <View key={publicacion.id} style={{
                backgroundColor: '#fff',
                borderRadius: 10,
                marginTop: 14,
                marginBottom: 2,
                overflow: 'hidden',
                position: 'relative',
                borderWidth: 1,
                borderColor: '#e4ece7',
              }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12, paddingBottom: 9 }}>
                  <View style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: '#e6f1ec',
                    overflow: 'hidden',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginRight: 9,
                  }}>
                    {!avatarError ? (
                      <Image source={{ uri: avatarUri }} onError={() => setAvatarError(true)} style={{ width: 36, height: 36 }} />
                    ) : (
                      <Ionicons name="person" size={19} color="#79a194" />
                    )}
                  </View>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ color: '#202020', fontSize: 14, fontWeight: '800' }}>
                      {nombreCompleto || profile.usuario || 'Usuario de Pawsy'}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{
                      borderRadius: 12,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      marginRight: 2,
                      backgroundColor: statusColor,
                    }}>
                      <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{publicacion.estado}</Text>
                    </View>
                    <TouchableOpacity
                      accessibilityLabel="Opciones de publicación"
                      onPress={() => setOpenPostMenu(openPostMenu === publicacion.id ? null : publicacion.id)}
                      hitSlop={8}
                      style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Ionicons name="ellipsis-horizontal" size={21} color="#666" />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 12, marginBottom: 8 }}>
                  <Ionicons name="location-outline" size={14} color="#777" style={{ marginTop: 2 }} />
                  <Text style={{ flex: 1, color: '#777', fontSize: 12, lineHeight: 18, marginLeft: 4 }}>
                    {location}
                  </Text>
                </View>

                {openPostMenu === publicacion.id && (
                  <View style={{
                    position: 'absolute',
                    top: 42,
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
                      onPress={() => compartirPublicacion(publicacion)}
                    >
                      <Ionicons name="share-social-outline" size={16} color="#555" />
                      <Text style={{ color: '#555', fontSize: 11, marginLeft: 8 }}>Compartir</Text>
                    </TouchableOpacity>
                    {isOwnProfile ? (
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 9 }}
                        onPress={() => eliminarPublicacion(publicacion.id)}
                      >
                        <Ionicons name="trash-outline" size={16} color="#c94d4d" />
                        <Text style={{ color: '#c94d4d', fontSize: 11, marginLeft: 8 }}>Eliminar</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                )}

                <Text style={{ paddingHorizontal: 12, color: '#2d3e36', fontSize: 15, fontWeight: '700', marginBottom: 4 }}>
                  {publicacion.titulo}
                </Text>
                {publicacion.descripcion ? (
                  <Text style={{ paddingHorizontal: 12, color: '#444', fontSize: 11, lineHeight: 15, marginBottom: 9 }}>
                    {publicacion.descripcion}
                  </Text>
                ) : null}
                <PublicationImageGallery
                  images={imageUris.map((imageUri) =>
                    imageUri.startsWith('http') ? imageUri : `${API_BASE_URL}${imageUri}`,
                  )}
                  accessibilityLabel={`Fotos de ${publicacion.titulo}`}
                />

                <View style={{ paddingHorizontal: 12, paddingVertical: 9 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <TouchableOpacity onPress={() => toggleLike(publicacion.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Ionicons name={liked ? 'heart' : 'heart-outline'} size={18} color={liked ? '#e84e66' : '#d9507d'} />
                      <Text style={{ color: '#777', fontSize: 10 }}>{totalLikes}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => toggleComments(publicacion.id)}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    >
                      <Ionicons name="chatbubble-outline" size={15} color="#777" />
                      <Text style={{ color: '#777', fontSize: 10 }}>
                        {commentCount} {commentCount === 1 ? 'comentario' : 'comentarios'}
                      </Text>
                      <Ionicons name={openComments[publicacion.id] ? 'chevron-up' : 'chevron-down'} size={12} color="#777" />
                    </TouchableOpacity>
                  </View>

                  {openComments[publicacion.id] && (
                    <View style={{ borderTopWidth: 1, borderTopColor: '#ececec', marginTop: 8, paddingTop: 8 }}>
                      {postComments.length ? postComments.map(renderComment) : (
                        <Text style={{ color: '#888', fontSize: 10, marginBottom: 7 }}>Sé el primero en comentar.</Text>
                      )}
                      {replyTargets[publicacion.id] ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                          <Text style={{ flex: 1, color: '#71827a', fontSize: 11 }}>
                            Respondiendo a @{replyTargets[publicacion.id]?.nombre_usuario || 'Usuario'}
                          </Text>
                          <TouchableOpacity
                            onPress={() => {
                              setReplyTargets((previous) => ({ ...previous, [publicacion.id]: null }));
                              setCommentDrafts((previous) => ({
                                ...previous,
                                [publicacion.id]: (previous[publicacion.id] || '').replace(/^@\S+\s*/, ''),
                              }));
                            }}
                          >
                            <Text style={{ color: '#4b9d88', fontSize: 11, fontWeight: '700' }}>Cancelar</Text>
                          </TouchableOpacity>
                        </View>
                      ) : null}
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                        <TextInput
                          value={commentDrafts[publicacion.id] || ''}
                          onChangeText={(text) => setCommentDrafts((previous) => ({ ...previous, [publicacion.id]: text }))}
                          placeholder={replyTargets[publicacion.id] ? 'Escribe tu respuesta...' : 'Escribe un comentario...'}
                          placeholderTextColor="#999"
                          style={{ flex: 1, height: 34, borderRadius: 17, backgroundColor: '#f2f4f3', paddingHorizontal: 12, fontSize: 11, color: '#333' }}
                        />
                        <TouchableOpacity
                          onPress={() => enviarComentario(publicacion.id)}
                          accessibilityLabel="Enviar comentario"
                          style={{ marginLeft: 8, padding: 6 }}
                        >
                          <Ionicons name="send" size={17} color="#4b9d88" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                  <Text style={{ color: '#9aa59f', fontSize: 9, marginTop: 7 }}>
                    {formatDate(publicacion.fecha_creacion)}
                  </Text>
                </View>
              </View>
            );
          })
        )}

        {profileError ? (
          <Text style={{ color: '#b04a4a', fontSize: 12, textAlign: 'center', marginTop: 12 }}>
            No se pudo cargar la información del perfil.
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}
