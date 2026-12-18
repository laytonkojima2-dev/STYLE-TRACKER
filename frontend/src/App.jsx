import React, { useEffect, useRef, useState } from 'react';
import { clothingType, clothingTypes, groupClothing, typeForName } from './clothingTypes';

const dateKey = (year, month, day) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
const monthName = (date) => date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

const API_URL = import.meta.env.VITE_API_URL || '/api';
const pages = [
  { id: 'home', label: 'Home' },
  { id: 'planner', label: 'Planner' },
  { id: 'closet', label: 'My Closet' },
  { id: 'team', label: 'Meet the Team' },
];

function pageFromHash() {
  return pages.find((page) => `#${page.id}` === window.location.hash) ?? pages[0];
}

function SiteHeader({ activePage }) {
  return <header className="topbar">
    <a className="brand" href="#home" aria-label="Style Tracker home">
      <span className="brand-mark">S</span><span>style<span className="brand-light">tracker</span></span>
    </a>
    <nav aria-label="Main navigation">
      <ul className="navigation-links">
        {pages.map((page) => <li key={page.id}>
          <a href={`#${page.id}`} aria-current={page === activePage ? 'page' : undefined}>{page.label}</a>
        </li>)}
      </ul>
    </nav>
  </header>;
}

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

const plannerEvent = ({ clothing_item_ids, ...event }) => ({ ...event, clothes: clothing_item_ids });
const occursOn = (event, day) => event.date === day || (event.google && event.date < day && day < event.google.end_date);

function eventTime(event) {
  return event.google?.starts_at ? new Date(event.google.starts_at).toLocaleTimeString([], {
    hour: 'numeric', minute: '2-digit',
  }) : '';
}

function GoogleCalendarControls({ calendar, message, syncing, needsConsent, onSync, onDisconnect }) {
  if (!calendar && !message) return null;
  return <div className="google-calendar">
    <div className="google-calendar-actions">
      <strong>Google Calendar</strong>
      {calendar?.connected && !needsConsent && <button className="text-button" type="button" disabled={syncing} onClick={onSync}>
        {syncing ? 'Syncing…' : 'Sync now'}
      </button>}
      {calendar?.configured && (!calendar.connected || needsConsent) && <a className="text-button" href={`${API_URL}/google-calendar/connect`}>
        {needsConsent ? 'Reconnect' : 'Connect Google Calendar'}
      </a>}
      {calendar?.connected && <button className="link-button" type="button" disabled={syncing} onClick={onDisconnect}>Disconnect</button>}
    </div>
    <p role="status">{message || (calendar?.connected
      ? 'Outfits appear on your Style Tracker Outfits calendar.'
      : calendar?.configured ? '' : 'Google Calendar setup is required on the backend.')}</p>
  </div>;
}

function StyleDataStatus({ error, onRetry }) {
  if (!error) return <p className="style-data-status" role="status">Loading your saved style data…</p>;

  return <div className="style-data-status">
    <p role="alert">{error}</p>
    <button className="text-button" type="button" onClick={onRetry}>Retry</button>
  </div>;
}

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

