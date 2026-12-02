import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ImagePickerAsset } from 'expo-image-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { useAuth } from './auth-context';
import { API_BASE_URL as API_URL } from '../config/api';

export type ProfileData = {
  id?: number;
  nombre: string;
  apellidos?: string;
  usuario: string;
  ubicacion: string;
  email?: string;
  foto_perfil?: string | null;
  ciudad?: string | null;
};

type ProfileContextType = {
  userId: number | null;
  profile: ProfileData;
  loading: boolean;
  error: string | null;
  refreshProfile: () => Promise<void>;
  updateProfile: (
    data: Partial<ProfileData>,
    profileImage?: ImagePickerAsset,
  ) => Promise<{ ok: boolean; error?: string }>;
};

const EMPTY_PROFILE: ProfileData = {
  nombre: '',
  usuario: '',
  ubicacion: '',
};

const MAX_PROFILE_IMAGE_SIZE = 5 * 1024 * 1024;
type NativeProfileImagePart = { uri: string; name: string; type: string };
type ProfileUploadFormData = FormData & {
  append(name: string, value: NativeProfileImagePart): void;
};

function enviarFotoNativa(
  url: string,
  accessToken: string,
  formData: FormData,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    request.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    request.onload = () => {
      if (request.status === 0) {
        reject(new Error('No se recibió una respuesta del servidor al subir la foto.'));
        return;
      }
      resolve(new Response(request.responseText, { status: request.status }));
    };
    request.onerror = () => {
      reject(new Error('No se pudo conectar con el servidor para subir la foto.'));
    };
    request.send(formData);
  });
}

const ProfileContext = createContext<ProfileContextType | undefined>(undefined);

function formatearUbicacion(row: any): string {
  return typeof row?.ciudad === 'string' && row.ciudad.trim()
    ? row.ciudad.trim()
    : 'Sin ubicación';
}

function mapearUsuario(row: any): ProfileData {
  return {
    id: row.id,
    nombre: row.nombre ?? '',
    apellidos: row.apellidos ?? '',
    usuario: row.nombre_usuario ?? '',
    ubicacion: formatearUbicacion(row),
    email: row.email ?? '',
    foto_perfil: row.foto_perfil ?? null,
    ciudad: row.ciudad ?? null,
  };
}

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const { user, accessToken } = useAuth();
  const userId = user?.id ? Number(user.id) : null;

  const [profile, setProfile] = useState<ProfileData>(EMPTY_PROFILE);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const refreshProfile = useCallback(async () => {
    if (!userId || !accessToken) {
      setProfile(EMPTY_PROFILE);
      if (userId) setError('No hay una sesión válida para consultar el perfil.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/usuarios/${userId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) {
        throw new Error(`Error ${res.status} al cargar el perfil`);
      }
      const data = await res.json();
      const userObj = Array.isArray(data) ? data[0] : data;
      if (userObj) {
        setProfile(mapearUsuario(userObj));
      }
    } catch (err: any) {
      setError(err?.message || 'No se pudo cargar el perfil');
    } finally {
      setLoading(false);
    }
  }, [accessToken, userId]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const updateProfile = async (
    data: Partial<ProfileData>,
    profileImage?: ImagePickerAsset,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!userId || !accessToken) {
      const message = 'No hay una sesión activa.';
      setError(message);
      return { ok: false, error: message };
    }

    setError(null);
    try {
      const payload = {
        nombre: data.nombre,
        apellidos: data.apellidos,
        nombre_usuario: data.usuario,
        email: data.email,
        ciudad: data.ciudad,
      };

      const headers = { Authorization: `Bearer ${accessToken}` };
      let res: Response;

      if (profileImage) {
        const formData = new FormData() as ProfileUploadFormData;
        Object.entries(payload).forEach(([field, value]) => {
          if (typeof value === 'string') formData.append(field, value);
          else if (value === null) formData.append(field, '');
        });

        const selectedMimeType = profileImage.mimeType || profileImage.file?.type || 'image/jpeg';
        const mimeType = selectedMimeType === 'image/jpg' ? 'image/jpeg' : selectedMimeType;
        const extensions: Record<string, string> = {
          'image/jpeg': 'jpg',
          'image/png': 'png',
          'image/webp': 'webp',
        };
        const extension = extensions[mimeType];
        if (!extension) {
          throw new Error('Elige una imagen JPEG, PNG o WebP.');
        }
        const fileName = `foto-perfil.${extension}`;

        if (Platform.OS === 'web') {
          let imageBlob: Blob | null = profileImage.file || null;
          if (!imageBlob || imageBlob.size === 0) {
            const imageResponse = await fetch(profileImage.uri);
            if (!imageResponse.ok) throw new Error('No se pudo leer la imagen seleccionada.');
            imageBlob = await imageResponse.blob();
          }
          if (imageBlob.size === 0) throw new Error('La imagen seleccionada está vacía.');
          if (imageBlob.size > MAX_PROFILE_IMAGE_SIZE) {
            throw new Error('La foto de perfil debe pesar 5 MB o menos.');
          }
          if (imageBlob.type !== mimeType) {
            imageBlob = new Blob([imageBlob], { type: mimeType });
          }
          formData.append('foto_perfil', imageBlob, fileName);
        } else {
          const imageFile = new File(profileImage.uri);
          if (imageFile.size === 0) throw new Error('La imagen seleccionada está vacía.');
          if (imageFile.size > MAX_PROFILE_IMAGE_SIZE) {
            throw new Error('La foto de perfil debe pesar 5 MB o menos.');
          }
          formData.append('foto_perfil', {
            uri: profileImage.uri,
            name: fileName,
            type: mimeType,
          });
        }

        const url = `${API_URL}/api/usuarios/${userId}`;
        res = Platform.OS === 'web'
          ? await fetch(url, { method: 'PUT', headers, body: formData })
          : await enviarFotoNativa(url, accessToken, formData);
      } else {
        res = await fetch(`${API_URL}/api/usuarios/${userId}`, {
          method: 'PUT',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) {
        const responseText = await res.text();
        let response: { error?: string } | null = null;
        try {
          response = JSON.parse(responseText);
        } catch {
          throw new Error(`El servidor rechazó la actualización (error ${res.status}).`);
        }
        throw new Error(response?.error || `Error ${res.status} al actualizar el perfil`);
      }

      const response = await res.json();
      const updatedUser = response.usuario;
      if (!updatedUser || (profileImage && (
        typeof updatedUser.foto_perfil !== 'string'
        || updatedUser.foto_perfil === profile.foto_perfil
      ))) {
        throw new Error('El servidor no confirmó que se haya aplicado la nueva foto de perfil.');
      }

      setProfile(mapearUsuario(updatedUser));
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudieron guardar los cambios';
      setError(message);
      return { ok: false, error: message };
    }
  };

  return (
    <ProfileContext.Provider
      value={{ userId, profile, loading, error, refreshProfile, updateProfile }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error('useProfile debe utilizarse dentro de ProfileProvider');
  }
  return context;
}