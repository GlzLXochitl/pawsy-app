import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router, Stack, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Text,
  TouchableOpacity,
  View,
  type GestureResponderEvent,
  type TouchableOpacityProps,
} from 'react-native';
import { API_BASE_URL } from '../../config/api';
import { useAuth } from '../../context/auth-context';

const AnimatedTouchableOpacity = Animated.createAnimatedComponent(TouchableOpacity);

function AnimatedButton({
  onPressIn,
  onPressOut,
  style,
  ...props
}: TouchableOpacityProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateScale = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 7,
    }).start();
  };

  return (
    <AnimatedTouchableOpacity
      {...props}
      activeOpacity={0.85}
      style={[style, { transform: [{ scale }] }]}
      onPressIn={(event: GestureResponderEvent) => {
        onPressIn?.(event);
        animateScale(0.92);
      }}
      onPressOut={(event: GestureResponderEvent) => {
        onPressOut?.(event);
        animateScale(1);
      }}
    />
  );
}

export default function AppLayout() {
  const { isLoggedIn, signOut, user } = useAuth();
  const pathname = usePathname();
  const isPrivateChat = pathname.includes('/chat/');
  const [menuOpen, setMenuOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!user?.id) {
      setUnreadNotifications(0);
      return;
    }

    let active = true;
    const loadUnreadNotifications = async () => {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/notificaciones/resumen?usuario_id=${user.id}`,
        );
        if (!response.ok) return;
        const result = await response.json();
        if (active) setUnreadNotifications(Number(result.noLeidas) || 0);
      } catch {
        // La bandeja muestra el error si no se pueden cargar las notificaciones.
      }
    };

    void loadUnreadNotifications();
    const interval = setInterval(() => void loadUnreadNotifications(), 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [user?.id]);

  if (!isLoggedIn) {
    return <Redirect href={'/sign-in' as any} />;
  }

  const openCreatePost = () => {
    const createPost = Date.now().toString();
    if (pathname.endsWith('/dashboard')) {
      router.setParams({ createPost });
      return;
    }
    router.push({ pathname: '/(app)/dashboard', params: { createPost } } as any);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#eef9f3' }}>
      <LinearGradient
        colors={['#c9df58', '#59cfc1', '#4cb3d3']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          display: isPrivateChat ? 'none' : 'flex',
          height: 94,
          paddingTop: 38,
          paddingHorizontal: 18,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <View style={{
            width: 38,
            height: 38,
            borderRadius: 10,
            backgroundColor: '#fff',
            justifyContent: 'center',
            alignItems: 'center',
          }}>
            <Image
              source={require('../../img/pawsy-logo.png')}
              style={{ width: 34, height: 34 }}
              contentFit="contain"
              accessibilityLabel="Pawsy"
            />
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <AnimatedButton
            accessibilityRole="button"
            accessibilityLabel={unreadNotifications ? `Notificaciones, ${unreadNotifications} sin leer` : 'Notificaciones'}
            onPress={() => router.push('/(app)/notifications' as any)}
            style={{ position: 'relative' }}
          >
            <Ionicons
              name={pathname.includes('/notifications') ? 'notifications' : 'notifications-outline'}
              size={23}
              color="#fff"
            />
            {unreadNotifications > 0 ? (
              <View style={{
                position: 'absolute',
                top: -7,
                right: -9,
                minWidth: 17,
                height: 17,
                borderRadius: 9,
                backgroundColor: '#dc3545',
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 3,
              }}>
                <Text style={{ color: '#fff', fontSize: 9, fontWeight: '800' }}>
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </Text>
              </View>
            ) : null}
          </AnimatedButton>
          <AnimatedButton
            accessibilityRole="button"
            accessibilityLabel="Chats"
            onPress={() => router.push('/(app)/chat' as any)}
            hitSlop={8}
          >
            <Ionicons
              name={pathname.includes('/chat') ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline'}
              size={23}
              color="#fff"
            />
          </AnimatedButton>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            onPress={() => setMenuOpen((open) => !open)}
            hitSlop={8}
          >
            <Ionicons name={menuOpen ? 'close' : 'menu'} size={27} color="#fff" />
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <Stack screenOptions={{ headerShown: false }} />

      <View style={{
        display: isPrivateChat ? 'none' : 'flex',
        height: 78,
        backgroundColor: '#fff',
        borderTopWidth: 1,
        borderTopColor: '#dceae4',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 8,
        paddingBottom: 6,
        shadowColor: '#2d5b4b',
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 12,
      }}>
        <AnimatedButton
          accessibilityRole="button"
          accessibilityLabel="Inicio"
          style={{ width: '22%', height: 64, alignItems: 'center', justifyContent: 'center' }}
          onPress={() => router.replace('/(app)/dashboard' as any)}
        >
          <View style={{
            width: 42,
            height: 42,
            borderRadius: 14,
            backgroundColor: pathname.endsWith('/dashboard') ? '#edf8f8' : 'transparent',
            borderWidth: 1,
            borderColor: pathname.endsWith('/dashboard') ? '#edf8f8' : 'transparent',
            overflow: 'hidden',
            justifyContent: 'center',
            alignItems: 'center',
          }}>
            <Ionicons
              name={pathname.endsWith('/dashboard') ? 'home' : 'home-outline'}
              size={23}
              color={pathname.endsWith('/dashboard') ? '#359bc1' : '#64766f'}
            />
          </View>
          <Text style={{
            fontSize: 10,
            fontWeight: pathname.endsWith('/dashboard') ? '800' : '600',
            color: pathname.endsWith('/dashboard') ? '#359bc1' : '#64766f',
            marginTop: -1,
          }}>Inicio</Text>
        </AnimatedButton>
        <AnimatedButton
          accessibilityRole="button"
          accessibilityLabel="Buscar avisos cercanos"
          style={{ width: '22%', height: 64, alignItems: 'center', justifyContent: 'center' }}
          onPress={() => router.push('/(app)/search' as any)}
        >
          <View style={{
            width: 42,
            height: 42,
            borderRadius: 14,
            backgroundColor: pathname.endsWith('/search') ? '#edf8f8' : 'transparent',
            borderWidth: 1,
            borderColor: pathname.endsWith('/search') ? '#edf8f8' : 'transparent',
            overflow: 'hidden',
            justifyContent: 'center',
            alignItems: 'center',
          }}>
            <Ionicons
              name={pathname.endsWith('/search') ? 'search' : 'search-outline'}
              size={23}
              color={pathname.endsWith('/search') ? '#359bc1' : '#64766f'}
            />
          </View>
          <Text style={{
            fontSize: 10,
            fontWeight: pathname.endsWith('/search') ? '800' : '600',
            color: pathname.endsWith('/search') ? '#359bc1' : '#64766f',
            marginTop: -1,
          }}>Buscar</Text>
        </AnimatedButton>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Crear publicación"
          style={{ width: '28%', height: 72, alignItems: 'center', justifyContent: 'center' }}
          onPress={openCreatePost}
        >
          <LinearGradient
            colors={['#69d1c1', '#47a9d1']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: 58,
              height: 58,
              borderRadius: 29,
              justifyContent: 'center',
              alignItems: 'center',
              marginTop: -15,
              borderWidth: 4,
              borderColor: '#fff',
              shadowColor: '#328ea7',
              shadowOffset: { width: 0, height: 5 },
              shadowOpacity: 0.28,
              shadowRadius: 7,
              elevation: 8,
            }}
          >
            <Ionicons name="add" size={29} color="#fff" />
          </LinearGradient>
          <Text style={{ fontSize: 10, color: '#3e7f8e', fontWeight: '800', marginTop: 1 }}>Publicar</Text>
        </TouchableOpacity>
        <AnimatedButton
          accessibilityRole="button"
          accessibilityLabel="Perfil"
          style={{ width: '22%', height: 64, alignItems: 'center', justifyContent: 'center' }}
          onPress={() => router.replace('/(app)/profile' as any)}
        >
          <View style={{
            width: 42,
            height: 42,
            borderRadius: 14,
            backgroundColor: pathname.includes('/profile') ? '#edf8f8' : 'transparent',
            borderWidth: 1,
            borderColor: pathname.includes('/profile') ? '#edf8f8' : 'transparent',
            overflow: 'hidden',
            justifyContent: 'center',
            alignItems: 'center',
          }}>
            <Ionicons
              name={pathname.includes('/profile') ? 'person' : 'person-outline'}
              size={23}
              color={pathname.includes('/profile') ? '#359bc1' : '#64766f'}
            />
          </View>
          <Text style={{
            fontSize: 10,
            fontWeight: pathname.includes('/profile') ? '800' : '600',
            color: pathname.includes('/profile') ? '#359bc1' : '#64766f',
            marginTop: -1,
          }}>Perfil</Text>
        </AnimatedButton>
      </View>

      {menuOpen && (
        <View style={{
          position: 'absolute',
          zIndex: 20,
          top: 82,
          right: 12,
          width: 205,
          backgroundColor: '#fff',
          borderRadius: 12,
          padding: 8,
          elevation: 8,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.18,
          shadowRadius: 8,
        }}>
          <TouchableOpacity
            style={{ flexDirection: 'row', alignItems: 'center', padding: 11 }}
            onPress={() => router.push('/(app)/privacy' as any)}
          >
            <Ionicons name="shield-checkmark-outline" size={17} color="#555" />
            <Text style={{ color: '#444', fontWeight: '600', marginLeft: 9 }}>Aviso de privacidad</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={{ flexDirection: 'row', alignItems: 'center', padding: 11 }}
            onPress={() => router.push('/(app)/change-password' as any)}
          >
            <Ionicons name="key-outline" size={17} color="#555" />
            <Text style={{ color: '#444', fontWeight: '600', marginLeft: 9 }}>Cambiar contraseña</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={{ flexDirection: 'row', alignItems: 'center', padding: 11 }}
            onPress={() => {
              setMenuOpen(false);
              signOut();
              router.replace('/(auth)/sign-in' as any);
            }}
          >
            <Ionicons name="log-out-outline" size={17} color="#c0392b" />
            <Text style={{ color: '#c0392b', fontWeight: '600', marginLeft: 9 }}>Cerrar sesión</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}