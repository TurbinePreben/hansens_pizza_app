/* Al localStorage er pakket ind i try/catch (privat tilstand, fuld kvote, slået fra …). */

const PREFIX = 'hpa:v1:';

export function hent(noegle, standard = null) {
  try {
    const raw = localStorage.getItem(PREFIX + noegle);
    return raw == null ? standard : JSON.parse(raw);
  } catch {
    return standard;
  }
}

export function gem(noegle, vaerdi) {
  try {
    localStorage.setItem(PREFIX + noegle, JSON.stringify(vaerdi));
    return true;
  } catch {
    return false;
  }
}

export function fjern(noegle) {
  try {
    localStorage.removeItem(PREFIX + noegle);
  } catch {
    /* ignorer */
  }
}
