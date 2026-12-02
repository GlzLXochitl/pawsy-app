import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { API_BASE_URL } from '../../../config/api';
import { useProfile } from '../../../context/ProfileContext';

function getProfileImageUrl(photo?: string | null): string {
  if (!photo) return `${API_BASE_URL}/profile-images/default_avatar.png`;
  if (photo.startsWith('http')) return photo;
  if (photo.startsWith('/profile-images/')) return `${API_BASE_URL}${photo}`;
  return `${API_BASE_URL}/profile-images/${encodeURIComponent(photo)}`;
}

const MAX_PROFILE_IMAGE_SIZE = 5 * 1024 * 1024;

export default function EditProfile() {
  const { profile, error, updateProfile } = useProfile();
  const [nombre, setNombre] = useState(profile.nombre);
  const [apellidos, setApellidos] = useState(profile.apellidos || '');
  const [usuario, setUsuario] = useState(profile.usuario);
  const [email, setEmail] = useState(profile.email || '');
  const [ciudad, setCiudad] = useState(profile.ciudad || '');
  const [profileImage, setProfileImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [avatarError, setAvatarError] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const avatarUri = profileImage?.uri || getProfileImageUrl(profile.foto_perfil);

  useEffect(() => {
    setNombre(profile.nombre);
    setApellidos(profile.apellidos || '');
    setUsuario(profile.usuario);
    setEmail(profile.email || '');
    setCiudad(profile.ciudad || '');
  }, [profile]);

  useEffect(() => {
    setAvatarError(false);
  }, [avatarUri]);

  const seleccionarImagen = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]) {
        const selectedImage = result.assets[0];
        const selectedMimeType = selectedImage.mimeType || selectedImage.file?.type;
        const mimeType = selectedMimeType === 'image/jpg' ? 'image/jpeg' : selectedMimeType;
        if (mimeType && !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
          Alert.alert('Formato no compatible', 'Elige una imagen JPEG, PNG o WebP.');
          return;
        }
        if (selectedImage.fileSize && selectedImage.fileSize > MAX_PROFILE_IMAGE_SIZE) {
          Alert.alert('Imagen demasiado grande', 'La foto de perfil debe pesar 5 MB o menos.');
          return;
        }
        setProfileImage(selectedImage);
      }
    } catch (imageError) {
      Alert.alert(
        'No se pudo seleccionar la imagen',
        imageError instanceof Error ? imageError.message : 'Intenta elegir otra imagen.',
      );
    }
  };

  const guardarCambios = async () => {
    if (!nombre.trim() || !apellidos.trim() || !usuario.trim() || !email.trim()) {
      Alert.alert('Faltan datos', 'Completa nombre, apellidos, usuario y correo.');
      return;
    }

    setGuardando(true);
    const result = await updateProfile({
      nombre: nombre.trim(),
      apellidos: apellidos.trim(),
      usuario: usuario.trim(),
      email: email.trim(),
      ciudad: ciudad.trim() || null,
    }, profileImage || undefined);
    setGuardando(false);

    if (result.ok) {
      router.back();
    } else {
      Alert.alert(
        profileImage ? 'No se pudo guardar la foto de perfil' : 'No se guardaron los cambios',
        result.error || error || 'Revisa tu conexión e inténtalo de nuevo.',
      );
    }
  };

  const field = (
    label: string,
    value: string,
    onChangeText: (value: string) => void,
    placeholder: string,
    options: { keyboardType?: 'default' | 'email-address'; autoCapitalize?: 'none' | 'words' } = {}
  ) => (
    <View style={{ marginBottom: 14 }}>
      <Text style={{ color: '#36514a', fontSize: 13, fontWeight: '700', marginBottom: 6 }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#97a49f"
        keyboardType={options.keyboardType || 'default'}
        autoCapitalize={options.autoCapitalize || 'words'}
        style={{
          backgroundColor: '#fff',
          borderWidth: 1,
          borderColor: '#dce7e1',
          borderRadius: 12,
          paddingHorizontal: 13,
          height: 48,
          color: '#28332f',
          fontSize: 15,
        }}
      />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#f1f8f4' }}>
      <View style={{
        paddingTop: 14,
        paddingHorizontal: 18,
        paddingBottom: 4,
        backgroundColor: '#f1f8f4',
        flexDirection: 'row',
        alignItems: 'center',
      }}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Volver al perfil">
          <Ionicons name="arrow-back" size={23} color="#4d9f8b" />
        </TouchableOpacity>
        <Text style={{ color: '#344a40', fontSize: 20, fontWeight: '800', marginLeft: 14 }}>
          Editar perfil
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={{ color: '#72827b', fontSize: 13, marginBottom: 14 }}>
          La ubicación actual de tu dispositivo se usa al crear cada aviso. La ciudad es opcional.
        </Text>

        <View style={{
          backgroundColor: '#fff',
          borderRadius: 14,
          borderWidth: 1,
          borderColor: '#e3ede7',
          padding: 14,
          marginBottom: 12,
        }}>
          <Text style={{ color: '#36514a', fontSize: 13, fontWeight: '700', marginBottom: 10 }}>
            Foto de perfil
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{
              width: 76,
              height: 76,
              borderRadius: 38,
              backgroundColor: '#e6f1ec',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              marginRight: 13,
            }}>
              {!avatarError ? (
                <Image
                  source={{ uri: avatarUri }}
                  onError={() => setAvatarError(true)}
                  style={{ width: 76, height: 76 }}
                />
              ) : (
                <Ionicons name="person" size={34} color="#79a194" />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <TouchableOpacity
                onPress={seleccionarImagen}
                disabled={guardando}
                accessibilityRole="button"
                accessibilityLabel="Elegir foto de perfil"
                style={{
                  alignSelf: 'flex-start',
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: '#edf7f4',
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                }}
              >
                <Ionicons name="image-outline" size={16} color="#319d88" />
                <Text style={{ color: '#319d88', fontSize: 12, fontWeight: '800', marginLeft: 6 }}>
                  {profileImage ? 'Cambiar imagen' : 'Elegir imagen'}
                </Text>
              </TouchableOpacity>
              <Text style={{ color: '#87958e', fontSize: 10, marginTop: 7 }}>
                JPEG, PNG o WebP · Máximo 5 MB
              </Text>
            </View>
          </View>
        </View>

        <View style={{
          backgroundColor: '#fff',
          borderRadius: 14,
          borderWidth: 1,
          borderColor: '#e3ede7',
          padding: 14,
        }}>
          {field('Nombre', nombre, setNombre, 'Tu nombre')}
          {field('Apellidos', apellidos, setApellidos, 'Tus apellidos')}
          {field('Nombre de usuario', usuario, setUsuario, 'usuario', { autoCapitalize: 'none' })}
          {field('Correo electrónico', email, setEmail, 'correo@ejemplo.com', { keyboardType: 'email-address', autoCapitalize: 'none' })}
          {field('Ciudad (opcional)', ciudad, setCiudad, 'Ciudad')}

          <TouchableOpacity
            onPress={guardarCambios}
            disabled={guardando}
            style={{
              height: 50,
              backgroundColor: guardando ? '#9ebbb1' : '#319d88',
              borderRadius: 13,
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              marginTop: 8,
            }}
          >
            {guardando && <ActivityIndicator color="#fff" style={{ marginRight: 8 }} />}
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>
              {guardando ? 'Guardando…' : 'Guardar cambios'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => router.back()} disabled={guardando} style={{ padding: 14, alignItems: 'center' }}>
            <Text style={{ color: '#60736c', fontWeight: '700' }}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}
