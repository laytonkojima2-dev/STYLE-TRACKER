import React, { useState } from 'react';

const initialMonth = new Date(2026, 8, 1);
const dateKey = (year, month, day) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
const monthName = (date) => date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

const initialWardrobe = [
  { name: 'Rose knit cardigan', type: 'Tops', color: 'rose', icon: '♢' },
  { name: 'Soft pink blouse', type: 'Tops', color: 'blush', icon: '✦' },
  { name: 'Everyday denim', type: 'Bottoms', color: 'berry', icon: '⌁' },
  { name: 'Cherry mini bag', type: 'Accessories', color: 'wine', icon: '♡' },
];

export default function App() {
  const [visibleMonth, setVisibleMonth] = useState(initialMonth);
  const [selectedDate, setSelectedDate] = useState(new Date(2026, 8, 14));
  const [eventName, setEventName] = useState('');
  const [events, setEvents] = useState({
    '2026-09-08': { name: 'Coffee date', clothes: [] },
    '2026-09-14': { name: 'Gallery opening', clothes: ['Rose knit cardigan', 'Cherry mini bag'] },
    '2026-09-22': { name: 'Dinner with Maya', clothes: [] },
  });
  const [showCloset, setShowCloset] = useState(false);
  const [wardrobe, setWardrobe] = useState(initialWardrobe);
  const [closetForm, setClosetForm] = useState({ name: '', type: 'Tops', color: 'rose', icon: '✦' });
  const [editingItem, setEditingItem] = useState(null);
  const [isEditingEvent, setIsEditingEvent] = useState(false);
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const selectedKey = dateKey(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();
  const calendarDays = Array.from({ length: firstWeekday + daysInMonth }, (_, index) => index < firstWeekday ? null : index - firstWeekday + 1);
  function changeMonth(amount) {
    const next = new Date(year, month + amount, 1);
    setVisibleMonth(next);
    setSelectedDate(new Date(next.getFullYear(), next.getMonth(), 1));
  }
  const selectedEvent = events[selectedKey];
  function selectDay(day) { setSelectedDate(new Date(year, month, day)); setIsEditingEvent(false); setEventName(''); }
  function addEvent(event) {
    event.preventDefault();
    if (!eventName.trim()) return;
    setEvents((current) => ({ ...current, [selectedKey]: { name: eventName.trim(), clothes: current[selectedKey]?.clothes || [] } }));
    setEventName('');
    setIsEditingEvent(false);
  }
  function startEditingEvent() { setEventName(selectedEvent.name); setIsEditingEvent(true); }
  function cancelEditingEvent() { setEventName(''); setIsEditingEvent(false); }
  function deleteEvent() { setEvents(({ [selectedKey]: removed, ...remaining }) => remaining); }
  function toggleEventClothing(itemName) {
    setEvents((current) => {
      const event = current[selectedKey];
      if (!event) return current;
      const isIncluded = event.clothes.includes(itemName);
      return { ...current, [selectedKey]: { ...event, clothes: isIncluded ? event.clothes.filter((name) => name !== itemName) : [...event.clothes, itemName] } };
    });
  }
  function resetClosetForm() { setClosetForm({ name: '', type: 'Tops', color: 'rose', icon: '✦' }); setEditingItem(null); }
  function saveClosetItem(event) {
    event.preventDefault();
    const name = closetForm.name.trim();
    if (!name) return;
    if (editingItem) {
      if (name !== editingItem && wardrobe.some((item) => item.name.toLowerCase() === name.toLowerCase())) return;
      setWardrobe((current) => current.map((item) => item.name === editingItem ? { ...closetForm, name } : item));
      if (editingItem !== name) setEvents((current) => Object.fromEntries(Object.entries(current).map(([key, item]) => [key, { ...item, clothes: item.clothes.map((piece) => piece === editingItem ? name : piece) }])));
    } else if (!wardrobe.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
      setWardrobe((current) => [...current, { ...closetForm, name }]);
    }
    resetClosetForm();
  }
  function editClosetItem(item) { setClosetForm({ ...item }); setEditingItem(item.name); }
  function removeClosetItem(name) {
    setWardrobe((current) => current.filter((item) => item.name !== name));
    setEvents((current) => Object.fromEntries(Object.entries(current).map(([key, item]) => [key, { ...item, clothes: item.clothes.filter((piece) => piece !== name) }])));
    if (editingItem === name) resetClosetForm();
  }
  function openCloset() { setShowCloset(true); requestAnimationFrame(() => document.getElementById('closet')?.scrollIntoView({ behavior: 'smooth' })); }
  return <main className="page-shell">
    <nav className="topbar" aria-label="Main navigation"><a className="brand" href="#home" aria-label="Style Tracker home"><span className="brand-mark">S</span><span>style<span className="brand-light">tracker</span></span></a><button className="closet-link" type="button" onClick={openCloset}>Go to my closet <span aria-hidden="true">↗</span></button></nav>
    <section className="hero" id="home"><div className="hero-copy"><p className="eyebrow"><span className="sparkle">✳</span> YOUR STYLE, IN GOOD COMPANY</p><h1>Welcome to<br /><em>Style Tracker.</em></h1><p className="intro">A little space to keep track of what you wear, find what feels right, and make getting dressed the easiest part of your day.</p><button className="start-button" type="button" onClick={() => document.getElementById('planner')?.scrollIntoView({ behavior: 'smooth' })}>Let’s get started <span aria-hidden="true">↓</span></button><div className="note"><span className="note-star">✳</span><span>Made for real life, and all the little<br />moments that make it yours.</span></div></div>
      <div className="hero-art" aria-label="Illustration of a thoughtfully styled outfit"><div className="sun" /><div className="art-label label-one">the everyday edit <span>✳</span></div><div className="hanger hanger-one" /><div className="hanger hanger-two" /><div className="coat"><div className="coat-collar left" /><div className="coat-collar right" /><div className="coat-seam" /><div className="coat-button one" /><div className="coat-button two" /></div><div className="scarf" /><div className="art-label label-two">wear what feels good</div><div className="art-stamp">ST<br /><span>✳</span><br />YLE</div></div></section>
    <section className="planner" id="planner" aria-labelledby="planner-title"><div className="planner-heading"><div><p className="eyebrow">YOUR STYLE DIARY</p><h2 id="planner-title">Plan your month</h2></div><p>Choose a day, add what’s on, and make getting dressed feel easy.</p></div><div className="planner-grid"><div className="calendar-card"><div className="month-row"><button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month">←</button><h3 aria-live="polite">{monthName(visibleMonth)}</h3><button type="button" onClick={() => changeMonth(1)} aria-label="Next month">→</button></div><div className="weekdays">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}</div><div className="days">{calendarDays.map((day, index) => day ? <button key={day} type="button" onClick={() => selectDay(day)} className={`day ${selectedKey === dateKey(year, month, day) ? 'selected' : ''} ${events[dateKey(year, month, day)] ? 'has-event' : ''}`}><span>{day}</span>{events[dateKey(year, month, day)] && <i />}</button> : <span className="day-empty" aria-hidden="true" key={`blank-${index}`} />)}</div></div><aside className="event-card"><p className="eyebrow">{selectedDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }).toUpperCase()}</p><h3>{selectedEvent?.name || 'A lovely blank page'}</h3><p className="event-copy">{selectedEvent ? 'Pick the pieces you want to wear, or change your mind anytime.' : 'Add an event and let your future outfit planning begin.'}</p>{selectedEvent ? <><div className="event-actions"><button className="link-button" type="button" onClick={startEditingEvent}>Edit event</button><button className="delete-event" type="button" onClick={deleteEvent}>Delete event</button></div><section className="event-clothes" aria-labelledby="event-clothes-title"><div className="event-clothes-heading"><h4 id="event-clothes-title">Planned outfit</h4><span>{selectedEvent.clothes.length} piece{selectedEvent.clothes.length === 1 ? '' : 's'}</span></div><p>Tap a piece to add it to this event or remove it from the outfit.</p><div className="clothing-picker">{wardrobe.map((item) => { const included = selectedEvent.clothes.includes(item.name); return <button key={item.name} type="button" onClick={() => toggleEventClothing(item.name)} className={`clothing-choice ${included ? 'included' : ''}`} aria-pressed={included}><span className={`choice-icon ${item.color}`} aria-hidden="true">{item.icon}</span><span>{item.name}</span><b>{included ? 'Remove' : 'Add'}</b></button>; })}</div></section>{isEditingEvent ? <form onSubmit={addEvent}><label htmlFor="event-name">Rename event</label><div><input id="event-name" value={eventName} onChange={(event) => setEventName(event.target.value)} /><button type="submit">Save</button></div><button className="cancel-button" type="button" onClick={cancelEditingEvent}>Cancel</button></form> : null}</> : <form onSubmit={addEvent}><label htmlFor="event-name">What’s happening?</label><div><input id="event-name" value={eventName} onChange={(event) => setEventName(event.target.value)} placeholder="e.g. Birthday brunch" /><button type="submit">Add event</button></div></form>}</aside></div></section>
    <section className={`closet ${showCloset ? 'closet-open' : ''}`} id="closet" aria-labelledby="closet-title"><div className="closet-heading"><div><p className="eyebrow">MY WARDROBE</p><h2 id="closet-title">Your closet, all in one place.</h2></div>{!showCloset && <button type="button" className="text-button" onClick={openCloset}>Open closet</button>}</div>{showCloset ? <><div className="closet-manager"><form className="closet-form" onSubmit={saveClosetItem}><div className="closet-form-title"><h3>{editingItem ? 'Update a piece' : 'Add a piece'}</h3>{editingItem && <button type="button" className="cancel-button" onClick={resetClosetForm}>Cancel</button>}</div><label htmlFor="clothing-name">Piece name</label><input id="clothing-name" value={closetForm.name} onChange={(event) => setClosetForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Linen blazer" /><div className="closet-selects"><label>Category<select value={closetForm.type} onChange={(event) => setClosetForm((current) => ({ ...current, type: event.target.value }))}>{['Tops', 'Bottoms', 'Dresses', 'Outerwear', 'Shoes', 'Accessories'].map((type) => <option key={type}>{type}</option>)}</select></label><label>Color<select value={closetForm.color} onChange={(event) => setClosetForm((current) => ({ ...current, color: event.target.value }))}>{['rose', 'blush', 'berry', 'wine'].map((color) => <option key={color} value={color}>{color}</option>)}</select></label><label>Mark<select value={closetForm.icon} onChange={(event) => setClosetForm((current) => ({ ...current, icon: event.target.value }))}>{['✦', '♢', '⌁', '♡', '✳'].map((icon) => <option key={icon} value={icon}>{icon}</option>)}</select></label></div><button type="submit">{editingItem ? 'Save changes' : 'Add to closet'}</button></form></div><div className="wardrobe-grid">{wardrobe.map((item) => <article className={`clothing-card ${item.color}`} key={item.name}><div className="clothing-art" aria-hidden="true">{item.icon}</div><p>{item.type}</p><h3>{item.name}</h3><div className="clothing-card-actions"><button type="button" onClick={() => editClosetItem(item)}>Edit</button><button type="button" onClick={() => removeClosetItem(item.name)}>Remove</button></div></article>)}</div></> : <p className="closet-message">Your favorite pieces are waiting for you.</p>}</section><footer><span>STYLE TRACKER</span><span>Find your feel-good, one outfit at a time.</span></footer>
  </main>;
}
