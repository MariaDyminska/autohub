import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autohub-photos-'));
process.env.DATA_DIR = dir;
process.env.DATABASE_URL = '';
process.env.SEED_CARS = '200';
const { db } = await import('../server/db/store.js');
const { seedDatabase } = await import('../server/db/seed.js');
const { resolveCarPhotos, scoreImage, searchCommons } = await import('../server/services/photos.js');
const { enrichCar } = await import('../server/services/catalog.js');

after(async () => {
  await db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

/** Імітація Commons API: на кожен запит — gsrlimit файлів, серед них салон і вертикальне фото. */
const requests = [];
const fakeCommons = async (url) => {
  const q = new URL(url).searchParams.get('gsrsearch').replace('filetype:bitmap ', '');
  requests.push(q);
  const name = (q.match(/"([^"]+)"/) || [])[1] || q;
  const limit = Number(new URL(url).searchParams.get('gsrlimit')) || 10;
  const colors = ['white', 'black', 'red', 'blue', 'silver', 'grey'];
  const pages = {};
  for (let i = 0; i < limit; i += 1) {
    const title = i === 0 ? `File:${name} interior ${i}.jpg` : `File:${2014 + (i % 12)} ${name} ${colors[i % colors.length]} ${q.startsWith('intitle') ? 'a' : 'b'}${i}.jpg`;
    const file = encodeURIComponent(title.slice(5).replace(/ /g, '_'));
    pages[i] = {
      index: i,
      title,
      imageinfo: [{
        url: `https://upload.wikimedia.org/x/${file}`,
        thumburl: `https://upload.wikimedia.org/thumb/x/${file}/960px-${file}`,
        descriptionurl: `https://commons.wikimedia.org/wiki/${file}`,
        width: i === 1 ? 900 : 4000,
        height: i === 1 ? 1600 : 2600,
        mime: 'image/jpeg',
      }],
    };
  }
  return { ok: true, json: async () => ({ query: { pages } }) };
};

test('Commons: фільтр розміру й орієнтації, мініатюра 500 px', async () => {
  const images = await searchCommons('intitle:"Toyota RAV4"', { fetchImpl: fakeCommons });
  assert.equal(images.length, 39); // вертикальне фото відкинуто
  assert.match(images[0].thumb, /\/500px-/);
});

test('оцінка фото: салон відкидається, колір і рік додають балів', () => {
  const car = { color: 'Червоний', year: 2021 };
  assert.ok(scoreImage({ title: 'Toyota RAV4 interior.jpg' }, car) < -5);
  assert.ok(scoreImage({ title: '2021 Toyota RAV4 red front.jpg' }, car) > scoreImage({ title: '2009 Toyota RAV4.jpg' }, car));
});

test('кожне оголошення отримує власне головне фото й галерею', async () => {
  seedDatabase();
  const found = await resolveCarPhotos({ fetchImpl: fakeCommons });
  const cars = db.cars.all();
  assert.equal(found, cars.length);
  const mains = cars.map((c) => c.photos[0].url);
  assert.equal(new Set(mains).size, mains.length, 'головні фото не повторюються');
  for (const c of cars) {
    assert.ok(c.photos.length >= 2 && c.photos.length <= 4, `${c.id} ${c.color} ${JSON.stringify(c.photos)}`);
    assert.ok(c.photos.every((p) => !/interior/.test(p.url)));
    assert.equal(enrichCar(c).photoUrl, c.photos[0].url);
  }
  // не більше двох запитів на модель
  assert.ok(requests.length <= 36 * 2, `запитів: ${requests.length}`);
  // «Інші фото»: нове головне фото відрізняється від попереднього
  const car = cars[0];
  const before = car.photos.map((p) => p.url);
  await resolveCarPhotos({ fetchImpl: fakeCommons, only: [car.id], exclude: before });
  const after2 = db.cars.getById(car.id).photos;
  assert.ok(after2.every((p) => !before.includes(p.url)));
});

test('слова-фільтри — лише цілі слова', () => {
  const car = { color: 'Білий', year: 2020 };
  assert.ok(scoreImage({ title: '2020 Toyota Corolla white.jpg' }, car) > 0);
  assert.ok(scoreImage({ title: 'Toy car Toyota Corolla.jpg' }, car) < -5);
  assert.ok(scoreImage({ title: 'Nissan Primera 2020.jpg' }, car) > 0);
});

test('мініатюри Commons будуються з адреси оригіналу', async () => {
  const { commonsThumb } = await import('../server/services/photos.js');
  assert.equal(
    commonsThumb('https://upload.wikimedia.org/wikipedia/commons/a/ab/BMW_X5.jpg', 960),
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/BMW_X5.jpg/960px-BMW_X5.jpg',
  );
});

test('politeFetch повторює запит після 429', async () => {
  const { politeFetch } = await import('../server/services/photos.js');
  let calls = 0;
  const fake = async () => {
    calls += 1;
    return calls < 3 ? { ok: false, status: 429, headers: new Map() } : { ok: true, status: 200, headers: new Map() };
  };
  const res = await politeFetch('https://example.org', {}, fake);
  assert.equal(res.status, 200);
  assert.equal(calls, 3);
});

test('демо-база: усі VIN коректні; fix-vins виправляє зіпсовані', async () => {
  const { checkVin } = await import('../server/services/vin.js');
  const { fixVins } = await import('../server/db/fixVins.js');
  const { db: shared } = await import('../server/db/store.js');
  const { seedDatabase } = await import('../server/db/seed.js');
  seedDatabase();
  assert.ok(shared.cars.all().every((c) => checkVin(c.vin, c.year).ok));
  const car = shared.cars.all()[0];
  shared.cars.update(car.id, { vin: 'WVWZZZ1KZ6W000001' });
  assert.equal(fixVins(), 1);
  assert.equal(checkVin(shared.cars.getById(car.id).vin, car.year).ok, true);
  assert.equal(new Set(shared.cars.all().map((c) => c.vin)).size, shared.cars.all().length);
});

test('посилання Commons з ?utm_… виправляються', async () => {
  const { cleanWikimediaUrl, commonsThumb } = await import('../server/services/photos.js');
  const q = '?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original';
  const orig = `https://upload.wikimedia.org/wikipedia/commons/a/a2/Moscow%2C_BMW_X5_blue.jpg${q}`;
  assert.equal(commonsThumb(orig, 500), 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Moscow%2C_BMW_X5_blue.jpg/500px-Moscow%2C_BMW_X5_blue.jpg');
  const broken = `https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/X5.jpg${q}/960px-X5.jpg${q}`;
  assert.equal(cleanWikimediaUrl(broken), 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/X5.jpg/960px-X5.jpg');
  assert.equal(cleanWikimediaUrl('https://example.com/a.jpg?x=1'), 'https://example.com/a.jpg?x=1', 'інші адреси не змінюються');
});
