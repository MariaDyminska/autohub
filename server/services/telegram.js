import crypto from 'node:crypto';
import { db } from '../db/store.js';
import { enrichCar } from './catalog.js';
import { describeQuery, matchCars, parseQuery } from './textSearch.js';

/**
 * Telegram-бот автосалону (Telegram Bot API, режим long polling).
 *
 * Можливості:
 *  • прив'язка акаунта: кабінет → «Підключити Telegram» → посилання t.me/<бот>?start=<код>;
 *  • сповіщення клієнту: нове замовлення, зміна статусу, запис і нагадування про тест-драйв;
 *  • сповіщення менеджерам: нові замовлення та записи на тест-драйв;
 *  • пошук авто звичайною мовою («кросовер на автоматі до 30 тис»), нові надходження,
 *    перегляд своїх замовлень і тест-драйвів.
 * Бот вмикається змінною середовища TELEGRAM_BOT_TOKEN (токен від @BotFather).
 */

const LINK_TTL_MS = 15 * 60 * 1000;
const MENU = { cars: '🚗 Нові надходження', my: '📋 Мої замовлення', help: '❓ Допомога' };
const ORDER_STATUS = { new: 'нове', confirmed: 'підтверджено, авто зарезервовано', paid: 'оплачено', completed: 'авто видано', cancelled: 'скасовано' };
const FUEL = { petrol: 'бензин', diesel: 'дизель', gas: 'газ/бензин', hybrid: 'гібрид', electric: 'електро' };
const GEAR = { automatic: 'автомат', manual: 'механіка' };

export const escapeHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const usd = (n) => `$${Math.round(n).toLocaleString('uk-UA').replace(/[\u00a0\u202f]/g, ' ')}`;
const dateUa = (key) => key.split('-').reverse().join('.');

/** Короткий опис авто для повідомлення. */
export function carCaption(car) {
  const km = car.isNew ? 'нове' : `${Math.round(car.mileage)} тис. км`;
  return `<b>${escapeHtml(car.title)} ${car.year}</b> · ${usd(car.price)}\n${car.engine ? `${car.engine} л, ` : ''}${FUEL[car.fuel] || ''}, ${GEAR[car.transmission] || ''}, ${km}`;
}

export class TelegramBot {
  constructor({ token, siteUrl = '', fetchImpl = globalThis.fetch, log = console } = {}) {
    this.token = token;
    this.siteUrl = siteUrl.replace(/\/$/, '');
    this.fetch = fetchImpl;
    this.log = log;
    this.username = '';
    this.offset = 0;
    this.running = false;
  }

