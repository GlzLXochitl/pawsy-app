import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { API_BASE_URL } from '../../config/api';
import { useAuth } from '../../context/auth-context';
import { getPasswordGuidelines } from '../../utils/password-guidelines';

export default function ChangePassword() {
  const { user, accessToken } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const passwordGuidelines = getPasswordGuidelines(newPassword);
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;

  const changePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      Alert.alert('Faltan datos', 'Completa los tres campos para continuar.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('No coinciden', 'Confirma la nueva contraseña correctamente.');
      return;
    }
    if (!user?.id || !accessToken) {
      Alert.alert('Sesión no disponible', 'Cierra sesión e inicia nuevamente.');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/usuarios/${user.id}/contrasena`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          contrasena_actual: currentPassword,
          contrasena_nueva: newPassword,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        Alert.alert('No se pudo cambiar', result.error || 'Verifica tus datos e inténtalo nuevamente.');
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('Contraseña actualizada', 'Tu contraseña se cambió correctamente.', [
        { text: 'Listo', onPress: () => router.back() },
      ]);
    } catch {
      Alert.alert('Error de conexión', 'No se pudo contactar al servidor. Inténtalo nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const renderPasswordField = (
    label: string,
    value: string,
    onChangeText: (text: string) => void,
    placeholder: string,
    visible: boolean,
    setVisible: (visible: boolean) => void,
  ) => (
    <View style={{ marginBottom: 15 }}>
      <Text style={{ color: '#36514a', fontSize: 13, fontWeight: '700', marginBottom: 6 }}>{label}</Text>
      <View style={{
        height: 48,
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#dce7e1',
        borderRadius: 12,
        paddingHorizontal: 13,
        flexDirection: 'row',
        alignItems: 'center',
      }}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#97a49f"
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={25}
          style={{ flex: 1, color: '#28332f', fontSize: 15 }}
        />
        <TouchableOpacity
          onPress={() => setVisible(!visible)}
          accessibilityRole="button"
          accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          hitSlop={8}
        >
          <Ionicons
            name={visible ? 'eye-off-outline' : 'eye-outline'}
            size={22}
            color="#64746f"
          />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#f1f8f4' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 16, paddingBottom: 8 }}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Volver">
          <Ionicons name="arrow-back" size={23} color="#4d9f8b" />
        </TouchableOpacity>
        <Text style={{ color: '#344a40', fontSize: 20, fontWeight: '800', marginLeft: 14 }}>
          Cambiar contraseña
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 16 }}>
          <Text style={{ color: '#71827a', fontSize: 13, lineHeight: 19, marginBottom: 17 }}>
            Confirma tu contraseña actual y elige una nueva de hasta 25 caracteres. Las recomendaciones de seguridad son opcionales.
          </Text>
          {renderPasswordField(
            'Contraseña actual',
            currentPassword,
            setCurrentPassword,
            'Escribe tu contraseña actual',
            showCurrentPassword,
            setShowCurrentPassword,
          )}
          {renderPasswordField(
            'Nueva contraseña',
            newPassword,
            setNewPassword,
            'Escribe una nueva contraseña',
            showNewPassword,
            setShowNewPassword,
          )}
          <View style={{ gap: 8, marginTop: -4, marginBottom: 14 }}>
            {passwordGuidelines.map(({ label, met }) => (
              <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons
                  name={met ? 'checkmark-circle' : 'ellipse-outline'}
                  size={18}
                  color={met ? '#287a54' : '#71827d'}
                />
                <Text style={{ color: met ? '#1f6845' : '#42534e', fontSize: 13 }}>
                  {label}
                </Text>
              </View>
            ))}
          </View>
          {renderPasswordField(
            'Confirmar nueva contraseña',
            confirmPassword,
            setConfirmPassword,
            'Repite la nueva contraseña',
            showConfirmPassword,
            setShowConfirmPassword,
          )}
          {confirmPassword.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -8, marginBottom: 12 }}>
              <Ionicons
                name={passwordsMatch ? 'checkmark-circle' : 'close-circle'}
                size={18}
                color={passwordsMatch ? '#287a54' : '#b33b3b'}
              />
              <Text style={{ color: passwordsMatch ? '#1f6845' : '#9b2f2f', fontSize: 13 }}>
                {passwordsMatch ? 'Las contraseñas coinciden' : 'Las contraseñas no coinciden'}
              </Text>
            </View>
          )}
          <TouchableOpacity
            onPress={changePassword}
            disabled={saving}
            style={{
              height: 46,
              borderRadius: 12,
              backgroundColor: saving ? '#8bbcaf' : '#319d88',
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: 2,
            }}
          >
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>Actualizar contraseña</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}
