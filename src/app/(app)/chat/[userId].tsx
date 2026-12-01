import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { API_BASE_URL } from '../../../config/api';
import {
  createSharedLocationMessage,
  getCurrentDeviceLocation,
  getSharedLocationMapUrl,
  parseSharedLocationMessage,
} from '../../../config/location';
import { useAuth } from '../../../context/auth-context';

type ChatMessage = {
  id: number;
  remitente_id: number;
  destinatario_id: number;
  contenido: string;
  fecha_creacion: string;
  remitente_nombre: string;
  remitente_foto?: string | null;
};

type ChatUser = {
  id: number;
  nombre_usuario: string;
  nombre: string;
  apellidos?: string;
  foto_perfil?: string | null;
};

function getAvatarUrl(photo?: string | null) {
  if (!photo) return `${API_BASE_URL}/profile-images/default_avatar.png`;
  if (photo.startsWith('http')) return photo;
  if (photo.startsWith('/profile-images/')) return `${API_BASE_URL}${photo}`;
  return `${API_BASE_URL}/profile-images/${encodeURIComponent(photo)}`;
}

function formatTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
}

export default function PrivateChatScreen() {
  const params = useLocalSearchParams<{ userId?: string | string[] }>();
  const recipientParam = Array.isArray(params.userId) ? params.userId[0] : params.userId;
  const recipientId = Number(recipientParam);
  const { user, accessToken } = useAuth();
  const [recipient, setRecipient] = useState<ChatUser | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingRecipient, setLoadingRecipient] = useState(true);
  const [sending, setSending] = useState(false);
  const [sharingLocation, setSharingLocation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance | null>(null);

  const loadMessages = useCallback(async (showSpinner = false) => {
    if (!Number.isInteger(recipientId) || recipientId <= 0 || !user?.id || !accessToken) {
      setError('No se pudo validar la sesión o el usuario de la conversación.');
      setLoadingMessages(false);
      return;
    }

    if (showSpinner) setLoadingMessages(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/mensajes/${recipientId}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'No se pudieron cargar los mensajes.');
      }
      if (!Array.isArray(result)) throw new Error('El servidor devolvió una conversación no válida.');
      setMessages(result);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los mensajes.');
    } finally {
      setLoadingMessages(false);
    }
  }, [accessToken, recipientId, user?.id]);

  useEffect(() => {
    let active = true;
    if (!Number.isInteger(recipientId) || recipientId <= 0 || recipientId === user?.id) {
      setError('El usuario de la conversación no es válido.');
      setLoadingRecipient(false);
      return () => {
        active = false;
      };
    }

    setLoadingRecipient(true);
    fetch(`${API_BASE_URL}/api/usuarios/${recipientId}/publico`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'No se pudo cargar el perfil.');
        return result as ChatUser;
      })
      .then((result) => {
        if (active) setRecipient(result);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar el perfil.');
      })
      .finally(() => {
        if (active) setLoadingRecipient(false);
      });

    return () => {
      active = false;
    };
  }, [recipientId, user?.id]);

  useEffect(() => {
    void loadMessages(true);
    const interval = setInterval(() => void loadMessages(), 5000);
    return () => clearInterval(interval);
  }, [loadMessages]);

  useEffect(() => {
    const timeout = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(timeout);
  }, [messages]);

  const refreshChat = async () => {
    setRefreshing(true);
    try {
      await loadMessages();
    } finally {
      setRefreshing(false);
    }
  };

  const sendContent = async (contenido: string): Promise<boolean> => {
    if (!contenido || sending || !accessToken || !recipient) return false;

    setSending(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/mensajes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ destinatario_id: recipientId, contenido }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo enviar el mensaje.');
      setMessages((current) => [...current, result]);
      setError(null);
      return true;
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'No se pudo enviar el mensaje.');
      return false;
    } finally {
      setSending(false);
    }
  };

  const sendMessage = async () => {
    const contenido = draft.trim();
    if (!contenido || sending || sharingLocation || !accessToken) return;
    if (await sendContent(contenido)) setDraft('');
  };

  const shareCurrentLocation = async () => {
    if (sending || sharingLocation || !accessToken || !recipient) return;

    setSharingLocation(true);
    try {
      const location = await getCurrentDeviceLocation();
      await sendContent(createSharedLocationMessage(location));
    } catch (locationError) {
      setError(locationError instanceof Error ? locationError.message : 'No se pudo obtener la ubicación actual.');
    } finally {
      setSharingLocation(false);
    }
  };

  const recipientName = recipient
    ? [recipient.nombre, recipient.apellidos].filter(Boolean).join(' ') || `@${recipient.nombre_usuario}`
    : 'Chat privado';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f1f8f4' }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: '#f1f8f4' }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
      <View style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#e2ece6',
      }}>
        <TouchableOpacity
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Volver al perfil"
          style={{ width: 40, height: 42, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="arrow-back" size={23} color="#4d9f8b" />
        </TouchableOpacity>
        {recipient ? (
          <Image
            source={{ uri: getAvatarUrl(recipient.foto_perfil) }}
            style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#e6f1ec', marginHorizontal: 7 }}
          />
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#30463d', fontSize: 16, fontWeight: '800' }} numberOfLines={1}>
            {loadingRecipient ? 'Cargando perfil...' : recipientName}
          </Text>
          {recipient ? (
            <Text style={{ color: '#71827a', fontSize: 12, marginTop: 1 }} numberOfLines={1}>
              @{recipient.nombre_usuario}
            </Text>
          ) : null}
        </View>
      </View>

      {error ? (
        <View style={{ backgroundColor: '#fff2f0', paddingHorizontal: 14, paddingVertical: 9 }}>
          <Text style={{ color: '#a94442', fontSize: 12, lineHeight: 17 }}>{error}</Text>
          <TouchableOpacity onPress={() => void loadMessages(true)} style={{ alignSelf: 'flex-start', marginTop: 4 }}>
            <Text style={{ color: '#a94442', fontSize: 12, fontWeight: '800' }}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 14, paddingBottom: 20, flexGrow: 1, justifyContent: 'flex-end' }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refreshChat()}
            tintColor="#319d88"
          />
        }
      >
        {loadingMessages ? (
          <ActivityIndicator color="#319d88" style={{ marginVertical: 20 }} />
        ) : messages.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 28 }}>
            <Ionicons name="chatbubbles-outline" size={34} color="#8fb5a7" />
            <Text style={{ color: '#61736b', fontSize: 13, textAlign: 'center', marginTop: 9 }}>
              Aún no hay mensajes. ¡Saluda a @{recipient?.nombre_usuario || 'este usuario'}!
            </Text>
          </View>
        ) : messages.map((message) => {
          const ownMessage = message.remitente_id === user?.id;
          const sharedLocation = parseSharedLocationMessage(message.contenido);
          return (
            <View
              key={message.id}
              style={{
                alignSelf: ownMessage ? 'flex-end' : 'flex-start',
                maxWidth: '84%',
                backgroundColor: ownMessage ? '#4badd1' : '#fff',
                borderRadius: 17,
                borderBottomRightRadius: ownMessage ? 5 : 17,
                borderBottomLeftRadius: ownMessage ? 17 : 5,
                paddingHorizontal: 13,
                paddingTop: 9,
                paddingBottom: 6,
                marginBottom: 9,
              }}
            >
              {sharedLocation ? (
                <View style={{ minWidth: 180 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Ionicons name="location" size={16} color={ownMessage ? '#fff' : '#319d88'} />
                    <Text style={{
                      color: ownMessage ? '#fff' : '#354b42',
                      fontSize: 13,
                      fontWeight: '800',
                      marginLeft: 5,
                    }}>
                      Ubicación actual
                    </Text>
                  </View>
                  <Text style={{
                    color: ownMessage ? '#fff' : '#61736b',
                    fontSize: 12,
                    lineHeight: 17,
                    marginTop: 4,
                  }}>
                    {sharedLocation.label}
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      void Linking.openURL(getSharedLocationMapUrl(sharedLocation)).catch((openError: unknown) => {
                        setError(openError instanceof Error ? openError.message : 'No se pudo abrir el mapa.');
                      });
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Abrir ubicación en el mapa"
                    style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}
                  >
                    <Ionicons name="map-outline" size={14} color={ownMessage ? '#fff' : '#319d88'} />
                    <Text style={{
                      color: ownMessage ? '#fff' : '#319d88',
                      fontSize: 12,
                      fontWeight: '800',
                      marginLeft: 5,
                    }}>
                      Abrir en mapa
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <Text style={{ color: ownMessage ? '#fff' : '#354b42', fontSize: 14, lineHeight: 20 }}>
                  {message.contenido}
                </Text>
              )}
              <Text style={{
                color: ownMessage ? 'rgba(255,255,255,0.78)' : '#8a9991',
                fontSize: 10,
                textAlign: 'right',
                marginTop: 3,
              }}>
                {formatTime(message.fecha_creacion)}
              </Text>
            </View>
          );
        })}
      </ScrollView>

      <View style={{
        backgroundColor: '#fff',
        borderTopWidth: 1,
        borderTopColor: '#e2ece6',
        paddingHorizontal: 12,
        paddingVertical: 9,
      }}>
        <TouchableOpacity
          onPress={() => void shareCurrentLocation()}
          accessibilityRole="button"
          accessibilityLabel="Compartir ubicación actual"
          disabled={sending || sharingLocation || !accessToken || !recipient}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#edf7f4',
            borderRadius: 12,
            paddingVertical: 9,
            marginBottom: 8,
            opacity: sending || sharingLocation || !accessToken || !recipient ? 0.6 : 1,
          }}
        >
          {sharingLocation ? (
            <ActivityIndicator size="small" color="#319d88" />
          ) : (
            <Ionicons name="location-outline" size={17} color="#319d88" />
          )}
          <Text style={{ color: '#319d88', fontSize: 12, fontWeight: '800', marginLeft: 7 }}>
            {sharingLocation ? 'Compartiendo ubicación...' : 'Compartir ubicación actual'}
          </Text>
        </TouchableOpacity>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Escribe un mensaje privado..."
            placeholderTextColor="#8a9991"
            multiline
            maxLength={2000}
            editable={!sending && !sharingLocation && !!accessToken && !!recipient}
            style={{
              flex: 1,
              maxHeight: 110,
              minHeight: 42,
              backgroundColor: '#f1f6f3',
              borderRadius: 21,
              paddingHorizontal: 15,
              paddingTop: 11,
              paddingBottom: 10,
              color: '#354b42',
              fontSize: 14,
            }}
          />
          <TouchableOpacity
            onPress={() => void sendMessage()}
            accessibilityRole="button"
            accessibilityLabel="Enviar mensaje"
            disabled={!draft.trim() || sending || sharingLocation || !accessToken || !recipient}
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: !draft.trim() || sending || sharingLocation ? '#a8c9bd' : '#319d88',
              alignItems: 'center',
              justifyContent: 'center',
              marginLeft: 8,
            }}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="send" size={18} color="#fff" />
            )}
          </TouchableOpacity>
        </View>
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
