import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { API_BASE_URL } from '../../../config/api';
import { parseSharedLocationMessage } from '../../../config/location';
import { useAuth } from '../../../context/auth-context';

type Conversation = {
  id: number;
  nombre_usuario: string;
  nombre: string;
  apellidos?: string | null;
  foto_perfil?: string | null;
  ultimo_mensaje: string;
  remitente_id: number;
  fecha_creacion: string;
  mensajes_no_leidos: number | string;
};

function getAvatarUrl(photo?: string | null) {
  if (!photo) return `${API_BASE_URL}/profile-images/default_avatar.png`;
  if (photo.startsWith('http')) return photo;
  if (photo.startsWith('/profile-images/')) return `${API_BASE_URL}${photo}`;
  return `${API_BASE_URL}/profile-images/${encodeURIComponent(photo)}`;
}

function formatConversationTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });
}

export default function ChatsScreen() {
  const { user, accessToken } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = useCallback(async (showSpinner = false) => {
    if (!accessToken) {
      setError('Inicia sesión nuevamente para consultar tus chats.');
      setLoading(false);
      return;
    }

    if (showSpinner) setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/mensajes`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('El servidor no reconoció la ruta de Chats. Reinicia el backend y vuelve a intentarlo.');
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudieron cargar los chats.');
      if (!Array.isArray(result)) throw new Error('El servidor devolvió una lista de chats no válida.');
      setConversations(result);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los chats.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useFocusEffect(useCallback(() => {
    void loadConversations(true);
    const interval = setInterval(() => void loadConversations(), 15000);
    return () => clearInterval(interval);
  }, [loadConversations]));

  const renderConversation = ({ item }: { item: Conversation }) => {
    const unreadCount = Number(item.mensajes_no_leidos) || 0;
    const fullName = [item.nombre, item.apellidos].filter(Boolean).join(' ');
    const lastMessage = parseSharedLocationMessage(item.ultimo_mensaje)
      ? '📍 Ubicación compartida'
      : item.ultimo_mensaje;
    const preview = item.remitente_id === user?.id
      ? `Tú: ${lastMessage}`
      : lastMessage;

    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Chat con ${fullName || `@${item.nombre_usuario}`}`}
        onPress={() => router.push(`/(app)/chat/${item.id}` as any)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingVertical: 12,
          backgroundColor: '#fff',
          borderBottomWidth: 1,
          borderBottomColor: '#edf2ef',
        }}
      >
        <Image
          source={{ uri: getAvatarUrl(item.foto_perfil) }}
          style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#e6f1ec' }}
        />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={{ color: '#30463d', fontSize: 15, fontWeight: '800' }} numberOfLines={1}>
            {fullName || `@${item.nombre_usuario}`}
          </Text>
          <Text style={{ color: '#71827a', fontSize: 12, marginTop: 2 }} numberOfLines={1}>
            @{item.nombre_usuario}
          </Text>
          <Text style={{ color: unreadCount ? '#40574d' : '#829088', fontSize: 13, marginTop: 4 }} numberOfLines={1}>
            {preview}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
          <Text style={{ color: '#829088', fontSize: 10 }}>
            {formatConversationTime(item.fecha_creacion)}
          </Text>
          {unreadCount > 0 ? (
            <View style={{
              minWidth: 20,
              height: 20,
              borderRadius: 10,
              paddingHorizontal: 5,
              backgroundColor: '#319d88',
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: 7,
            }}>
              <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </Text>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#f1f8f4' }}>
      <View style={{ paddingHorizontal: 18, paddingTop: 20, paddingBottom: 14 }}>
        <Text style={{ color: '#30463d', fontSize: 23, fontWeight: '800' }}>Chats</Text>
      </View>

      {error ? (
        <View style={{ marginHorizontal: 16, marginTop: 8, padding: 14, backgroundColor: '#fff2f0', borderRadius: 12 }}>
          <Text style={{ color: '#a94442', fontSize: 13 }}>{error}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => void loadConversations(true)}
            style={{ alignSelf: 'flex-start', marginTop: 8 }}
          >
            <Text style={{ color: '#a94442', fontSize: 13, fontWeight: '800' }}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {loading && conversations.length === 0 ? (
        <ActivityIndicator color="#319d88" style={{ marginTop: 28 }} />
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderConversation}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={() => void loadConversations(true)}
              tintColor="#319d88"
            />
          }
          ListEmptyComponent={error ? undefined : (
            <View style={{ alignItems: 'center', paddingHorizontal: 30, paddingTop: 42 }}>
              <Ionicons name="chatbubbles-outline" size={42} color="#8fb5a7" />
              <Text style={{ color: '#40574d', fontSize: 15, fontWeight: '700', marginTop: 12 }}>
                Aún no tienes chats
              </Text>
              <Text style={{ color: '#71827a', fontSize: 13, textAlign: 'center', lineHeight: 19, marginTop: 5 }}>
                Entra al perfil de alguien y toca “Enviar mensaje privado” para iniciar una conversación.
              </Text>
            </View>
          )}
        />
      )}
    </View>
  );
}
