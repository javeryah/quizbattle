import { useState } from 'react';
import { THEMES, getTheme, setTheme } from '../theme.js';
import { isSoundOn, setSoundOn } from '../sound.js';

/** Theme picker + sound on/off, shown in the top bar of every page. */
export default function Settings() {
  const [theme, setThemeState] = useState(getTheme);
  const [sound, setSound] = useState(isSoundOn);

  const changeTheme = (e) => {
    setTheme(e.target.value);
    setThemeState(e.target.value);
  };
  const toggleSound = () => {
    setSoundOn(!sound);
    setSound(!sound);
  };

  return (
    <div className="settings">
      <select value={theme} onChange={changeTheme} aria-label="Colour theme" data-testid="theme-select">
        {THEMES.map((t) => (
          <option key={t.id} value={t.id}>🎨 {t.label}</option>
        ))}
      </select>
      <button
        type="button"
        className="icon-btn"
        onClick={toggleSound}
        aria-label={sound ? 'Turn sounds off' : 'Turn sounds on'}
        title={sound ? 'Sounds on' : 'Sounds off'}
        data-testid="sound-toggle"
      >
        {sound ? '🔊' : '🔇'}
      </button>
    </div>
  );
}