  /** Виклик методу Bot API. */
  async api(method, params = {}, signal) {
    const res = await this.fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal,
    });
    const data = await res.json();
    if (!data.ok) throw new Error(`${method}: ${data.description || res.status}`);
    return data.result;
  }

  /** Кнопки-посилання на сайт показуємо лише для публічної адреси (Telegram не приймає localhost). */
  get publicSite() {
    return /^https:\/\//.test(this.siteUrl) ? this.siteUrl : '';
  }

  carButton(car, text = 'Відкрити на сайті') {
    return this.publicSite ? [{ text, url: `${this.publicSite}/cars/${car.id}` }] : null;
  }

  send(chatId, text, extra = {}) {
    return this.api('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });
  }

  async start() {
    const me = await this.api('getMe');
    this.username = me.username;
    await this.api('deleteWebhook').catch(() => {});
    await this.api('setMyCommands', {
      commands: [
        { command: 'cars', description: 'Нові надходження' },
        { command: 'search', description: 'Пошук: /search кросовер до 30 тис' },
        { command: 'my', description: 'Мої замовлення й тест-драйви' },
        { command: 'help', description: 'Що вміє бот' },
        { command: 'stop', description: 'Відключити сповіщення' },
      ],
    }).catch(() => {});
    this.running = true;
    this.log.log(`Telegram-бот @${this.username} запущено`);
    this.loop();
    return this.username;
  }

  stop() {
    this.running = false;
    this.abort?.abort();
  }

  async loop() {
    let errors = 0;
    while (this.running) {
      try {
        this.abort = new AbortController();
        const updates = await this.api('getUpdates', { offset: this.offset, timeout: 25, allowed_updates: ['message'] }, this.abort.signal);
        errors = 0;
        for (const update of updates) {
          this.offset = update.update_id + 1;
          await this.handleUpdate(update).catch((err) => this.log.error('Telegram: помилка обробки', err.message));
        }
      } catch (err) {
        if (!this.running) break;
        errors += 1;
        if (errors === 1) {
          const hint = /409|Conflict/.test(err.message) ? ' (бот уже запущено в іншому місці, наприклад на Render)' : '';
          this.log.warn(`Telegram недоступний: ${err.message}${hint}`);
        }
        await new Promise((r) => setTimeout(r, Math.min(30000, 3000 * errors)));
      }
    }
  }

  /** Обробка одного вхідного повідомлення. */
  async handleUpdate(update) {
    const msg = update.message;
    if (!msg?.text) return;
    const chatId = msg.chat.id;
    const text = msg.text.trim();
    const [command, ...rest] = text.split(/\s+/);
    const arg = rest.join(' ');
    const cmd = command.startsWith('/') ? command.slice(1).split('@')[0].toLowerCase() : '';

    if (cmd === 'start') return arg ? this.linkAccount(chatId, arg, msg.from) : this.welcome(chatId);
    if (cmd === 'help' || text === MENU.help) return this.help(chatId);
    if (cmd === 'cars' || text === MENU.cars) return this.latest(chatId);
    if (cmd === 'my' || text === MENU.my) return this.myItems(chatId);
    if (cmd === 'stop') return this.unlink(chatId);
    if (cmd === 'search') return arg ? this.search(chatId, arg) : this.send(chatId, 'Напишіть, що шукаєте, наприклад: <i>/search седан на автоматі до 25 тис</i>');
    if (cmd) return this.send(chatId, 'Невідома команда. Напишіть /help');
    return this.search(chatId, text);
  }

  keyboard() {
    return { keyboard: [[{ text: MENU.cars }, { text: MENU.my }], [{ text: MENU.help }]], resize_keyboard: true };
  }

  welcome(chatId) {
    return this.send(
      chatId,
      '👋 Вітаємо в <b>AutoHub</b>!\n\nНапишіть, яке авто шукаєте, наприклад:\n<i>кросовер на автоматі до 35 тис</i>\n<i>тойота від 2020</i>\n\nЩоб отримувати сповіщення про замовлення й тест-драйви, натисніть «Підключити Telegram» в особистому кабінеті на сайті.',
      { reply_markup: this.keyboard() },
    );
  }

  help(chatId) {
    return this.send(
      chatId,
      '<b>Що вміє бот</b>\n• Пошук звичайною мовою: марка, модель, тип кузова, пальне, коробка, ціна, рік. Приклад: <i>дизельний універсал до 20 тис від 2018</i>\n• /cars — нові надходження\n• /my — ваші замовлення й тест-драйви\n• Сповіщення: підтвердження замовлень, зміна статусу, нагадування про тест-драйв за добу\n• /stop — відключити сповіщення',
      { reply_markup: this.keyboard() },
    );
  }

  /** Прив'язка: код з посилання t.me/<бот>?start=<код> шукається серед користувачів. */
  async linkAccount(chatId, code, from) {
    const user = db.users.findOne((u) => u.telegramLinkCode === code);
    if (!user || !user.telegramLinkExpires || new Date(user.telegramLinkExpires) < new Date()) {
      return this.send(chatId, '⚠️ Посилання недійсне або застаріло. Відкрийте кабінет на сайті й натисніть «Підключити Telegram» ще раз.');
    }
    // один чат — один акаунт
    for (const other of db.users.find((u) => u.telegramChatId === chatId && u.id !== user.id)) {
      db.users.update(other.id, { telegramChatId: null, telegramUsername: null });
    }
    db.users.update(user.id, {
      telegramChatId: chatId,
      telegramUsername: from?.username || null,
      telegramLinkCode: null,
      telegramLinkExpires: null,
    });
    const role = user.role === 'admin' ? '\nВи менеджер: сюди надходитимуть нові замовлення й записи на тест-драйв.' : '';
    return this.send(chatId, `✅ ${escapeHtml(user.name)}, акаунт AutoHub підключено!\nВи отримуватимете сповіщення про замовлення та тест-драйви.${role}`, { reply_markup: this.keyboard() });
  }

  unlink(chatId) {
    const user = db.users.findOne((u) => u.telegramChatId === chatId);
    if (!user) return this.send(chatId, 'Цей чат не підключено до акаунта.');
    db.users.update(user.id, { telegramChatId: null, telegramUsername: null });
    return this.send(chatId, 'Сповіщення вимкнено. Підключити знову можна в кабінеті на сайті.');
  }

  async latest(chatId) {
    const cars = db.cars
      .find((c) => c.status === 'available')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 3)
      .map(enrichCar);
    await this.send(chatId, '🚗 <b>Нові надходження</b>');
    for (const car of cars) await this.sendCar(chatId, car);
  }

  /** Картка авто: фото з підписом (або текст, якщо фото немає) і кнопка на сайт. */
  async sendCar(chatId, car) {
    const button = this.carButton(car);
    const extra = button ? { reply_markup: { inline_keyboard: [button] } } : {};
    const photo = car.photoUrl || car.photoThumb;
    if (photo) {
      try {
        return await this.api('sendPhoto', { chat_id: chatId, photo, caption: carCaption(car), parse_mode: 'HTML', ...extra });
      } catch {
        // Telegram не зміг завантажити фото — надсилаємо текстом
      }
    }
    return this.send(chatId, carCaption(car), extra);
  }

  async search(chatId, text) {
    const brands = db.brands.all();
    const filters = parseQuery(text, brands);
    const conditions = describeQuery(filters, brands);
    if (!conditions) {
      return this.send(chatId, '🤔 Не зрозумів запит. Спробуйте так: <i>седан на автоматі до 25 тис</i> або <i>BMW від 2019</i>.');
    }
    const cars = matchCars(db.cars.find((c) => c.status === 'available').map(enrichCar), filters).sort((a, b) => a.price - b.price);
    if (!cars.length) return this.send(chatId, `🔎 ${escapeHtml(conditions)}\n\nНа жаль, таких авто зараз немає. Спробуйте розширити умови.`);
    await this.send(chatId, `🔎 ${escapeHtml(conditions)}\nЗнайдено: <b>${cars.length}</b>${cars.length > 3 ? ', показую 3 найдешевші' : ''}`);
    for (const car of cars.slice(0, 3)) await this.sendCar(chatId, car);
    return null;
  }

  async myItems(chatId) {
    const user = db.users.findOne((u) => u.telegramChatId === chatId);
    if (!user) return this.send(chatId, 'Спершу підключіть акаунт: кабінет на сайті → «Підключити Telegram».');
    const orders = db.orders.find((o) => o.userId === user.id && ['new', 'confirmed', 'paid'].includes(o.status));
    const drives = db.testDrives.find((t) => t.userId === user.id && t.status === 'booked');
    const lines = ['<b>Ваші активні замовлення</b>'];
    if (!orders.length) lines.push('— немає');
    for (const o of orders) {
      const car = db.cars.getById(o.carId);
      lines.push(`• ${o.number}: ${escapeHtml(car ? enrichCar(car).title : 'авто')} — ${ORDER_STATUS[o.status]}, до сплати ${usd(o.toPay ?? o.total)}`);
    }
    lines.push('', '<b>Тест-драйви</b>');
    if (!drives.length) lines.push('— немає запланованих');
    for (const t of drives) {
      const car = db.cars.getById(t.carId);
      lines.push(`• ${dateUa(t.date)} о ${t.time}: ${escapeHtml(car ? enrichCar(car).title : 'авто')}`);
    }
    return this.send(chatId, lines.join('\n'));
  }
}

