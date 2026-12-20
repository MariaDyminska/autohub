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
const { PHOTOS_VERSION, resolveCarPhotos, missingPhotos, hasOwnPhotos, scoreImage, searchCommons, photoColor, photoYear, photoBody, rateImage } = await import('../server/services/photos.js');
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
  // колір оголошення збігається з кольором на фото, галерея — того самого кольору
  const EN = { Білий: 'white', Чорний: 'black', Червоний: 'red', Синій: 'blue', Сріблястий: 'silver', Сірий: 'grey' };
  for (const c of cars) {
    assert.ok(c.photos.every((p) => p.title.includes(` ${EN[c.color]} `)), `${c.color}: ${c.photos.map((p) => p.title).join(' | ')}`);
    assert.ok(c.photos.every((p) => Math.abs(photoYear(p.title) - c.year) <= 3), `${c.year}: ${c.photos.map((p) => p.title).join(' | ')}`);
  }
  // вільні авто будуються навколо фото: рік на головному фото = рік оголошення, VIN узгоджено з роком
  const { checkVin } = await import('../server/services/vin.js');
  for (const c of cars.filter((x) => x.status === 'available' && !db.orders.findOne((o) => o.carId === x.id))) {
    assert.equal(photoYear(c.photos[0].title), c.year, c.photos[0].title);
    assert.ok(checkVin(c.vin, c.year).ok, c.vin);
    if (c.isNew) assert.ok(c.year >= new Date().getFullYear() - 1);
  }
  // запити: основний на модель і, за потреби, окремі за кольорами
  assert.ok(requests.length <= 36 * 26, `запитів: ${requests.length}`);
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
  assert.ok(scoreImage({ title: 'Nissan Primera 2020.jpg' }, car) > -5); // «rim» у «Primera» не відкидає фото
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


test('колір, рік і кузов з назви файлу Commons', () => {
  assert.equal(photoColor('2019 Volkswagen Golf VII GTI weiß.jpg'), 'Білий');
  assert.equal(photoColor('Skoda Octavia Combi rot 2020.jpg'), 'Червоний');
  assert.equal(photoColor('Toyota RAV4 2021.jpg'), null);
  assert.equal(photoColor('Red and white BMW X5.jpg'), null, 'два кольори — невідомо');
  assert.equal(photoColor('Toyota Corolla Gray.jpg'), 'Сірий');
  assert.equal(photoYear('Toyota RAV4 2019-03-12 front.jpg'), null, 'дата зйомки — не рік випуску');
  assert.equal(photoYear('2018 Toyota RAV4 taken 2021-05-01.jpg'), 2018);
  assert.equal(photoBody('Skoda Octavia Combi 2020.jpg'), 'wagon');
  assert.equal(photoBody('VW Passat Variant B8.jpg'), 'wagon');
  assert.equal(photoBody('BMW 3 Series Sedan.jpg'), 'sedan');
  assert.equal(photoBody('Toyota RAV4.jpg'), null);
});

test('фото іншого кузова, покоління, кольору чи вид ззаду відкидаються', () => {
  const car = { color: 'Білий', year: 2021, bodyType: 'hatchback' };
  assert.equal(rateImage({ title: '2021 VW Golf Variant white.jpg' }, car), null, 'універсал замість хетчбека');
  assert.equal(rateImage({ title: '2012 VW Golf white.jpg' }, car), null, 'інше покоління');
  assert.equal(rateImage({ title: '2021 VW Golf red.jpg' }, car), null, 'інший колір у суворому режимі');
  assert.equal(rateImage({ title: '2021 VW Golf white rear.jpg' }, car), null, 'вид ззаду');
  assert.ok(rateImage({ title: '2021 VW Golf red.jpg' }, car, { adapt: true }) !== null, 'демо-режим: колір візьметься з фото');
  assert.ok(rateImage({ title: '2021 VW Golf white.jpg' }, car) > rateImage({ title: 'VW Golf.jpg' }, car));
});

test('підбір фото продовжується з місця зупинки; власні фото менеджера не змінюються', async () => {
  await resolveCarPhotos({ fetchImpl: fakeCommons });
  assert.equal(missingPhotos().cars, 0);
  const [a, b] = db.cars.all().filter((c) => c.status === 'available');
  db.cars.update(a.id, { photosVersion: 3 }); // оброблене за старими правилами (перезапуск посеред підбору)
  const own = [{ url: 'https://example.com/my-car.jpg', thumb: '', source: '', title: '' }];
  db.cars.update(b.id, { photosVersion: 3, photos: own });
  assert.ok(hasOwnPhotos(db.cars.getById(b.id)));
  assert.equal(missingPhotos().cars, 1, 'чекає лише авто з фото за старими правилами');
  const before = requests.length;
  assert.equal(await resolveCarPhotos({ fetchImpl: fakeCommons }), 1);
  assert.ok(requests.length > before);
  assert.equal(db.cars.getById(a.id).photosVersion, PHOTOS_VERSION);
  assert.deepEqual(db.cars.getById(b.id).photos, own);
  assert.equal(missingPhotos().cars, 0);
});

test('проксі фото: лише upload.wikimedia.org, повтор після 429, кеш', async () => {
  const { loadImage, isAllowedImage } = await import('../server/routes/images.js');
  const ok = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Car.jpg/500px-Car.jpg';
  assert.ok(isAllowedImage(ok));
  assert.ok(!isAllowedImage('https://example.com/a.jpg'));
  assert.ok(!isAllowedImage('http://upload.wikimedia.org/wikipedia/commons/a/ab/Car.jpg'));
  assert.ok(!isAllowedImage('https://upload.wikimedia.org.evil.com/wikipedia/commons/a/ab/Car.jpg'));
  let calls = 0;
  const fake = async () => {
    calls += 1;
    if (calls === 1) return new Response('busy', { status: 429 });
    return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/jpeg' } });
  };
  const first = await loadImage(ok, fake);
  assert.equal(calls, 2, 'після 429 — повторна спроба');
  assert.equal(first.type, 'image/jpeg');
  await loadImage(ok, fake);
  assert.equal(calls, 2, 'вдруге — з кешу');
});