function PlannedOutfit({ event, wardrobe, onToggle, onApply, saving, repeatItemId }) {
  const [pickerMode, setPickerMode] = useState('closed');
  const [search, setSearch] = useState('');
  const searchInput = useRef(null);
  const showMore = pickerMode !== 'closed';
  const selectedIds = new Set(event.clothes);
  const selectedItems = wardrobe.filter((item) => selectedIds.has(item.id));
  const remainingItems = wardrobe.filter((item) => !selectedIds.has(item.id));
  const searchTerms = search.trim().toLowerCase().split(/\s+/);
  const matchingItems = remainingItems.filter((item) => {
    const searchableText = `${item.name} ${clothingType(item)} ${item.type} ${item.color}`.toLowerCase();
    return searchTerms.every((term) => searchableText.includes(term));
  });

  function togglePicker() {
    setPickerMode(showMore ? 'closed' : 'browse');
    setSearch('');
  }

  function openSearch() {
    setPickerMode('search');
    searchInput.current?.focus();
  }

  return <section className="event-clothes" aria-labelledby="event-clothes-title">
    <div className="event-clothes-heading">
      <h4 id="event-clothes-title">Planned outfit</h4>
      <span>{selectedItems.length} piece{selectedItems.length === 1 ? '' : 's'}</span>
    </div>
    <p>Each piece can be planned for one day per Sunday–Saturday week.</p>
    {selectedItems.length > 0 ? <ul className="selected-outfit">
      {selectedItems.map((item) => <li className="selected-outfit-piece" key={item.id}>
        <div className={`selected-outfit-photo ${item.color}`} aria-hidden="true">
          {item.photo ? <img src={item.photo} alt="" /> : item.icon}
        </div>
        <p>{item.name}</p>
        <button className="link-button" type="button" aria-label={`Remove ${item.name}`} disabled={saving} onClick={() => onToggle(item.id)}>
          Remove
        </button>
      </li>)}
    </ul> : <p>{wardrobe.length ? 'No pieces selected yet.' : 'Add pieces to your closet first.'}</p>}

    {(remainingItems.length > 0 || showMore) && <>
      <div className="outfit-picker-actions">
        <button className="text-button" type="button" aria-expanded={showMore} aria-controls="outfit-clothing-picker" onClick={togglePicker}>
          {showMore ? 'Show less' : 'Show more'}
        </button>
        <button className="text-button outfit-search-button" type="button" onClick={openSearch}>
          Search
        </button>
      </div>
      <div id="outfit-clothing-picker" hidden={!showMore}>
        {pickerMode === 'search' && <div className="outfit-search">
          <label htmlFor="outfit-search-input">Search closet pieces</label>
          <input id="outfit-search-input" ref={searchInput} type="search" value={search} placeholder="Name, category, or color" onChange={(event) => setSearch(event.target.value)} autoFocus />
        </div>}
        {showMore && (matchingItems.length ? groupClothing(matchingItems).map(({ label, items }) => <section className="picker-group" key={label} aria-label={label}>
          <h5>{label}</h5>
          <ul className="clothing-picker">
          {items.map((item) => <li key={item.id}>
            {repeatItemId === item.id && <p className="repeat-alert" role="alert">Once was enough! Wait to wear it again next week ✨</p>}
            <button className="clothing-choice" type="button" aria-label={`Add ${item.name}`} disabled={saving} onClick={() => onToggle(item.id)}>
              <span className={`choice-icon ${item.color}`} aria-hidden="true">
                {item.photo ? <img src={item.photo} alt="" loading="lazy" /> : item.icon}
              </span>
              <span>{item.name}</span>
              <b>Add</b>
            </button>
          </li>)}
          </ul>
        </section>) : <p className="outfit-picker-empty" role="status">
          {remainingItems.length ? 'No pieces match your search.' : 'All closet pieces are in this outfit.'}
        </p>)}
      </div>
    </>}
    <OutfitSuggestion key={event.name} eventId={event.id} wardrobe={wardrobe} onApply={onApply} saving={saving} />
  </section>;
}

