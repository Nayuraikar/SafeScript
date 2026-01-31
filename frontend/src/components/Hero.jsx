import React from 'react';
import { Activity, ShieldCheck, Server, AlertTriangle, FileSearch, RefreshCw } from 'lucide-react';
import './Hero.css';

const Hero = () => {
    // Generate array for DNA strands
    const strands = Array.from({ length: 20 });

    return (
        <section className="hero-section">
            {/* LEFT CONTENT */}
            <div className="hero-content">
                <div className="badge-pill">
                    <span style={{ color: '#10b981', marginRight: '6px' }}>●</span>
                    <span>System Operational</span>
                </div>

                <h1 className="hero-title">
                    The Intelligent Safety Layer for <br />
                    <span className="text-highlight">Modern Healthcare.</span>
                </h1>

                <p className="hero-subtitle">
                    SafeScript connects hospitals, doctors, and patients to catch invisible risks—before they happen. Powered by advanced data decomposition and real-time AI.
                </p>

                <div className="action-area">
                    <button className="btn-primary">
                        Launch Portal <span style={{ marginLeft: '8px' }}>→</span>
                    </button>
                </div>

                <div className="stats-grid">
                    <div className="glass-panel stat-card">
                        <div className="icon-box blue-glow">
                            <ShieldCheck size={24} />
                        </div>
                        <div className="stat-info">
                            <h3>50k+</h3>
                            <p>Safety Checks Run</p>
                        </div>
                    </div>

                    <div className="glass-panel stat-card">
                        <div className="icon-box purple-glow">
                            <Server size={24} />
                        </div>
                        <div className="stat-info">
                            <h3>20</h3>
                            <p>Networked Hospitals</p>
                        </div>
                    </div>

                    <div className="glass-panel stat-card">
                        <div className="icon-box green-glow">
                            <Activity size={24} />
                        </div>
                        <div className="stat-info">
                            <h3>99.9%</h3>
                            <p>Risk Detection Rate</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* RIGHT VISUAL - DNA ANIMATION */}
            <div className="hero-visual">
                <div className="visual-circle-bg"></div>

                <div className="dna-container">
                    <div className="dna-helix">
                        {strands.map((_, i) => (
                            <div
                                key={i}
                                className="dna-strand"
                                style={{ '--i': i }}
                            >
                                <div className="node node-left"></div>
                                <div className="connector"></div>
                                <div className="node node-right"></div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Floating Context Cards */}
                <div className="floating-card card-db">
                    <div className="icon-circle blue">
                        <FileSearch size={20} />
                    </div>
                    <div>
                        <h4>Molecule Identified</h4>
                        <p>Acetaminophen</p>
                    </div>
                </div>

                <div className="floating-card card-nlp">
                    <div className="icon-circle purple">
                        <AlertTriangle size={20} />
                    </div>
                    <div>
                        <h4>Risk Detected</h4>
                        <p>High Severity</p>
                    </div>
                </div>

                {/* Added a 3rd subtle card style for Timeline Synced if needed, 
            but kept to 2 for layout stability as per CSS constraints. 
            Will rely on the main 2 bubbles for now. */}

            </div>
        </section>
    );
};

export default Hero;
