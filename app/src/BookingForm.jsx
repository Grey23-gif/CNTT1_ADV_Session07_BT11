import {useEffect, useState} from 'react';
import {formatDate, getTodayIso} from './dateUtils.js';

export default function BookingForm({initialRoomId}) {
  const today = getTodayIso();
  const [rooms, setRooms] = useState([]);
  const [form, setForm] = useState({
    roomId: initialRoomId ? String(initialRoomId) : '1',
    owner: 'Nam',
    title: '',
    date: today,
    startTime: '09:00',
    endTime: '10:00',
    repeatWeeks: '1',
  });
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [conflict, setConflict] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/rooms').then((response) => response.json()).then(setRooms);
  }, []);

  const field = (name) => ({
    value: form[name],
    onChange: (event) => {
      setForm({...form, [name]: event.target.value});
      setConflict(null);
      setMessage('');
      setIsError(false);
    },
  });

  const submitBooking = async (skipConflicts = false) => {
    setSubmitting(true);
    setMessage('');
    setIsError(false);
    if (!skipConflicts) {
      setConflict(null);
    }
    try {
      const response = await fetch('/api/bookings', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({...form, skipConflicts}),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok) {
        setConflict(null);
        setIsError(false);
        const skippedCount = result.skippedDates?.length || 0;
        setMessage(
          skippedCount > 0
            ? `Đã đặt ${result.createdCount} buổi (đã bỏ qua ${skippedCount} tuần bị trùng)`
            : `Đã đặt ${result.createdCount} buổi`,
        );
        return;
      }
      if (response.status === 409 && result.conflictDates?.length > 0) {
        if (result.availableDates?.length > 0) {
          setConflict({
            error: result.error,
            conflictDates: result.conflictDates,
            availableDates: result.availableDates,
          });
          return;
        }
        setConflict(null);
        setIsError(true);
        const formattedConflicts = result.conflictDates.map(formatDate).join('; ');
        setMessage(`${result.error} (${formattedConflicts})`);
        return;
      }
      setConflict(null);
      setIsError(true);
      setMessage(result.error || 'Không thể đặt phòng');
    } catch {
      setConflict(null);
      setIsError(true);
      setMessage('Không thể kết nối máy chủ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    submitBooking(false);
  };

  const handleCancelConflict = () => {
    setConflict(null);
    setIsError(false);
    setMessage('Đã thôi đặt phòng, chưa có lịch nào được tạo.');
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <label>
        Phòng
        <select {...field('roomId')}>
          {rooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Nội dung
        <input {...field('title')} placeholder="Nhập nội dung cuộc họp" />
      </label>
      <label>
        Ngày
        <input type="date" min={today} {...field('date')} />
      </label>
      <label>
        Từ
        <input type="time" {...field('startTime')} />
      </label>
      <label>
        Đến
        <input type="time" {...field('endTime')} />
      </label>
      <label>
        Lặp hằng tuần, số tuần (1 là không lặp, tối đa 12 tuần)
        <input type="number" min="1" max="12" {...field('repeatWeeks')} />
      </label>
      <button type="submit" className="btn-primary" disabled={submitting}>
        Đặt phòng
      </button>

      {conflict && (
        <div className="conflict-box" role="alert">
          <p className="conflict-title">{conflict.error}. Chưa có buổi nào được đặt.</p>
          <p className="conflict-subtitle">Các ngày bị trùng:</p>
          <ul className="conflict-list">
            {conflict.conflictDates.map((day) => (
              <li key={day}>{formatDate(day)}</li>
            ))}
          </ul>
          <p className="conflict-subtitle">
            Còn trống {conflict.availableDates.length} tuần:{' '}
            {conflict.availableDates.map(formatDate).join('; ')}
          </p>
          <div className="conflict-actions">
            <button
              type="button"
              className="btn-primary"
              disabled={submitting}
              onClick={() => submitBooking(true)}
            >
              Đặt các tuần còn trống
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={submitting}
              onClick={handleCancelConflict}
            >
              Thôi
            </button>
          </div>
        </div>
      )}

      {message && <p className={isError ? 'form-error' : 'form-message'}>{message}</p>}
    </form>
  );
}
