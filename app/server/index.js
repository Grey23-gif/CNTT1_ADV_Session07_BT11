import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {db} from './db.js';

const send = (response, status, body) => {
  response.writeHead(status, {'content-type': 'application/json; charset=utf-8'});
  response.end(JSON.stringify(body));
};

const getTodayIso = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const isValidIsoDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  return check.toISOString().slice(0, 10) === value;
};

const addDays = (isoDate, days) => {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

const readJson = async (request) => {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return JSON.parse(raw);
};

const BOOKING_SELECT = `
  SELECT b.id, b.room_id AS roomId, r.name AS roomName, b.owner, b.title,
         b.date, b.start_time AS startTime, b.end_time AS endTime, b.series_id AS seriesId
  FROM bookings b
  JOIN rooms r ON r.id = b.room_id
`;

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method === 'GET' && url.pathname === '/api/rooms') {
    return send(response, 200, db.prepare('SELECT * FROM rooms').all());
  }
  if (request.method === 'GET' && url.pathname === '/api/bookings') {
    const owner = url.searchParams.get('owner');
    const baseQuery = `${BOOKING_SELECT} WHERE b.cancelled_at IS NULL`;
    const rows = owner
      ? db.prepare(`${baseQuery} AND b.owner = ? ORDER BY b.date ASC, b.start_time ASC`).all(owner)
      : db.prepare(`${baseQuery} ORDER BY b.date ASC, b.start_time ASC`).all();
    return send(response, 200, rows);
  }
  if (request.method === 'POST' && url.pathname === '/api/bookings') {
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const {
      roomId,
      owner,
      title,
      date,
      startTime,
      endTime,
      repeatWeeks = 1,
      skipConflicts = false,
    } = body || {};
    const cleanOwner = typeof owner === 'string' ? owner.trim() : '';
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    if (!roomId || !cleanOwner || !cleanTitle || !isValidIsoDate(date) || !startTime || !endTime || endTime <= startTime) {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    if (date < getTodayIso()) {
      return send(response, 400, {error: 'Không thể đặt lịch cho ngày đã qua'});
    }
    const weeks = Number(repeatWeeks);
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 12) {
      return send(response, 400, {error: 'Số tuần phải là số nguyên từ 1 đến 12'});
    }
    const dates = Array.from({length: weeks}, (_, index) => addDays(date, index * 7));
    const findClash = db.prepare(
      'SELECT id FROM bookings WHERE room_id = ? AND date = ? AND cancelled_at IS NULL AND start_time < ? AND end_time > ?',
    );
    const busy = dates.filter((day) => Boolean(findClash.get(roomId, day, endTime, startTime)));
    const free = dates.filter((day) => !busy.includes(day));
    if (busy.length > 0) {
      if (free.length === 0) {
        return send(response, 409, {
          error:
            weeks === 1
              ? 'Phòng đã có người đặt trong giờ này'
              : 'Tất cả các tuần đều đã có người đặt trong giờ này',
          conflictDates: busy,
          availableDates: [],
        });
      }
      if (!skipConflicts) {
        return send(response, 409, {
          error: 'Một số tuần đã có người đặt trong giờ này',
          conflictDates: busy,
          availableDates: free,
        });
      }
    }
    const targetDates = busy.length > 0 ? free : dates;
    const seriesId = targetDates.length > 1 ? randomUUID() : null;
    const addBooking = db.prepare(
      'INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, series_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    db.exec('BEGIN');
    try {
      targetDates.forEach((day) =>
        addBooking.run(roomId, cleanOwner, cleanTitle, day, startTime, endTime, seriesId),
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return send(response, 201, {
      ok: true,
      createdCount: targetDates.length,
      createdDates: targetDates,
      skippedDates: busy,
      seriesId,
    });
  }
  const cancelMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/cancel$/);
  if (request.method === 'PATCH' && cancelMatch) {
    const id = Number(cancelMatch[1]);
    const current = db
      .prepare('SELECT id, date, series_id FROM bookings WHERE id = ? AND cancelled_at IS NULL')
      .get(id);
    if (!current) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    if (current.date < getTodayIso()) {
      return send(response, 400, {error: 'Không thể hủy lịch đã qua'});
    }
    const following = url.searchParams.get('scope') === 'following' && current.series_id;
    const nowIso = new Date().toISOString();
    const result = following
      ? db
          .prepare('UPDATE bookings SET cancelled_at = ? WHERE series_id = ? AND date >= ? AND cancelled_at IS NULL')
          .run(nowIso, current.series_id, current.date)
      : db
          .prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL')
          .run(nowIso, id);
    if (result.changes === 0) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    return send(response, 200, {ok: true, cancelledCount: result.changes});
  }
  const rescheduleMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/reschedule$/);
  if (request.method === 'PATCH' && rescheduleMatch) {
    const id = Number(rescheduleMatch[1]);
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const {startTime, endTime} = body || {};
    if (!startTime || !endTime || endTime <= startTime) {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const existing = db
      .prepare('SELECT id, room_id, owner, title, date, series_id FROM bookings WHERE id = ? AND cancelled_at IS NULL')
      .get(id);
    if (!existing) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    if (existing.date < getTodayIso()) {
      return send(response, 400, {error: 'Không thể đổi giờ lịch đã qua'});
    }
    const clash = db
      .prepare(
        'SELECT id FROM bookings WHERE room_id = ? AND date = ? AND cancelled_at IS NULL AND id != ? AND start_time < ? AND end_time > ?',
      )
      .get(existing.room_id, existing.date, id, endTime, startTime);
    if (clash) {
      return send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
    }
    let newId;
    db.exec('BEGIN');
    try {
      const updated = db
        .prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL')
        .run(new Date().toISOString(), id);
      if (updated.changes === 0) {
        db.exec('ROLLBACK');
        return send(response, 404, {error: 'Không tìm thấy'});
      }
      const inserted = db
        .prepare(
          'INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, series_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(existing.room_id, existing.owner, existing.title, existing.date, startTime, endTime, existing.series_id);
      newId = Number(inserted.lastInsertRowid);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    const booking = db.prepare(`${BOOKING_SELECT} WHERE b.id = ?`).get(newId);
    return send(response, 200, {ok: true, booking});
  }
  return send(response, 404, {error: 'Không tìm thấy'});
}).listen(5191, () => console.log('API: http://localhost:5191'));
