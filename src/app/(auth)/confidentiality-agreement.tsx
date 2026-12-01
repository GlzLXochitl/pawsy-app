import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const sections = [
  {
    title: 'Datos que proporcionas',
    body: 'Al registrarte, proporcionas un nombre de usuario, nombre, apellidos, correo electrónico y contraseña. Puedes agregar una ciudad de manera opcional. Al publicar un aviso, Pawsy usa la ubicación actual de tu dispositivo y, cuando el dispositivo no puede obtener la dirección, procesa las coordenadas en la instancia autoalojada de geocodificación configurada por Pawsy para obtener la calle, colonia y ciudad. Las coordenadas también se guardan para calcular avisos cercanos. Las direcciones basadas en OpenStreetMap se atribuyen a © OpenStreetMap contributors.',
  },
  {
    title: 'Uso de la información',
    body: 'La información se utilizará para mantener tu cuenta, identificar tus publicaciones, permitir comentarios y reacciones, coordinar ayuda para mascotas perdidas, encontradas o en adopción y calcular avisos cercanos cuando lo autorices.',
  },
  {
    title: 'Información visible',
    body: 'Tu nombre o nombre de usuario y la información que decidas incluir en publicaciones, comentarios o perfil pueden ser visibles para otros usuarios de Pawsy. Las coordenadas exactas deben compartirse únicamente cuando sean necesarias para la publicación que realices.',
  },
  {
    title: 'Uso responsable',
    body: 'Te comprometes a proporcionar información verdadera, mantener segura tu contraseña, respetar a otras personas y no publicar datos personales ajenos, contenido ofensivo, engañoso o que implique acoso. La información compartida solo debe utilizarse para fines relacionados con la comunidad y el cuidado de las mascotas.',
  },
  {
    title: 'Contenido y publicaciones',
    body: 'Eres responsable del contenido que publiques y de contar con autorización para compartir las fotografías o datos que incluyas. Debes compartir únicamente información necesaria y no utilizar Pawsy para fines comerciales, fraudulentos o distintos a su propósito.',
  },
  {
    title: 'Control de tus datos',
    body: 'Puedes revisar o actualizar tus datos desde tu perfil. La información puede conservarse mientras exista tu cuenta y durante el tiempo necesario para administrar la aplicación, conservar la seguridad y atender solicitudes relacionadas con tus datos.',
  },
  {
    title: 'Derechos y consentimiento',
    body: 'Al marcar la casilla y crear tu cuenta, aceptas este acuerdo y reconoces que has leído el aviso de privacidad aplicable a Pawsy. Para solicitar ayuda sobre tus datos o la eliminación de tu cuenta, puedes contactar al equipo responsable de la aplicación.',
  },
];

export default function ConfidentialityAgreement() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f1f8f4' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10 }}>
        <TouchableOpacity
          onPress={() => router.back()}
          accessibilityLabel="Volver"
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="arrow-back" size={23} color="#4d9f8b" />
        </TouchableOpacity>
        <Text
          numberOfLines={1}
          style={{ flex: 1, color: '#344a40', fontSize: 18, fontWeight: '800', marginLeft: 6 }}
        >
          Acuerdo de confidencialidad
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28 }}>
        <View style={{ backgroundColor: '#e3f2eb', borderRadius: 14, padding: 14, marginBottom: 12 }}>
          <Text style={{ color: '#426c5e', fontSize: 13, lineHeight: 19 }}>
            Al registrarte en Pawsy aceptas las condiciones de uso, protección y responsabilidad sobre la información que compartes en la aplicación.
          </Text>
        </View>
        {sections.map((section) => (
          <View key={section.title} style={{ backgroundColor: '#fff', borderRadius: 14, padding: 15, marginBottom: 10 }}>
            <Text style={{ color: '#344a40', fontSize: 14, fontWeight: '800', marginBottom: 6 }}>
              {section.title}
            </Text>
            <Text style={{ color: '#65756d', fontSize: 13, lineHeight: 19 }}>{section.body}</Text>
          </View>
        ))}
        <Text style={{ color: '#87958e', fontSize: 11, lineHeight: 16, marginTop: 2 }}>
          Este acuerdo informa las condiciones aplicables al registro actual de Pawsy.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
