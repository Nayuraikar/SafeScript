import React, { useState } from 'react';
import { ShieldAlert, Brain, Lock } from 'lucide-react';
import './Login.css';
import './components/Hero.css'; // Import Hero CSS for DNA keyframes if they aren't global

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await fetch('http://localhost:3000/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();
    if (res.ok) {
      onLogin(data.user, data.role, data.token);
    } else {
      setError("❌ Invalid Credentials. Please try again.");
    }
  };

  // Generate simple strands for visual
  const strands = Array.from({ length: 15 });

  return (
    <div className="login-container">
      <div className="login-bg-circle"></div>

      <div className="login-wrapper">

        {/* LEFT SIDE: Brand Visual */}
        <div className="login-visual">
          <div className="visual-content">
            <div className="brand-large">
              <ShieldAlert size={32} />
              <span>SafeScript</span>
            </div>

            <div className="visual-text" style={{ marginTop: '4rem' }}>
              <h2>Intelligent <br />Safety Layer.</h2>
              <p>Secure access for authorized medical personnel only.</p>
            </div>

            <div className="badge-pill" style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', marginTop: '2rem', width: 'fit-content' }}>
              <Brain size={16} /> <span>AI Engine Online</span>
            </div>
          </div>

          {/* BACKGROUND DNA ORNAMENTS */}
          <div className="login-dna-container">
            <div className="login-dna-helix">
              {strands.map((_, i) => (
                <div key={i} className="dna-strand" style={{ '--i': i, borderColor: 'rgba(255,255,255,0.2)' }}>
                  <div className="node" style={{ background: 'white', borderColor: 'white', width: '8px', height: '8px' }}></div>
                  <div className="connector" style={{ background: 'rgba(255,255,255,0.2)', height: '1px' }}></div>
                  <div className="node" style={{ background: 'white', borderColor: 'white', width: '8px', height: '8px' }}></div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT SIDE: Form */}
        <div className="login-form-section">
          <div className="login-header">
            <h2>Welcome Back</h2>
            <p>Please enter your credentials to access the clinical dashboard.</p>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Email Address</label>
              <input
                className="form-input"
                type="email"
                placeholder="doctor@hospital.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Password</label>
              <input
                className="form-input"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <div className="bg-blush/20 text-navy p-3 rounded-lg text-sm mb-4 flex items-center gap-2 border border-blush/30">
                <AlertTriangle size={16} /> {error}
              </div>
            )}

            <button className="login-btn">
              Secure Login
            </button>

            <div className="demo-text">
              <Lock size={12} style={{ display: 'inline', marginRight: '4px' }} />
              Demo Access: <strong>house@jhh.edu</strong> / <strong>password123</strong>
            </div>
          </form>
        </div>

      </div>
    </div>
  );
}

// Helper icon for error state (if needed, though unicode works too)
import { AlertTriangle } from 'lucide-react';