// ---------------------------------------------------------------- сповіщення

let bot = null;
export const setBot = (instance) => {
  bot = instance;
};
export const getBot = () => bot;

/** Створює одноразовий код прив'язки для користувача (діє 15 хвилин). */
export function createLinkCode(userId) {
  const code = crypto.randomBytes(12).toString('hex');
  db.users.update(userId, { telegramLinkCode: code, telegramLinkExpires: new Date(Date.now() + LINK_TTL_MS).toISOString() });
  return code;
}

function deliver(chatId, text, extra) {
  if (!bot || !chatId) return Promise.resolve(false);
  return bot.send(chatId, text, extra).then(
    () => true,
    (err) => {
      console.warn('Telegram: не вдалося надіслати сповіщення', err.message);
      return false;
    },
  );
}

export function notifyUser(userId, text, extra) {
  const user = db.users.getById(userId);
  return deliver(user?.telegramChatId, text, extra);
}

export function notifyManagers(text, extra) {
  return Promise.all(db.users.find((u) => u.role === 'admin' && u.telegramChatId && !u.blocked).map((u) => deliver(u.telegramChatId, text, extra)));
}

const carTitle = (carId) => {
  const car = db.cars.getById(carId);
  return car ? escapeHtml(enrichCar(car).title + ' ' + car.year) : 'авто';
};

