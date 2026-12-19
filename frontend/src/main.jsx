import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import Home from './pages/Home.jsx';
import Host from './pages/Host.jsx';
import Play from './pages/Play.jsx';
import Create from './pages/Create.jsx';
import './styles.css';
import { applyTheme, getTheme } from './theme.js';

applyTheme(getTheme());

function NotFound() {
  return (
    <div className="page center">
      <h1 className="display">404</h1>
      <p className="muted">This page wandered off.</p>
      <Link className="btn" to="/">Go home</Link>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/host" element={<Host />} />
        <Route path="/play" element={<Play />} />
        <Route path="/create" element={<Create />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
