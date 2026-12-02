const assert = require('node:assert/strict');
const http = require('node:http');
const test = require('node:test');
const {
  getCoordinates,
  isNominatimConfigured,
  isCoordinateAddress,
  parseCoordinateAddress,
  reverseGeocodeCoordinates,
} = require('./location-geocoder');

test('detects saved coordinate labels and parses valid coordinates', () => {
  assert.deepEqual(parseCoordinateAddress('Ubicación 21.91729, -102.26537'), {
    latitude: 21.91729,
    longitude: -102.26537,
  });
  assert.equal(isCoordinateAddress(['Avenida Morelos', 'Zona Centro', 'Aguascalientes']), false);
  assert.equal(isCoordinateAddress(['21.91729, -102.26537']), true);
  assert.equal(getCoordinates({ ubicacion_latitud: null, ubicacion_longitud: null }), null);
});

test('requires the configured self-hosted geocoder', async (context) => {
  const originalBaseUrl = process.env.NOMINATIM_BASE_URL;
  delete process.env.NOMINATIM_BASE_URL;
  context.after(() => {
    if (originalBaseUrl === undefined) delete process.env.NOMINATIM_BASE_URL;
    else process.env.NOMINATIM_BASE_URL = originalBaseUrl;
  });

  assert.equal(isNominatimConfigured(), false);
  await assert.rejects(
    reverseGeocodeCoordinates(0.123456, 0.654321),
    /Configura NOMINATIM_BASE_URL/,
  );
});

test('resolves coordinates into street, neighborhood, and city using the configured instance', async (context) => {
  const originalBaseUrl = process.env.NOMINATIM_BASE_URL;
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    assert.equal(url.pathname, '/nominatim/reverse');
    assert.equal(url.searchParams.get('lat'), '21.91729');
    assert.equal(url.searchParams.get('lon'), '-102.26537');
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({
      address: {
        road: 'Avenida Morelos',
        neighbourhood: 'Zona Centro',
        city: 'Aguascalientes',
      },
    }));
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  context.after(async () => {
    if (originalBaseUrl === undefined) delete process.env.NOMINATIM_BASE_URL;
    else process.env.NOMINATIM_BASE_URL = originalBaseUrl;
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });
  process.env.NOMINATIM_BASE_URL = `http://127.0.0.1:${server.address().port}/nominatim`;

  assert.equal(isNominatimConfigured(), true);
  assert.deepEqual(await reverseGeocodeCoordinates(21.91729, -102.26537), {
    calle: 'Avenida Morelos',
    colonia: 'Zona Centro',
    ciudad: 'Aguascalientes',
  });
});
