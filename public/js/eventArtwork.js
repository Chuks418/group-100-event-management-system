export function getEventArtwork(title) {
  const normalizedTitle = String(title || '').toLowerCase();

  if (/\b(health|wellness|fitness|medical|yoga|workout)\b/.test(normalizedTitle)) {
    return '/images/event-wellness.svg';
  }

  if (/\b(creative|music|art|arts|festival|concert|theatre|dance|film)\b/.test(normalizedTitle)) {
    return '/images/event-arts.svg';
  }

  if (/\b(tech|digital|innovation|software|startup|data|database|coding|developer|conference|workshop)\b/.test(normalizedTitle)) {
    return '/images/event-tech.svg';
  }

  return '/images/event-gathering.svg';
}
