import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

type PublicationImageGalleryProps = {
  images: string[];
  accessibilityLabel?: string;
};

export function PublicationImageGallery({
  images,
  accessibilityLabel = 'Fotos de la publicación',
}: PublicationImageGalleryProps) {
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryWidth, setGalleryWidth] = useState(0);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  if (images.length === 0) return null;

  const width = galleryWidth || screenWidth;
  const gap = 2;
  const tileSize = (width - gap) / 2;

  const renderTile = (index: number, tileWidth: number, tileHeight: number, moreCount = 0) => (
    <Pressable
      key={`${images[index]}-${index}`}
      onPress={() => setGalleryOpen(true)}
      accessibilityRole="button"
      accessibilityLabel={`${accessibilityLabel}, foto ${index + 1} de ${images.length}`}
      style={{ width: tileWidth, height: tileHeight, overflow: 'hidden' }}
    >
      <Image
        source={{ uri: images[index] }}
        style={{ width: '100%', height: '100%', backgroundColor: '#e8efeb' }}
        resizeMode="cover"
      />
      {moreCount > 0 && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: 'rgba(0,0,0,0.48)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>+{moreCount}</Text>
        </View>
      )}
    </Pressable>
  );

  return (
    <>
      <View
        onLayout={({ nativeEvent }) => setGalleryWidth(nativeEvent.layout.width)}
        style={{ width: '100%', gap }}
      >
        {images.length === 1 ? (
          renderTile(0, width, width)
        ) : images.length === 2 ? (
          <View style={{ flexDirection: 'row', gap }}>
            {renderTile(0, tileSize, tileSize)}
            {renderTile(1, tileSize, tileSize)}
          </View>
        ) : images.length === 3 ? (
          <View style={{ flexDirection: 'row', gap }}>
            {renderTile(0, tileSize, tileSize * 2 + gap)}
            <View style={{ gap }}>
              {renderTile(1, tileSize, tileSize)}
              {renderTile(2, tileSize, tileSize)}
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
            {images.slice(0, 4).map((_, index) =>
              renderTile(index, tileSize, tileSize, index === 3 ? images.length - 4 : 0),
            )}
          </View>
        )}
      </View>

      <Modal
        visible={galleryOpen}
        animationType="fade"
        onRequestClose={() => setGalleryOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: '#090909' }}>
          <Pressable
            onPress={() => setGalleryOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Cerrar galería"
            style={{
              position: 'absolute',
              top: 42,
              right: 16,
              zIndex: 1,
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: 'rgba(0,0,0,0.55)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={27} color="#fff" />
          </Pressable>
          <ScrollView contentContainerStyle={{ paddingTop: 54, paddingBottom: 24, gap: 12 }}>
            {images.map((image, index) => (
              <Image
                key={`${image}-full-${index}`}
                source={{ uri: image }}
                style={{ width: '100%', height: screenHeight * 0.78, backgroundColor: '#090909' }}
                resizeMode="contain"
              />
            ))}
          </ScrollView>
          <Text
            style={{
              position: 'absolute',
              bottom: 12,
              alignSelf: 'center',
              color: '#fff',
              fontSize: 12,
              backgroundColor: 'rgba(0,0,0,0.55)',
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 12,
            }}
          >
            {images.length} {images.length === 1 ? 'foto' : 'fotos'}
          </Text>
        </View>
      </Modal>
    </>
  );
}