export const notify = {
  orderCreated(order) {
    const client = db.users.getById(order.userId);
    notifyUser(order.userId, `🧾 Замовлення <b>${order.number}</b> прийнято!\n${carTitle(order.carId)}\nДо сплати: <b>${usd(order.toPay ?? order.total)}</b> (${order.payment === 'credit' ? 'кредит' : 'готівка'})\n\nМенеджер зв'яжеться з вами найближчим часом.`);
    notifyManagers(`🆕 Нове замовлення <b>${order.number}</b>\n${carTitle(order.carId)}\nКлієнт: ${escapeHtml(client?.name)}, ${escapeHtml(client?.phone || client?.email)}\nОплата: ${order.payment === 'credit' ? 'кредит' : 'готівка'}, до сплати ${usd(order.toPay ?? order.total)}`);
  },
  orderStatus(order, status, note) {
    const until = status === 'confirmed' && order.reservedUntil ? `\nАвто зарезервовано до ${new Date(order.reservedUntil).toLocaleDateString('uk-UA')}.` : '';
    const comment = note ? `\nКоментар: ${escapeHtml(note)}` : '';
    const icon = { confirmed: '✅', paid: '💳', completed: '🎉', cancelled: '❌' }[status] || 'ℹ️';
    notifyUser(order.userId, `${icon} Замовлення <b>${order.number}</b> (${carTitle(order.carId)}): ${ORDER_STATUS[status]}.${until}${comment}`);
  },
  orderCancelledByClient(order) {
    notifyManagers(`❌ Клієнт скасував замовлення <b>${order.number}</b> (${carTitle(order.carId)})`);
  },
  testDriveBooked(t) {
    const client = db.users.getById(t.userId);
    notifyUser(t.userId, `🚗 Ви записані на тест-драйв\n${carTitle(t.carId)}\n📅 ${dateUa(t.date)} о ${t.time}\n📍 м. Львів, вул. Городоцька, 300\n\nНагадаємо за добу.`);
    notifyManagers(`📅 Новий запис на тест-драйв: ${dateUa(t.date)} о ${t.time}\n${carTitle(t.carId)}\nКлієнт: ${escapeHtml(client?.name)}, ${escapeHtml(client?.phone || client?.email)}`);
  },
  testDriveStatus(t, status) {
    const text = {
      cancelled: `❌ Тест-драйв ${dateUa(t.date)} о ${t.time} (${carTitle(t.carId)}) скасовано салоном. Оберіть інший час на сайті.`,
      completed: `🙏 Дякуємо за тест-драйв ${carTitle(t.carId)}! Якщо авто сподобалося — оформіть замовлення на сайті.`,
    }[status];
    if (text) notifyUser(t.userId, text);
  },
  testDriveCancelledByClient(t) {
    notifyManagers(`↩️ Клієнт скасував тест-драйв ${dateUa(t.date)} о ${t.time} (${carTitle(t.carId)})`);
  },
};

/**
 * Нагадування про тест-драйви: записи, до яких лишилося не більше 24 годин
 * і про які ще не нагадували. Запускається кожні 10 хвилин.
 */
export async function sendTestDriveReminders(now = new Date()) {
  let sent = 0;
  for (const t of db.testDrives.find((x) => x.status === 'booked' && !x.remindedAt)) {
    const start = new Date(`${t.date}T${t.time}:00`);
    const hours = (start - now) / 3600000;
    if (hours <= 0 || hours > 24) continue;
    const when = start.toDateString() === now.toDateString() ? 'сьогодні' : 'завтра';
    const ok = await notifyUser(t.userId, `⏰ Нагадування: ${when} о ${t.time} — тест-драйв ${carTitle(t.carId)}.\n📍 м. Львів, вул. Городоцька, 300. Візьміть посвідчення водія.`);
    if (ok) {
      db.testDrives.update(t.id, { remindedAt: now.toISOString() });
      sent += 1;
    }
  }
  return sent;
}

export function startReminders() {
  const timer = setInterval(() => sendTestDriveReminders().catch(() => {}), 10 * 60 * 1000);
  timer.unref?.();
  sendTestDriveReminders().catch(() => {});
  return timer;
}
