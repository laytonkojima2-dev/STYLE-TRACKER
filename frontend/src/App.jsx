import React, { useEffect, useState } from 'react';

const initialMonth = new Date(2026, 8, 1);
const dateKey = (year, month, day) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
const monthName = (date) => date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

const API_URL = import.meta.env.VITE_API_URL || '/api';

async function api(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (!response.ok) {
    const message = (await response.json().catch(() => ({}))).detail || 'Unable to save your changes.';
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

const byDate = (items, wardrobe) => Object.fromEntries(items.map((item) => [item.date, { id: item.id, name: item.name, clothes: item.clothing_item_ids }]));

function OutfitSuggestion({ eventId, wardrobe, onApply, saving }) {
  const [suggestion, setSuggestion] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const items = suggestion?.clothing_item_ids.map((id) => wardrobe.find((item) => item.id === id));
  const includesMissingItem = items?.some((item) => !item);

  async function generate() {
    setError('');
    setSuggestion(null);
    setLoading(true);
    try {
      setSuggestion(await api(`/events/${eventId}/outfit-suggestion`, { method: 'POST' }));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function apply() {
    setError('');
    try {
      await onApply(suggestion.clothing_item_ids);
      setSuggestion(null);
    } catch (saveError) {
      setError(saveError.message);
    }
  }

  return <div className="outfit-suggestion">
    <button className="text-button" type="button" onClick={generate} disabled={loading || saving}>
      {loading ? 'Finding an outfit…' : suggestion ? 'Suggest another outfit' : 'Suggest an outfit'}
    </button>
    {error && <p className="planner-alert" role="alert">{error}</p>}
    {suggestion && <div className="suggestion-preview">
      <div aria-live="polite">
        {includesMissingItem ? <p>Your closet changed. Request a new suggestion.</p> : <>
          <p>{suggestion.explanation}</p>
          {items.length > 0 && <ul>{items.map((item) => <li key={item.id}>{item.name}</li>)}</ul>}
        </>}
      </div>
      {!includesMissingItem && items.length > 0 && <button className="text-button" type="button" onClick={apply} disabled={saving}>
        {saving ? 'Saving…' : 'Use this outfit'}
      </button>}
    </div>}
  </div>;
}

export default function App() {
  const [visibleMonth, setVisibleMonth] = useState(initialMonth);
  const [selectedDate, setSelectedDate] = useState(new Date(2026, 8, 14));
  const [eventName, setEventName] = useState('');
  const [events, setEvents] = useState({});
  const [showCloset, setShowCloset] = useState(false);
  const [wardrobe, setWardrobe] = useState([]);
  const [closetForm, setClosetForm] = useState({ name: '', type: 'Tops', color: 'rose', icon: '✦' });
  const [clothingPhoto, setClothingPhoto] = useState('');
  const [editingItem, setEditingItem] = useState(null);
  const [isEditingEvent, setIsEditingEvent] = useState(false);
  const [error, setError] = useState('');
  const [repeatItemId, setRepeatItemId] = useState(null);
  const [savingOutfit, setSavingOutfit] = useState(false);
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const selectedKey = dateKey(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();
  const calendarDays = Array.from({ length: firstWeekday + daysInMonth }, (_, index) => index < firstWeekday ? null : index - firstWeekday + 1);
  function changeMonth(amount) {
    const next = new Date(year, month + amount, 1);
    setRepeatItemId(null);
    setVisibleMonth(next);
    setSelectedDate(new Date(next.getFullYear(), next.getMonth(), 1));
  }
  const selectedEvent = events[selectedKey];
  useEffect(() => {
    Promise.all([api('/clothing-items'), api('/events')])
      .then(([items, savedEvents]) => { setWardrobe(items); setEvents(byDate(savedEvents, items)); })
      .catch((loadError) => setError(`Couldn’t load your saved style data: ${loadError.message}`));
  }, []);
  function selectDay(day) { setSelectedDate(new Date(year, month, day)); setIsEditingEvent(false); setEventName(''); setError(''); setRepeatItemId(null); }
  async function addEvent(event) {
    event.preventDefault();
    if (!eventName.trim()) return;
    try {
      setError('');
      const saved = selectedEvent
        ? await api(`/events/${selectedEvent.id}`, { method: 'PUT', body: JSON.stringify({ title: eventName.trim(), event_date: selectedKey }) })
        : await api('/events', { method: 'POST', body: JSON.stringify({ title: eventName.trim(), event_date: selectedKey }) });
      setEvents((current) => ({ ...current, [selectedKey]: { id: saved.id, name: saved.name, clothes: selectedEvent?.clothes || [] } }));
      setEventName(''); setIsEditingEvent(false);
    } catch (saveError) { setError(saveError.message); }
  }
  function startEditingEvent() { setEventName(selectedEvent.name); setIsEditingEvent(true); }
  function cancelEditingEvent() { setEventName(''); setIsEditingEvent(false); }
  async function deleteEvent() {
    try { await api(`/events/${selectedEvent.id}`, { method: 'DELETE' }); setEvents(({ [selectedKey]: removed, ...remaining }) => remaining); } catch (deleteError) { setError(deleteError.message); }
  }
  async function saveEventOutfit(clothes) {
    setError('');
    setRepeatItemId(null);
    setSavingOutfit(true);
    try {
      const saved = await api(`/events/${selectedEvent.id}/outfit`, {
        method: 'PUT', body: JSON.stringify({ clothing_item_ids: clothes }),
      });
      setEvents((current) => current[selectedKey]?.id === saved.id
        ? { ...current, [selectedKey]: { ...current[selectedKey], clothes: saved.clothing_item_ids } }
        : current);
    } finally {
      setSavingOutfit(false);
    }
  }
  async function toggleEventClothing(itemId) {
    const clothes = selectedEvent.clothes.includes(itemId) ? selectedEvent.clothes.filter((id) => id !== itemId) : [...selectedEvent.clothes, itemId];
    try {
      await saveEventOutfit(clothes);
    } catch (outfitError) { if (outfitError.status === 409) setRepeatItemId(itemId); else setError(outfitError.message); }
  }
  function resetClosetForm() { setClosetForm({ name: '', type: 'Tops', color: 'rose', icon: '✦' }); setClothingPhoto(''); setEditingItem(null); }
  function handlePhotoUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setClothingPhoto(String(reader.result));
    reader.readAsDataURL(file);
  }
  async function saveClosetItem(event) {
    event.preventDefault();
    const name = closetForm.name.trim();
    if (!name) return;
    const payload = { name, category: closetForm.type, color: closetForm.color, icon: closetForm.icon, image_path: clothingPhoto || null };
    try {
      const saved = editingItem
        ? await api(`/clothing-items/${editingItem}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await api('/clothing-items', { method: 'POST', body: JSON.stringify(payload) });
      setWardrobe((current) => editingItem ? current.map((item) => item.id === editingItem ? saved : item) : [...current, saved]);
      resetClosetForm();
    } catch (saveError) { setError(saveError.message); }
  }
  function editClosetItem(item) { setClosetForm({ name: item.name, type: item.type, color: item.color, icon: item.icon }); setClothingPhoto(item.photo || ''); setEditingItem(item.id); }
  async function removeClosetItem(id) {
    const item = wardrobe.find((entry) => entry.id === id);
    if (!item) return;
    try {
      await api(`/clothing-items/${item.id}`, { method: 'DELETE' });
      setWardrobe((current) => current.filter((entry) => entry.id !== item.id));
      setEvents((current) => Object.fromEntries(Object.entries(current).map(([key, event]) => [key, { ...event, clothes: event.clothes.filter((entry) => entry !== item.id) }])));
      if (editingItem === item.id) resetClosetForm();
    } catch (deleteError) { setError(deleteError.message); }
  }
  function openCloset() { setShowCloset(true); requestAnimationFrame(() => document.getElementById('closet')?.scrollIntoView({ behavior: 'smooth' })); }
  return <main className="page-shell">
    <nav className="topbar" aria-label="Main navigation"><a className="brand" href="#home" aria-label="Style Tracker home"><span className="brand-mark">S</span><span>style<span className="brand-light">tracker</span></span></a><button className="closet-link" type="button" onClick={openCloset}>Go to my closet <span aria-hidden="true">↗</span></button></nav>
    <section className="hero" id="home"><div className="hero-copy"><p className="eyebrow"><span className="sparkle">✳</span> YOUR STYLE, IN GOOD COMPANY</p><h1>Welcome to<br /><em>Style Tracker.</em></h1><p className="intro">A little space to keep track of what you wear, find what feels right, and make getting dressed the easiest part of your day.</p><button className="start-button" type="button" onClick={() => document.getElementById('planner')?.scrollIntoView({ behavior: 'smooth' })}>Let’s get started <span aria-hidden="true">↓</span></button><div className="note"><span className="note-star">✳</span><span>Made for real life, and all the little<br />moments that make it yours.</span></div></div>
      <div className="hero-art" aria-label="Illustration of a thoughtfully styled outfit"><div className="sun" /><div className="art-label label-one">the everyday edit <span>✳</span></div><div className="hanger hanger-one" /><div className="hanger hanger-two" /><div className="coat"><div className="coat-collar left" /><div className="coat-collar right" /><div className="coat-seam" /><div className="coat-button one" /><div className="coat-button two" /></div><div className="scarf" /><div className="art-label label-two">wear what feels good</div><div className="art-stamp">ST<br /><span>✳</span><br />YLE</div></div></section>
    <section className="planner" id="planner" aria-labelledby="planner-title"><div className="planner-heading"><div><p className="eyebrow">YOUR STYLE DIARY</p><h2 id="planner-title">Plan your month</h2></div><p>Choose a day, add what’s on, and make getting dressed feel easy.</p></div><div className="planner-grid"><div className="calendar-card"><div className="month-row"><button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month">←</button><h3 aria-live="polite">{monthName(visibleMonth)}</h3><button type="button" onClick={() => changeMonth(1)} aria-label="Next month">→</button></div><div className="weekdays">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}</div><div className="days">{calendarDays.map((day, index) => day ? <button key={day} type="button" onClick={() => selectDay(day)} className={`day ${selectedKey === dateKey(year, month, day) ? 'selected' : ''} ${events[dateKey(year, month, day)] ? 'has-event' : ''}`}><span>{day}</span>{events[dateKey(year, month, day)] && <i />}</button> : <span className="day-empty" aria-hidden="true" key={`blank-${index}`} />)}</div></div><aside className="event-card">{error && <p className="planner-alert" role="alert">{error}</p>}<p className="eyebrow">{selectedDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }).toUpperCase()}</p><h3>{selectedEvent?.name || 'A lovely blank page'}</h3><p className="event-copy">{selectedEvent ? 'Pick the pieces you want to wear, or change your mind anytime.' : 'Add an event and let your future outfit planning begin.'}</p>{selectedEvent ? <><div className="event-actions"><button className="link-button" type="button" onClick={startEditingEvent}>Edit event</button><button className="delete-event" type="button" disabled={savingOutfit} onClick={deleteEvent}>Delete event</button></div><section className="event-clothes" aria-labelledby="event-clothes-title"><div className="event-clothes-heading"><h4 id="event-clothes-title">Planned outfit</h4><span>{selectedEvent.clothes.length} piece{selectedEvent.clothes.length === 1 ? '' : 's'}</span></div><p>Each piece can be planned for one day per Sunday–Saturday week.</p><OutfitSuggestion
      key={JSON.stringify([selectedEvent.id, selectedEvent.name])}
      eventId={selectedEvent.id}
      wardrobe={wardrobe}
      onApply={saveEventOutfit}
      saving={savingOutfit}
    /><div className="clothing-picker">{wardrobe.map((item) => { const included = selectedEvent.clothes.includes(item.id); return <div key={item.id} className="clothing-choice-wrap">{repeatItemId === item.id && <p className="repeat-alert" role="alert">Once was enough! Wait to wear it again next week ✨</p>}<button type="button" disabled={savingOutfit} onClick={() => toggleEventClothing(item.id)} className={`clothing-choice ${included ? 'included' : ''}`} aria-pressed={included}><span className={`choice-icon ${item.color}`} aria-hidden="true">{item.icon}</span><span>{item.name}</span><b>{included ? 'Remove' : 'Add'}</b></button></div>; })}</div></section>{isEditingEvent ? <form onSubmit={addEvent}><label htmlFor="event-name">Rename event</label><div><input id="event-name" value={eventName} onChange={(event) => setEventName(event.target.value)} /><button type="submit">Save</button></div><button className="cancel-button" type="button" onClick={cancelEditingEvent}>Cancel</button></form> : null}</> : <form onSubmit={addEvent}><label htmlFor="event-name">What’s happening?</label><div><input id="event-name" value={eventName} onChange={(event) => setEventName(event.target.value)} placeholder="e.g. Birthday brunch" /><button type="submit">Add event</button></div></form>}</aside></div></section>
    <section className={`closet ${showCloset ? 'closet-open' : ''}`} id="closet" aria-labelledby="closet-title"><div className="closet-heading"><div><p className="eyebrow">MY WARDROBE</p><h2 id="closet-title">Your closet, all in one place.</h2></div>{!showCloset && <button type="button" className="text-button" onClick={openCloset}>Open closet</button>}</div>{showCloset ? <><div className="closet-manager"><form className="closet-form" onSubmit={saveClosetItem}><div className="closet-form-title"><h3>{editingItem ? 'Update a piece' : 'Add a piece'}</h3>{editingItem && <button type="button" className="cancel-button" onClick={resetClosetForm}>Cancel</button>}</div><label htmlFor="clothing-name">Piece name</label><input id="clothing-name" value={closetForm.name} onChange={(event) => setClosetForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Linen blazer" /><label className="photo-upload" htmlFor="clothing-photo"><input id="clothing-photo" type="file" accept="image/*" onChange={handlePhotoUpload} /><span>{clothingPhoto ? 'Photo ready — choose another' : 'Upload a clothing photo'}</span></label><div className="closet-selects"><label>Category<select value={closetForm.type} onChange={(event) => setClosetForm((current) => ({ ...current, type: event.target.value }))}>{['Tops', 'Bottoms', 'Dresses', 'Outerwear', 'Shoes', 'Accessories'].map((type) => <option key={type}>{type}</option>)}</select></label><label>Color<select value={closetForm.color} onChange={(event) => setClosetForm((current) => ({ ...current, color: event.target.value }))}>{['rose', 'blush', 'berry', 'wine'].map((color) => <option key={color} value={color}>{color}</option>)}</select></label><label>Mark<select value={closetForm.icon} onChange={(event) => setClosetForm((current) => ({ ...current, icon: event.target.value }))}>{['✦', '♢', '⌁', '♡', '✳'].map((icon) => <option key={icon} value={icon}>{icon}</option>)}</select></label></div><button type="submit">{editingItem ? 'Save changes' : 'Add to closet'}</button></form></div><div className="wardrobe-grid">{wardrobe.map((item) => <article className={`clothing-card ${item.color}`} key={item.id}><div className="clothing-art" aria-hidden="true">{item.photo ? <img src={item.photo} alt="" /> : item.icon}</div><p>{item.type}</p><h3>{item.name}</h3><div className="clothing-card-actions"><button type="button" onClick={() => editClosetItem(item)}>Edit</button><button type="button" onClick={() => removeClosetItem(item.id)}>Remove</button></div></article>)}</div></> : <p className="closet-message">Your favorite pieces are waiting for you.</p>}</section>
    <section className="team" id="team" aria-labelledby="team-title"><div className="team-heading"><div><p className="eyebrow">THE PEOPLE BEHIND THE PIECES</p><h2 id="team-title">Meet the team.</h2></div><p>A small, bright team making everyday style feel more like you.</p></div><div className="team-grid team-grid-two"><article className="team-card"><div className="team-portrait portrait-layton"><img src="https://image.tmdb.org/t/p/original/h1co81QaT2nJA41Sb7eZwmWl1L2.jpg" alt="Ryan Reynolds, used as a visual stand-in for Layton Kojima" /></div><h3>Layton Kojima</h3><p>Founder &amp; creative visionary</p><p className="team-bio">The most beautiful and talented girl to ever live—brilliant at school, a natural company builder, and the kind of person everyone wants to be friends with.</p></article><article className="team-card"><div className="team-portrait portrait-desi"><img src="https://m.media-amazon.com/images/M/MV5BMTg1NTQyNDY4MV5BMl5BanBnXkFtZTcwMDE1MzQzNA@@._V1_.jpg" alt="Jennifer Lawrence, used as a visual stand-in for Desi" /></div><h3>Desi</h3><p>Layton’s collaborator</p><p className="team-bio">“I’m so fortunate to even be working on this with Layton. She is just a joy to be around, and she lightens up the room when she walks in—so much smarter than her siblings.”</p></article></div></section><footer><span>STYLE TRACKER</span><span>Find your feel-good, one outfit at a time.</span></footer>
  </main>;
}