export default function App() {
  const [activePage, setActivePage] = useState(pageFromHash);
  const content = useRef(null);
  const previousPage = useRef(activePage);
  const [visibleMonth, setVisibleMonth] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [eventName, setEventName] = useState('');
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [addingEvent, setAddingEvent] = useState(false);
  const [googleCalendar, setGoogleCalendar] = useState(null);
  const [googleMessage, setGoogleMessage] = useState('');
  const [googleSyncing, setGoogleSyncing] = useState(false);
  const [googleNeedsConsent, setGoogleNeedsConsent] = useState(false);
  const [syncAttempt, setSyncAttempt] = useState(0);
  const syncInProgress = useRef(Promise.resolve());
  const [wardrobe, setWardrobe] = useState([]);
  const [closetForm, setClosetForm] = useState({ name: '', type: '', color: 'rose', icon: '✦' });
  const [clothingPhoto, setClothingPhoto] = useState('');
  const [editingItem, setEditingItem] = useState(null);
  const [isEditingEvent, setIsEditingEvent] = useState(false);
  const [error, setError] = useState('');
  const [closetError, setClosetError] = useState('');
  const [dataLoaded, setDataLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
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
    resetEventForm();
    setSelectedEventId(null);
    setVisibleMonth(next);
    setSelectedDate(new Date(next.getFullYear(), next.getMonth(), 1));
  }
  const selectedEvents = events.filter((event) => occursOn(event, selectedKey));
  const selectedEvent = addingEvent ? undefined : selectedEvents.find((event) => event.id === selectedEventId) ?? selectedEvents[0];
  useEffect(() => {
    function syncPage() { setActivePage(pageFromHash()); }
    window.addEventListener('hashchange', syncPage);
    return () => window.removeEventListener('hashchange', syncPage);
  }, []);
  useEffect(() => {
    if (activePage === previousPage.current) return;

    previousPage.current = activePage;
    window.scrollTo({ top: 0, behavior: 'instant' });
    content.current?.focus({ preventScroll: true });
  }, [activePage]);
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const retryDelays = [1000, 2000, 4000, 8000, 16000];
    let retryTimer;

    async function loadStyleData(retries = 0) {
      try {
        const [items, savedEvents] = await Promise.all([api('/clothing-items', options), api('/events', options)]);
        if (controller.signal.aborted) return;

        setWardrobe(items);
        setEvents(savedEvents.map(plannerEvent));
        setLoadError('');
        setDataLoaded(true);
      } catch (requestError) {
        if (controller.signal.aborted) return;

        const canRetry = requestError instanceof TypeError || requestError.status >= 500;
        setLoadError(canRetry ? 'Can’t connect to Style Tracker right now.' : 'Couldn’t load your saved style data.');
        if (canRetry && retries < retryDelays.length) {
          retryTimer = setTimeout(() => loadStyleData(retries + 1), retryDelays[retries]);
        }
      }
    }

    setLoadError('');
    loadStyleData();
    return () => {
      controller.abort();
      clearTimeout(retryTimer);
    };
  }, [loadAttempt]);

  useEffect(() => {
    if (!dataLoaded) return;
    const controller = new AbortController();
    api('/google-calendar', { signal: controller.signal }).then(setGoogleCalendar).catch(() => {
      if (!controller.signal.aborted) setGoogleMessage('Couldn’t check the Google Calendar connection.');
    });
    const url = new URL(window.location.href);
    if (url.searchParams.get('google') === 'error') setGoogleMessage('Google Calendar connection was interrupted. Try connecting again.');
    if (url.searchParams.has('google')) {
      url.searchParams.delete('google');
      window.history.replaceState(null, '', url);
    }
    return () => controller.abort();
  }, [dataLoaded]);

  useEffect(() => {
    if (activePage.id !== 'planner' || !googleCalendar?.connected || googleNeedsConsent) return;
    let cancelled = false;
    function syncCalendar() {
      const queued = syncInProgress.current.then(async () => {
        if (cancelled) return;
        setGoogleSyncing(true);
        try {
          const result = await api('/google-calendar/sync', {
            method: 'POST',
            body: JSON.stringify({
              month: dateKey(year, month, 1),
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            }),
          });
          if (cancelled) return;
          const imported = result.events.filter((event) => event.google).map(plannerEvent);
          setEvents((current) => [...current.filter((event) => !event.google), ...imported]);
          setGoogleMessage(result.warning || '');
        } catch (syncError) {
          if (cancelled) return;
          setGoogleNeedsConsent(syncError.status === 401);
          setGoogleMessage(syncError.message);
        } finally {
          setGoogleSyncing(false);
        }
      });
      syncInProgress.current = queued;
    }

    syncCalendar();
    const timer = setInterval(syncCalendar, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activePage.id, googleCalendar, googleNeedsConsent, year, month, syncAttempt]);

  function requestGoogleSync() {
    setSyncAttempt((attempt) => attempt + 1);
  }

  async function disconnectGoogle() {
    try {
      await api('/google-calendar', { method: 'DELETE' });
      setGoogleCalendar((calendar) => ({ ...calendar, connected: false }));
      setGoogleNeedsConsent(false);
      setGoogleMessage('');
      setEvents((current) => current.filter((event) => !event.google));
    } catch (disconnectError) {
      setGoogleMessage(disconnectError.message);
    }
  }

  const dataStatus = <StyleDataStatus error={loadError} onRetry={() => setLoadAttempt((attempt) => attempt + 1)} />;

  function resetEventForm() {
    setIsEditingEvent(false);
    setAddingEvent(false);
    setEventName('');
    setError('');
    setRepeatItemId(null);
  }

  function selectDay(day) {
    setSelectedDate(new Date(year, month, day));
    setSelectedEventId(null);
    resetEventForm();
  }

  function savePlannerEvent(saved) {
    setEvents((current) => current.some((event) => event.id === saved.id)
      ? current.map((event) => event.id === saved.id ? plannerEvent(saved) : event)
      : [...current, plannerEvent(saved)]);
    requestGoogleSync();
  }

  async function addEvent(event) {
    event.preventDefault();
    if (!eventName.trim()) return;
    const editing = isEditingEvent && selectedEvent;
    try {
      setError('');
      const saved = await api(editing ? `/events/${editing.id}` : '/events', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify({ title: eventName.trim(), event_date: selectedKey }),
      });
      savePlannerEvent(saved);
      setSelectedEventId(saved.id);
      resetEventForm();
    } catch (saveError) { setError(saveError.message); }
  }

  function startEditingEvent() { setEventName(selectedEvent.name); setIsEditingEvent(true); }

  async function deleteEvent() {
    try {
      await api(`/events/${selectedEvent.id}`, { method: 'DELETE' });
      setEvents((current) => current.filter((event) => event.id !== selectedEvent.id));
      resetEventForm();
      requestGoogleSync();
    } catch (deleteError) { setError(deleteError.message); }
  }

  async function saveEventOutfit(clothes) {
    setError('');
    setRepeatItemId(null);
    setSavingOutfit(true);
    try {
      const saved = await api(`/events/${selectedEvent.id}/outfit`, {
        method: 'PUT', body: JSON.stringify({ clothing_item_ids: clothes }),
      });
      savePlannerEvent(saved);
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
  function resetClosetForm() { setClosetForm({ name: '', type: '', color: 'rose', icon: '✦' }); setClothingPhoto(''); setEditingItem(null); }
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
    const label = closetForm.type || typeForName(name);
    const { category } = clothingTypes.find((type) => type.label === label);
    const payload = { name, category, clothing_type: closetForm.type || null, color: closetForm.color, icon: closetForm.icon, image_path: clothingPhoto || null };
    setClosetError('');
    try {
      const saved = editingItem
        ? await api(`/clothing-items/${editingItem}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await api('/clothing-items', { method: 'POST', body: JSON.stringify(payload) });
      setWardrobe((current) => editingItem ? current.map((item) => item.id === editingItem ? saved : item) : [...current, saved]);
      resetClosetForm();
      requestGoogleSync();
    } catch (saveError) { setClosetError(saveError.message); }
  }
  function editClosetItem(item) { setClosetForm({ name: item.name, type: clothingType(item), color: item.color, icon: item.icon }); setClothingPhoto(item.photo || ''); setEditingItem(item.id); }
  async function removeClosetItem(id) {
    const item = wardrobe.find((entry) => entry.id === id);
    if (!item) return;
    setClosetError('');
    try {
      await api(`/clothing-items/${item.id}`, { method: 'DELETE' });
      setWardrobe((current) => current.filter((entry) => entry.id !== item.id));
      setEvents((current) => current.map((event) => ({ ...event, clothes: event.clothes.filter((entry) => entry !== item.id) })));
      requestGoogleSync();
      if (editingItem === item.id) resetClosetForm();
    } catch (deleteError) { setClosetError(deleteError.message); }
  }
  return <div className="page-shell">
    <SiteHeader activePage={activePage} />
    <main className="page-content" ref={content} tabIndex={-1} aria-label={activePage.label}>
      {activePage.id === 'home' && <section className="hero"><div className="hero-copy"><p className="eyebrow"><span className="sparkle">✳</span> YOUR STYLE, IN GOOD COMPANY</p><h1>Welcome to<br /><em>Style Tracker.</em></h1><p className="intro">A little space to keep track of what you wear, find what feels right, and make getting dressed the easiest part of your day.</p><a className="start-button" href="#planner">Let’s get started <span aria-hidden="true">→</span></a><div className="note"><span className="note-star">✳</span><span>Made for real life, and all the little<br />moments that make it yours.</span></div></div>
        <div className="hero-art" aria-label="Illustration of a thoughtfully styled outfit"><div className="sun" /><div className="art-label label-one">the everyday edit <span>✳</span></div><div className="hanger hanger-one" /><div className="hanger hanger-two" /><div className="coat"><div className="coat-collar left" /><div className="coat-collar right" /><div className="coat-seam" /><div className="coat-button one" /><div className="coat-button two" /></div><div className="scarf" /><div className="art-label label-two">wear what feels good</div><div className="art-stamp">ST<br /><span>✳</span><br />YLE</div></div></section>}
      {activePage.id === 'planner' && <section className="planner" aria-labelledby="planner-title">
        <div className="planner-heading">
          <div><p className="eyebrow">YOUR STYLE DIARY</p><h2 id="planner-title">Plan your month</h2></div>
          <p>Choose a day, add what’s on, and make getting dressed feel easy.</p>
        </div>
        <GoogleCalendarControls calendar={googleCalendar} message={googleMessage} syncing={googleSyncing}
          needsConsent={googleNeedsConsent} onSync={requestGoogleSync} onDisconnect={disconnectGoogle} />
        {dataLoaded ? <div className="planner-grid">
          <div className="calendar-card">
            <div className="month-row">
              <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month">←</button>
              <h3 aria-live="polite">{monthName(visibleMonth)}</h3>
              <button type="button" onClick={() => changeMonth(1)} aria-label="Next month">→</button>
            </div>
            <div className="weekdays">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => <span key={index}>{day}</span>)}</div>
            <div className="days">{calendarDays.map((day, index) => {
              if (!day) return <span className="day-empty" aria-hidden="true" key={`blank-${index}`} />;
              const key = dateKey(year, month, day);
              const count = events.filter((event) => occursOn(event, key)).length;
              return <button key={day} type="button" onClick={() => selectDay(day)}
                className={`day ${selectedKey === key ? 'selected' : ''}`} aria-pressed={selectedKey === key}
                aria-label={count ? `${day}, ${count} ${count === 1 ? 'event' : 'events'}` : undefined}>
                <span>{day}</span>{count > 0 && <i />}
              </button>;
            })}</div>
          </div>
          <aside className="event-card">
            {error && <p className="planner-alert" role="alert">{error}</p>}
            <p className="eyebrow">{selectedDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }).toUpperCase()}</p>
            {selectedEvents.length > 1 && !addingEvent && <label className="planner-event-picker">
              Events on this day
              <select value={selectedEvent?.id || ''} onChange={(event) => {
                setSelectedEventId(event.target.value);
                resetEventForm();
              }}>
                {selectedEvents.map((event) => <option key={event.id} value={event.id}>{[eventTime(event), event.name].filter(Boolean).join(' · ')}</option>)}
              </select>
            </label>}
            <h3>{selectedEvent?.name || (addingEvent ? 'New event' : 'A lovely blank page')}</h3>
            {selectedEvent && <>
              <p className="event-copy">{selectedEvent.google ? [eventTime(selectedEvent), 'Google Calendar'].filter(Boolean).join(' · ') : 'Pick the pieces you want to wear, or change your mind anytime.'}</p>
              <div className="event-actions">
                {selectedEvent.google ? (selectedEvent.google.event_url &&
                  <a className="link-button" href={selectedEvent.google.event_url} target="_blank" rel="noreferrer">Open in Google Calendar</a>
                ) : <>
                  <button className="link-button" type="button" onClick={startEditingEvent}>Edit event</button>
                  <button className="delete-event" type="button" disabled={savingOutfit} onClick={deleteEvent}>Delete event</button>
                </>}
                <button className="link-button" type="button" onClick={() => { resetEventForm(); setAddingEvent(true); }}>Add another event</button>
              </div>
              <PlannedOutfit key={selectedEvent.id} event={selectedEvent} wardrobe={wardrobe} onToggle={toggleEventClothing}
                onApply={saveEventOutfit} saving={savingOutfit} repeatItemId={repeatItemId} />
            </>}
            {(!selectedEvent || isEditingEvent) && <form onSubmit={addEvent}>
              <label htmlFor="event-name">{isEditingEvent ? 'Rename event' : 'What’s happening?'}</label>
              <div>
                <input id="event-name" value={eventName} onChange={(event) => setEventName(event.target.value)}
                  placeholder={isEditingEvent ? undefined : 'e.g. Birthday brunch'} />
                <button type="submit">{isEditingEvent ? 'Save' : 'Add event'}</button>
              </div>
              {(addingEvent || isEditingEvent) && <button className="cancel-button" type="button" onClick={resetEventForm}>Cancel</button>}
            </form>}
          </aside>
        </div> : dataStatus}
      </section>}
      {activePage.id === 'closet' && <section className="closet" aria-labelledby="closet-title"><div className="closet-heading"><div><p className="eyebrow">MY WARDROBE</p><h2 id="closet-title">Your closet, all in one place.</h2></div></div>
        {dataLoaded ? <>
          {closetError && <p className="planner-alert" role="alert">{closetError}</p>}
        <div className="closet-manager"><form className="closet-form" onSubmit={saveClosetItem}><div className="closet-form-title"><h3>{editingItem ? 'Update a piece' : 'Add a piece'}</h3>{editingItem && <button type="button" className="cancel-button" onClick={resetClosetForm}>Cancel</button>}</div><label htmlFor="clothing-name">Piece name</label><input id="clothing-name" value={closetForm.name} onChange={(event) => setClosetForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Linen blazer" /><label className="photo-upload" htmlFor="clothing-photo"><input id="clothing-photo" type="file" accept="image/*" onChange={handlePhotoUpload} /><span>{clothingPhoto ? 'Photo ready — choose another' : 'Upload a clothing photo'}</span></label><div className="closet-selects"><label>Clothing type<select value={closetForm.type} onChange={(event) => setClosetForm((current) => ({ ...current, type: event.target.value }))}>
            <option value="">Automatic</option>
            {clothingTypes.map(({ label }) => <option key={label}>{label}</option>)}
          </select></label><label>Color<select value={closetForm.color} onChange={(event) => setClosetForm((current) => ({ ...current, color: event.target.value }))}>{['rose', 'blush', 'berry', 'wine'].map((color) => <option key={color} value={color}>{color}</option>)}</select></label><label>Mark<select value={closetForm.icon} onChange={(event) => setClosetForm((current) => ({ ...current, icon: event.target.value }))}>{['✦', '♢', '⌁', '♡', '✳'].map((icon) => <option key={icon} value={icon}>{icon}</option>)}</select></label></div><button type="submit">{editingItem ? 'Save changes' : 'Add to closet'}</button></form></div>
        <div className="wardrobe-groups">
          {groupClothing(wardrobe).map(({ label, items }) => <section className="wardrobe-group" key={label} aria-label={label}>
            <h3>{label}</h3>
            <div className="wardrobe-grid">
              {items.map((item) => <article className={`clothing-card ${item.color}`} key={item.id}>
                <div className="clothing-art" aria-hidden="true">{item.photo ? <img src={item.photo} alt="" /> : item.icon}</div>
                <h4>{item.name}</h4>
                <div className="clothing-card-actions">
                  <button type="button" onClick={() => editClosetItem(item)}>Edit</button>
                  <button type="button" onClick={() => removeClosetItem(item.id)}>Remove</button>
                </div>
              </article>)}
            </div>
          </section>)}
        </div></> : dataStatus}</section>}
      {activePage.id === 'team' && <section className="team" aria-labelledby="team-title"><div className="team-heading"><div><p className="eyebrow">THE PEOPLE BEHIND THE PIECES</p><h2 id="team-title">Meet the team.</h2></div><p>A small, bright team making everyday style feel more like you.</p></div><div className="team-grid team-grid-two"><article className="team-card"><div className="team-portrait portrait-layton"><img src="https://image.tmdb.org/t/p/original/h1co81QaT2nJA41Sb7eZwmWl1L2.jpg" alt="Ryan Reynolds, used as a visual stand-in for Layton Kojima" /></div><h3>Layton Kojima</h3><p>Founder &amp; creative visionary</p><p className="team-bio">The most beautiful and talented girl to ever live—brilliant at school, a natural company builder, and the kind of person everyone wants to be friends with.</p></article><article className="team-card"><div className="team-portrait portrait-desi"><img src="https://m.media-amazon.com/images/M/MV5BMTg1NTQyNDY4MV5BMl5BanBnXkFtZTcwMDE1MzQzNA@@._V1_.jpg" alt="Jennifer Lawrence, used as a visual stand-in for Desi" /></div><h3>Desi</h3><p>Layton’s collaborator</p><p className="team-bio">“I’m so fortunate to even be working on this with Layton. She is just a joy to be around, and she lightens up the room when she walks in—so much smarter than her siblings.”</p></article></div></section>}
    </main>
    <footer><span>STYLE TRACKER</span><span>Find your feel-good, one outfit at a time.</span></footer>
  </div>;
}
