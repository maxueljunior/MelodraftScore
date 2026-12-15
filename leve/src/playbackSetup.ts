// View > Playback setup (item L10s of docs/LEVE.md), the desktop's SoundProfilesDialog (src/playback): the sound profiles
// in a list, each with whether it is the active one, and "Set as default for new scores". The desktop has two profiles, the
// basic one (the sounds that come with the app) and Muse Sounds, which this app does not have (decision of the item): the
// list is the basic one, active, so "Activate this profile" is never offered and the choice is only the default for new
// scores. The default is kept in this browser (playback/profiles/defaultProfileName). Downloaded when first opened.
import './playbackSetup.css';
import { button, makeDialog } from './dialog';
import { lang, t } from './i18n';
import { PLAYBACK_SETUP_TEXTS as text } from './workspacesData';

const word = (key: keyof typeof text): string => text[key][lang];
/** SETTINGS_STORES (appPrefs.ts): Preferences > Reset removes it. */
export const DEFAULT_PROFILE_STORE = 'leve.defaultSoundProfile';
/** The basic profile, by the name the desktop keeps in a score's audio settings. */
const BASIC = 'basic';

/** The profile new scores start with (PlaybackConfiguration::defaultProfileForNewProjects): the basic one until it is
 *  unset here, then none. */
export function defaultProfile(): string {
  try {
    return localStorage.getItem(DEFAULT_PROFILE_STORE) ?? BASIC;
  } catch {
    return BASIC;
  }
}
function keepDefault(profile: string): void {
  try {
    localStorage.setItem(DEFAULT_PROFILE_STORE, profile);
  } catch {
    // (for this visit only)
  }
}

/** Opens the dialog; `done` runs once it is closed, to give the focus back. */
export function openPlaybackSetup(done: () => void): void {
  document.getElementById('playback-setup-dlg')?.remove();
  const dialog = makeDialog('playback-setup-dlg', word('title'));
  const profiles = document.createElement('section');
  const profilesHead = document.createElement('h3');
  profilesHead.className = 'ps-head';
  profilesHead.id = 'ps-profiles';
  profilesHead.textContent = word('profiles');
  const profileList = document.createElement('ul');
  profileList.className = 'ps-profiles';
  profileList.setAttribute('aria-labelledby', profilesHead.id);
  const profile = document.createElement('li');
  profile.className = 'ps-profile';
  profile.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-check" /></svg>';
  const label = document.createElement('div');
  const name = document.createElement('strong');
  name.textContent = word('basic');
  const state = document.createElement('small');
  state.textContent = word('active');
  label.append(name, state);
  profile.append(label);
  profile.setAttribute('aria-label', `${name.textContent}; ${state.textContent}`);
  profileList.append(profile);
  profiles.append(profilesHead, profileList);

  const settings = document.createElement('section');
  const settingsHead = document.createElement('h3');
  settingsHead.className = 'ps-head';
  settingsHead.textContent = word('settings');
  const check = document.createElement('label');
  check.className = 'dlg-check';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'ps-default';
  box.checked = defaultProfile() === BASIC;
  box.addEventListener('change', () => keepDefault(box.checked ? BASIC : ''));
  const caption = document.createElement('span');
  caption.textContent = word('isDefault');
  check.append(box, caption);
  settings.append(settingsHead, check);

  const columns = document.createElement('div');
  columns.className = 'ps-cols';
  columns.append(profiles, settings);
  dialog.body.append(columns);
  const ok = button(t('ok'), 'btn primary');
  dialog.foot.append(ok);
  dialog.cancel.remove();
  ok.addEventListener('click', () => dialog.el.close());
  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    done();
  });
  document.body.append(dialog.el);
  dialog.el.showModal();
  box.focus();
}
